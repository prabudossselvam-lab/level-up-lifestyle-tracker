import type {
  DailyReflection,
  Goal,
  Habit,
  HabitLog,
  MonthlyReview,
  Task,
  WeeklyReview,
  Workout,
} from '../shared/types.ts';
import {
  addDays,
  computeHabitStats,
  formatMonthLabel,
  formatShortDate,
  getDayOfWeek,
  getMonthBounds,
  getWeekBounds,
  isHabitScheduledOnDate,
} from '../shared/date.ts';

export interface HeatmapDay {
  date: string;
  monthIndex: number; // 0..11
  dow: number; // 0..6
  completedTasks: number;
  totalTasks: number;
  completedHabits: number;
  wentToGym: boolean;
  hasReflection: boolean;
  activityCount: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface MonthlyComparisonPoint {
  monthKey: string;
  monthIndex: number;
  label: string;
  shortLabel: string;
  totalTasks: number;
  completedTasks: number;
  taskPct: number | null;
  habitPct: number | null;
  gymSessions: number;
  workoutHours: number;
  reflectionsCount: number;
}

export interface CategorySummary {
  category: string;
  total: number;
  completed: number;
  pct: number;
}

export interface HabitYearlySummary {
  habit: Habit;
  completedCount: number;
  scheduledCount: number;
  pct: number;
  longestStreak: number;
  currentStreak: number;
  streakUnit: 'weeks' | 'days';
}

export interface PeriodHighlight {
  label: string;
  sublabel: string;
  completedTasks: number;
  totalTasks: number;
  pct: number;
}

export interface YearlyReportData {
  year: number;
  isYearEndReady: boolean;
  activeDaysCount: number;
  totalDaysInYear: number;
  // Core KPIs
  totalTasksCreated: number;
  totalTasksCompleted: number;
  overallCompletionPct: number | null;
  bestMonth: PeriodHighlight | null;
  bestWeek: PeriodHighlight | null;
  bestDay: PeriodHighlight | null;
  mostConsistentHabit: HabitYearlySummary | null;
  longestStreak: { habitTitle: string; value: number; unit: 'weeks' | 'days' } | null;
  totalGymSessions: number;
  totalRestDays: number;
  totalWorkoutHours: number;
  totalGoals: number;
  completedGoals: number;
  goalCompletionPct: number | null;
  // Series & Heatmap
  monthlyComparison: MonthlyComparisonPoint[];
  heatmapDays: HeatmapDay[];
  heatmapWeeks: Array<Array<HeatmapDay | null>>;
  // Breakdowns
  habitSummaries: HabitYearlySummary[];
  categoryBreakdown: CategorySummary[];
  // Personal Annual Report (strictly from real stored records)
  biggestAchievements: string[];
  strongestHabits: HabitYearlySummary[];
  weakestAreas: string[];
  consistencyImprovements: string[];
  unfinishedGoals: Goal[];
  suggestedFocus2028: string[];
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function getIntensityLevel(count: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count <= 3) return 2;
  if (count <= 5) return 3;
  return 4;
}

export function computeYearlyReport(params: {
  year: number;
  today: string;
  weekStartDay: number;
  tasks: Task[];
  habits: Habit[];
  habitLogs: HabitLog[];
  workouts: Workout[];
  goals: Goal[];
  dailyReflections: DailyReflection[];
  weeklyReviews: WeeklyReview[];
  monthlyReviews: MonthlyReview[];
}): YearlyReportData {
  const {
    year,
    today,
    weekStartDay,
    tasks,
    habits,
    habitLogs,
    workouts,
    goals,
    dailyReflections,
    weeklyReviews,
    monthlyReviews,
  } = params;

  const yearPrefix = `${year}-`;
  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;
  const referenceDate = today < yearStart ? yearStart : today > yearEnd ? yearEnd : today;
  const isYearEndReady = today >= `${year}-12-01`;

  // Filter strictly to selected year
  const yearTasks = tasks.filter((t) => t.plannedDate >= yearStart && t.plannedDate <= yearEnd);
  const yearWorkouts = workouts.filter((w) => w.date >= yearStart && w.date <= yearEnd);
  const yearLogs = habitLogs.filter((l) => l.date >= yearStart && l.date <= yearEnd && l.completed);
  const yearReflections = dailyReflections.filter((r) => r.date >= yearStart && r.date <= yearEnd);
  const yearWeeklyReviews = weeklyReviews.filter(
    (r) => r.weekStartDate >= yearStart && r.weekStartDate <= yearEnd,
  );
  const yearMonthlyReviews = monthlyReviews.filter((r) => r.monthKey.startsWith(yearPrefix));
  const yearGoals = goals.filter(
    (g) => !g.targetDate || (g.targetDate >= yearStart && g.targetDate <= yearEnd),
  );

  // Core task stats
  const totalTasksCreated = yearTasks.length;
  const totalTasksCompleted = yearTasks.filter((t) => t.status === 'completed').length;
  const overallCompletionPct =
    totalTasksCreated > 0 ? Math.round((totalTasksCompleted / totalTasksCreated) * 100) : null;

  // Group tasks by day / week / month
  const tasksByDate = new Map<string, Task[]>();
  const tasksByWeek = new Map<string, Task[]>();
  const tasksByMonth = new Map<string, Task[]>();
  const byCategory = new Map<string, { total: number; completed: number }>();

  for (const t of yearTasks) {
    const dList = tasksByDate.get(t.plannedDate) ?? [];
    dList.push(t);
    tasksByDate.set(t.plannedDate, dList);

    const wb = getWeekBounds(t.plannedDate, weekStartDay);
    const wList = tasksByWeek.get(wb.start) ?? [];
    wList.push(t);
    tasksByWeek.set(wb.start, wList);

    const mKey = t.plannedDate.slice(0, 7);
    const mList = tasksByMonth.get(mKey) ?? [];
    mList.push(t);
    tasksByMonth.set(mKey, mList);

    const cat = byCategory.get(t.category) ?? { total: 0, completed: 0 };
    cat.total += 1;
    if (t.status === 'completed') cat.completed += 1;
    byCategory.set(t.category, cat);
  }

  const pickBest = (
    entries: Array<[string, Task[]]>,
    formatLabel: (key: string) => { label: string; sublabel: string },
  ): PeriodHighlight | null => {
    let best: PeriodHighlight | null = null;
    for (const [key, list] of entries) {
      const done = list.filter((t) => t.status === 'completed').length;
      if (done === 0) continue;
      const pct = Math.round((done / list.length) * 100);
      if (
        !best ||
        done > best.completedTasks ||
        (done === best.completedTasks && pct > best.pct)
      ) {
        const { label, sublabel } = formatLabel(key);
        best = { label, sublabel, completedTasks: done, totalTasks: list.length, pct };
      }
    }
    return best;
  };

  const bestMonth = pickBest(Array.from(tasksByMonth.entries()), (mKey) => ({
    label: formatMonthLabel(mKey).replace(` ${year}`, ''),
    sublabel: mKey,
  }));

  const bestWeek = pickBest(Array.from(tasksByWeek.entries()), (wStart) => {
    const wEnd = addDays(wStart, 6);
    return {
      label: `${formatShortDate(wStart)} – ${formatShortDate(wEnd)}`,
      sublabel: `Week of ${wStart}`,
    };
  });

  const bestDay = pickBest(Array.from(tasksByDate.entries()), (date) => ({
    label: formatShortDate(date),
    sublabel: date,
  }));

  // Fitness totals
  const gymWorkouts = yearWorkouts.filter((w) => w.wentToGym);
  const totalGymSessions = gymWorkouts.length;
  const totalRestDays = yearWorkouts.filter((w) => !w.wentToGym).length;
  const totalWorkoutMinutes = gymWorkouts.reduce((sum, w) => sum + (w.durationMinutes || 0), 0);
  const totalWorkoutHours = Math.round((totalWorkoutMinutes / 60) * 10) / 10;

  // Goals totals
  const totalGoals = yearGoals.length;
  const completedGoals = yearGoals.filter(
    (g) => g.status === 'completed' || g.progressPct >= 100,
  ).length;
  const goalCompletionPct =
    totalGoals > 0 ? Math.round((completedGoals / totalGoals) * 100) : null;
  const unfinishedGoals = yearGoals
    .filter((g) => g.status !== 'completed' && g.progressPct < 100)
    .sort((a, b) => b.progressPct - a.progressPct);

  // Habit yearly summaries (strictly from active habits & elapsed days inside the year)
  const activeHabits = habits.filter((h) => !h.archived);
  const habitLogsByHabitDate = new Set(yearLogs.map((l) => `${l.habitId}:${l.date}`));
  const elapsedDays: string[] = [];
  let dc = yearStart;
  while (dc <= referenceDate) {
    elapsedDays.push(dc);
    dc = addDays(dc, 1);
  }

  const habitSummaries: HabitYearlySummary[] = habits
    .map((habit) => {
      const hLogs = yearLogs.filter((l) => l.habitId === habit.id);
      const stats = computeHabitStats(habit, yearLogs, referenceDate, weekStartDay);
      let completedCount = 0;
      let scheduledCount = 0;

      if (habit.frequencyType === 'weekly') {
        const weekSet = new Set<string>();
        for (const d of elapsedDays) {
          weekSet.add(getWeekBounds(d, weekStartDay).start);
        }
        scheduledCount = weekSet.size * Math.max(1, Math.min(7, habit.targetDaysPerWeek));
        completedCount = hLogs.length;
      } else {
        // Count from earliest of habit log or start of elapsed period so brand-new habits aren't unfairly scored against empty months
        const firstLogDate = hLogs.length > 0 ? hLogs.map((l) => l.date).sort()[0] : null;
        const startCount = firstLogDate && firstLogDate > yearStart ? firstLogDate : yearStart;
        for (const d of elapsedDays) {
          if (d < startCount) continue;
          if (isHabitScheduledOnDate(habit, d)) {
            scheduledCount += 1;
            if (habitLogsByHabitDate.has(`${habit.id}:${d}`)) completedCount += 1;
          }
        }
      }

      const pct =
        scheduledCount > 0 ? Math.min(100, Math.round((completedCount / scheduledCount) * 100)) : 0;
      return {
        habit,
        completedCount,
        scheduledCount,
        pct,
        longestStreak: stats.longestStreak,
        currentStreak: stats.currentStreak,
        streakUnit: habit.frequencyType === 'weekly' ? 'weeks' : 'days',
      } satisfies HabitYearlySummary;
    })
    .filter((s) => s.completedCount > 0 || !s.habit.archived)
    .sort((a, b) => b.pct - a.pct || b.completedCount - a.completedCount);

  const habitsWithLogs = habitSummaries.filter((s) => s.completedCount > 0);
  const mostConsistentHabit = habitsWithLogs.length > 0 ? habitsWithLogs[0] : null;

  let longestStreak: YearlyReportData['longestStreak'] = null;
  for (const s of habitSummaries) {
    if (s.longestStreak <= 0) continue;
    // Compare normalized days for ranking, preserve real unit label
    const normalized = s.streakUnit === 'weeks' ? s.longestStreak * 7 : s.longestStreak;
    const prevNorm = longestStreak
      ? longestStreak.unit === 'weeks'
        ? longestStreak.value * 7
        : longestStreak.value
      : 0;
    if (!longestStreak || normalized > prevNorm) {
      longestStreak = {
        habitTitle: s.habit.title,
        value: s.longestStreak,
        unit: s.streakUnit,
      };
    }
  }

  // Monthly comparison series (Jan–Dec)
  const reflectionDateSet = new Set(yearReflections.map((r) => r.date));
  const monthlyComparison: MonthlyComparisonPoint[] = Array.from({ length: 12 }, (_, idx) => {
    const monthKey = `${year}-${String(idx + 1).padStart(2, '0')}`;
    const { start, end, days } = getMonthBounds(monthKey);
    const mTasks = tasksByMonth.get(monthKey) ?? [];
    const mCompleted = mTasks.filter((t) => t.status === 'completed').length;
    const mTaskPct = mTasks.length > 0 ? Math.round((mCompleted / mTasks.length) * 100) : null;

    const mGym = gymWorkouts.filter((w) => w.date >= start && w.date <= end);
    const mHours =
      Math.round((mGym.reduce((sum, w) => sum + (w.durationMinutes || 0), 0) / 60) * 10) / 10;

    // Monthly habit consistency across active habits with any scheduled days
    let hDone = 0;
    let hExpected = 0;
    for (const habit of activeHabits) {
      const mLogsCount = yearLogs.filter(
        (l) => l.habitId === habit.id && l.date >= start && l.date <= end,
      ).length;
      if (habit.frequencyType === 'weekly') {
        const expected = Math.round((Math.max(1, habit.targetDaysPerWeek) / 7) * days.length);
        hDone += Math.min(expected, mLogsCount);
        hExpected += expected;
      } else {
        for (const d of days) {
          if (isHabitScheduledOnDate(habit, d)) {
            hExpected += 1;
            if (habitLogsByHabitDate.has(`${habit.id}:${d}`)) hDone += 1;
          }
        }
      }
    }
    const mHabitLogsTotal = yearLogs.filter((l) => l.date >= start && l.date <= end).length;
    const habitPct =
      hExpected > 0 && (mHabitLogsTotal > 0 || (monthKey <= referenceDate.slice(0, 7) && activeHabits.length > 0 && hDone > 0))
        ? Math.min(100, Math.round((hDone / hExpected) * 100))
        : null;

    const reflectionsCount = days.filter((d) => reflectionDateSet.has(d)).length;

    return {
      monthKey,
      monthIndex: idx,
      label: formatMonthLabel(monthKey),
      shortLabel: MONTH_SHORT[idx],
      totalTasks: mTasks.length,
      completedTasks: mCompleted,
      taskPct: mTaskPct,
      habitPct,
      gymSessions: mGym.length,
      workoutHours: mHours,
      reflectionsCount,
    };
  });

  // Full 365/366 day interactive heatmap
  const gymDateSet = new Set(gymWorkouts.map((w) => w.date));
  const habitCountByDate = new Map<string, number>();
  for (const l of yearLogs) {
    habitCountByDate.set(l.date, (habitCountByDate.get(l.date) ?? 0) + 1);
  }

  const heatmapDays: HeatmapDay[] = [];
  let activeDaysCount = 0;
  let cursor = yearStart;
  while (cursor <= yearEnd) {
    const dTasks = tasksByDate.get(cursor) ?? [];
    const completedTasks = dTasks.filter((t) => t.status === 'completed').length;
    const completedHabits = habitCountByDate.get(cursor) ?? 0;
    const wentToGym = gymDateSet.has(cursor);
    const hasReflection = reflectionDateSet.has(cursor);
    const activityCount = completedTasks + completedHabits + (wentToGym ? 1 : 0) + (hasReflection ? 1 : 0);
    if (activityCount > 0) activeDaysCount += 1;

    heatmapDays.push({
      date: cursor,
      monthIndex: Number.parseInt(cursor.slice(5, 7), 10) - 1,
      dow: getDayOfWeek(cursor),
      completedTasks,
      totalTasks: dTasks.length,
      completedHabits,
      wentToGym,
      hasReflection,
      activityCount,
      level: getIntensityLevel(activityCount),
    });
    cursor = addDays(cursor, 1);
  }

  // Group into weekly columns aligned to weekStartDay
  const heatmapWeeks: Array<Array<HeatmapDay | null>> = [];
  const leadPad = (getDayOfWeek(yearStart) - weekStartDay + 7) % 7;
  let currentCol: Array<HeatmapDay | null> = Array.from({ length: leadPad }, () => null);
  for (const day of heatmapDays) {
    currentCol.push(day);
    if (currentCol.length === 7) {
      heatmapWeeks.push(currentCol);
      currentCol = [];
    }
  }
  if (currentCol.length > 0) {
    while (currentCol.length < 7) currentCol.push(null);
    heatmapWeeks.push(currentCol);
  }

  const categoryBreakdown: CategorySummary[] = Array.from(byCategory.entries())
    .map(([category, v]) => ({
      category,
      total: v.total,
      completed: v.completed,
      pct: Math.round((v.completed / v.total) * 100),
    }))
    .sort((a, b) => b.pct - a.pct || b.completed - a.completed);

  // ===== Honest Personal Annual Report Synthesis =====
  const biggestAchievements: string[] = [];
  for (const g of yearGoals.filter((x) => x.status === 'completed' || x.progressPct >= 100)) {
    biggestAchievements.push(`Completed goal: ${g.title}`);
  }
  if (bestMonth) {
    biggestAchievements.push(
      `Peak month in ${bestMonth.label} with ${bestMonth.completedTasks}/${bestMonth.totalTasks} tasks completed (${bestMonth.pct}%).`,
    );
  }
  if (totalGymSessions > 0) {
    biggestAchievements.push(
      `Logged ${totalGymSessions} gym ${totalGymSessions === 1 ? 'session' : 'sessions'} totaling ${totalWorkoutHours} workout hours.`,
    );
  }
  for (const mr of yearMonthlyReviews) {
    if (mr.biggestAchievements.trim()) {
      biggestAchievements.push(`${formatMonthLabel(mr.monthKey)}: ${mr.biggestAchievements.trim()}`);
    }
  }
  for (const wr of yearWeeklyReviews.slice(0, 2)) {
    if (wr.accomplished.trim()) {
      biggestAchievements.push(`Week of ${formatShortDate(wr.weekStartDate)}: ${wr.accomplished.trim()}`);
    }
  }

  const strongestHabits = habitsWithLogs.slice(0, 4);

  const weakestAreas: string[] = [];
  for (const cat of categoryBreakdown) {
    if (cat.total >= 2 && cat.pct < 60) {
      weakestAreas.push(
        `${cat.category}: ${cat.completed}/${cat.total} tasks completed (${cat.pct}%).`,
      );
    }
  }
  for (const hs of habitSummaries.slice().reverse()) {
    if (hs.scheduledCount >= 5 && hs.pct < 50) {
      weakestAreas.push(
        `Habit "${hs.habit.title}": ${hs.completedCount}/${hs.scheduledCount} logged (${hs.pct}%).`,
      );
    }
  }
  if (totalTasksCreated > 0) {
    const missedOrSkipped = yearTasks.filter(
      (t) => t.status === 'missed' || t.status === 'skipped',
    ).length;
    if (missedOrSkipped > 0) {
      weakestAreas.push(
        `${missedOrSkipped} ${missedOrSkipped === 1 ? 'task was' : 'tasks were'} marked missed or skipped across ${year}.`,
      );
    }
  }

  const consistencyImprovements: string[] = [];
  const activeTaskMonths = monthlyComparison.filter((m) => m.taskPct !== null);
  if (activeTaskMonths.length >= 2) {
    const first = activeTaskMonths[0];
    const last = activeTaskMonths[activeTaskMonths.length - 1];
    const diff = (last.taskPct ?? 0) - (first.taskPct ?? 0);
    if (diff > 0) {
      consistencyImprovements.push(
        `Task completion improved by +${diff}% from ${first.shortLabel} (${first.taskPct}%) to ${last.shortLabel} (${last.taskPct}%).`,
      );
    } else if (diff < 0) {
      consistencyImprovements.push(
        `Task completion shifted from ${first.shortLabel} (${first.taskPct}%) to ${last.shortLabel} (${last.taskPct}%).`,
      );
    } else {
      consistencyImprovements.push(
        `Task completion held steady at ${last.taskPct}% between ${first.shortLabel} and ${last.shortLabel}.`,
      );
    }
  }
  const activeWorkoutMonths = monthlyComparison.filter((m) => m.gymSessions > 0);
  if (activeWorkoutMonths.length >= 2) {
    const peakWorkoutMonth = [...activeWorkoutMonths].sort(
      (a, b) => b.gymSessions - a.gymSessions,
    )[0];
    consistencyImprovements.push(
      `Highest training frequency was ${peakWorkoutMonth.label} (${peakWorkoutMonth.gymSessions} sessions, ${peakWorkoutMonth.workoutHours} hrs).`,
    );
  }
  if (yearReflections.length > 0) {
    consistencyImprovements.push(
      `Completed ${yearReflections.length} daily ${yearReflections.length === 1 ? 'reflection' : 'reflections'} in ${year}.`,
    );
  }

  const suggestedFocus2028: string[] = [];
  if (unfinishedGoals.length > 0) {
    suggestedFocus2028.push(
      `Carry forward or deliberately re-scope ${unfinishedGoals.length} unfinished ${
        unfinishedGoals.length === 1 ? 'goal' : 'goals'
      } (starting with "${unfinishedGoals[0].title}" at ${unfinishedGoals[0].progressPct}%).`,
    );
  }
  const lowestCat = categoryBreakdown.filter((c) => c.total >= 2).sort((a, b) => a.pct - b.pct)[0];
  if (lowestCat && lowestCat.pct < 75) {
    suggestedFocus2028.push(
      `Tighten planning in ${lowestCat.category} (${lowestCat.pct}% completion in ${year}) with smaller, time-boxed tasks.`,
    );
  }
  if (mostConsistentHabit) {
    suggestedFocus2028.push(
      `Protect your anchor habit "${mostConsistentHabit.habit.title}" (${mostConsistentHabit.pct}% consistency) and stack one new routine beside it.`,
    );
  }
  if (totalGymSessions === 0 && activeDaysCount > 0) {
    suggestedFocus2028.push(
      'Start logging gym sessions and rest days in Fitness to measure training consistency in 2028.',
    );
  }
  if (yearReflections.length < 12 && activeDaysCount > 0) {
    suggestedFocus2028.push(
      'Add a short weekly or evening check-in so your 2028 report captures richer personal context.',
    );
  }

  return {
    year,
    isYearEndReady,
    activeDaysCount,
    totalDaysInYear: heatmapDays.length,
    totalTasksCreated,
    totalTasksCompleted,
    overallCompletionPct,
    bestMonth,
    bestWeek,
    bestDay,
    mostConsistentHabit,
    longestStreak,
    totalGymSessions,
    totalRestDays,
    totalWorkoutHours,
    totalGoals,
    completedGoals,
    goalCompletionPct,
    monthlyComparison,
    heatmapDays,
    heatmapWeeks,
    habitSummaries,
    categoryBreakdown,
    biggestAchievements: biggestAchievements.slice(0, 8),
    strongestHabits,
    weakestAreas: weakestAreas.slice(0, 6),
    consistencyImprovements,
    unfinishedGoals,
    suggestedFocus2028,
  };
}
