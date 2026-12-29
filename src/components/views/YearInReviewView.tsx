import React from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  Dumbbell,
  Flame,
  Printer,
  Target,
  TrendingUp,
  AlertCircle,
  Compass,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  DailyReflection,
  Goal,
  Habit,
  HabitLog,
  MonthlyReview,
  Task,
  WeeklyReview,
  Workout,
} from '../../shared/types.ts';
import {
  formatLongDate,
  formatMonthLabel,
  formatShortDate,
} from '../../shared/date.ts';
import { computeYearlyReport, type HeatmapDay } from '../../lib/yearly.ts';
import { EmptyState, PageHeader, getChartTheme } from '../ui/Surface.tsx';

interface YearInReviewViewProps {
  displayName: string;
  today: string;
  weekStartDay: number;
  isDark: boolean;
  tasks: Task[];
  habits: Habit[];
  habitLogs: HabitLog[];
  workouts: Workout[];
  goals: Goal[];
  dailyReflections: DailyReflection[];
  weeklyReviews: WeeklyReview[];
  monthlyReviews: MonthlyReview[];
}

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const HEATMAP_CELL_CLASSES: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-slate-100 dark:bg-slate-800/80 border-slate-200/70 dark:border-slate-700/50',
  1: 'bg-indigo-200 dark:bg-indigo-900/70 border-indigo-300/70 dark:border-indigo-800',
  2: 'bg-indigo-400 dark:bg-indigo-700 border-indigo-500/50 dark:border-indigo-600',
  3: 'bg-indigo-600 dark:bg-indigo-500 border-indigo-700/50 dark:border-indigo-400',
  4: 'bg-emerald-600 dark:bg-emerald-500 border-emerald-700/50 dark:border-emerald-400',
};

export function YearInReviewView({
  displayName,
  today,
  weekStartDay,
  isDark,
  tasks,
  habits,
  habitLogs,
  workouts,
  goals,
  dailyReflections,
  weeklyReviews,
  monthlyReviews,
}: YearInReviewViewProps) {
  const year = 2027;
  const chartTheme = getChartTheme(isDark);

  const report = React.useMemo(
    () =>
      computeYearlyReport({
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
      }),
    [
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
    ],
  );

  const initialMonth = today.startsWith('2027-')
    ? Number.parseInt(today.slice(5, 7), 10) - 1
    : 0;
  const [selectedMonth, setSelectedMonth] = React.useState(initialMonth);
  const [selectedDay, setSelectedDay] = React.useState<string | null>(
    today.startsWith('2027-') ? today : null,
  );
  const [hoveredDay, setHoveredDay] = React.useState<HeatmapDay | null>(null);

  const selectedMonthKey = `${year}-${String(selectedMonth + 1).padStart(2, '0')}`;
  const monthDaysWithActivity = React.useMemo(
    () =>
      report.heatmapDays
        .filter((d) => d.monthIndex === selectedMonth && d.activityCount > 0)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [report.heatmapDays, selectedMonth],
  );
  const monthSummary = report.monthlyComparison[selectedMonth];

  const inspectedDate = selectedDay;
  const inspectedTasks = React.useMemo(
    () => (inspectedDate ? tasks.filter((t) => t.plannedDate === inspectedDate) : []),
    [tasks, inspectedDate],
  );
  const inspectedHabits = React.useMemo(() => {
    if (!inspectedDate) return [];
    const doneIds = new Set(
      habitLogs
        .filter((l) => l.date === inspectedDate && l.completed)
        .map((l) => l.habitId),
    );
    return habits.filter((h) => doneIds.has(h.id));
  }, [habits, habitLogs, inspectedDate]);
  const inspectedWorkout = React.useMemo(
    () => (inspectedDate ? workouts.find((w) => w.date === inspectedDate) ?? null : null),
    [workouts, inspectedDate],
  );
  const inspectedReflection = React.useMemo(
    () =>
      inspectedDate
        ? dailyReflections.find((r) => r.date === inspectedDate) ?? null
        : null,
    [dailyReflections, inspectedDate],
  );

  // Month label positions above the 53-week heatmap grid
  const monthLabelColumns = React.useMemo(() => {
    const labels: Array<{ col: number; label: string }> = [];
    let lastMonth = -1;
    report.heatmapWeeks.forEach((week, colIdx) => {
      const firstInWeek = week.find((d) => d !== null);
      if (firstInWeek && firstInWeek.monthIndex !== lastMonth) {
        lastMonth = firstInWeek.monthIndex;
        labels.push({ col: colIdx, label: MONTH_LABELS[lastMonth] });
      }
    });
    return labels;
  }, [report.heatmapWeeks]);

  const weekdayLabels =
    weekStartDay === 0
      ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
      : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const handlePrintPdf = () => {
    window.print();
  };

  return (
    <div className="space-y-6 lg:space-y-8">
      <div className="no-print">
        <PageHeader
          title="2027 Year in Review"
          subtitle="Every statistic is derived strictly from your saved records across tasks, habits, workouts, goals, and journal entries."
          actions={
            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg lifeos-btn-primary px-4 py-2 text-xs font-medium transition-all active:scale-[0.98]"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Export PDF</span>
            </button>
          }
        />
      </div>

      {/* Print-only title banner */}
      <div className="hidden print:block border-b border-slate-300 pb-4 mb-4">
        <div className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
          LEVEL UP
        </div>
        <h1 className="font-display text-3xl font-bold text-slate-900 mt-1">
          Personal Annual Report · 2027
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Prepared for {displayName || 'Personal Account'} · {report.activeDaysCount} active{' '}
          {report.activeDaysCount === 1 ? 'day' : 'days'} recorded · Generated {formatLongDate(today)}
        </p>
      </div>

      {/* Hero Executive KPI Grid */}
      <section className="print-card lifeos-card p-6 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5 dark:border-slate-800/80">
          <div>
            <div className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              Annual Overview · {year}
            </div>
            <h2 className="mt-1 font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
              {report.activeDaysCount > 0
                ? `${report.activeDaysCount} active days recorded in ${year}`
                : `Your ${year} story starts with your first entry`}
            </h2>
          </div>
          <span
            className={`rounded-md px-2.5 py-1 text-xs font-medium border ${
              report.isYearEndReady
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300'
                : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-400'
            }`}
          >
            {report.isYearEndReady ? 'Year-end report ready' : 'Live preview (updates daily)'}
          </span>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-4">
          <div className="rounded-xl bg-slate-50/80 p-4 dark:bg-slate-950/60">
            <div className="text-xs text-slate-500 dark:text-slate-400">Tasks completed</div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {report.totalTasksCompleted}
              <span className="text-sm font-normal text-slate-400">
                {' '}
                / {report.totalTasksCreated}
              </span>
            </div>
            <div className="mt-0.5 text-xs font-mono text-indigo-600 dark:text-indigo-400">
              {report.overallCompletionPct !== null
                ? `${report.overallCompletionPct}% overall`
                : 'No tasks yet'}
            </div>
          </div>

          <div className="rounded-xl bg-slate-50/80 p-4 dark:bg-slate-950/60">
            <div className="text-xs text-slate-500 dark:text-slate-400">Training volume</div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {report.totalGymSessions}
              <span className="text-sm font-normal text-slate-400"> sessions</span>
            </div>
            <div className="mt-0.5 text-xs font-mono text-slate-500 dark:text-slate-400">
              {report.totalWorkoutHours} hrs · {report.totalRestDays} rest days
            </div>
          </div>

          <div className="rounded-xl bg-slate-50/80 p-4 dark:bg-slate-950/60">
            <div className="text-xs text-slate-500 dark:text-slate-400">Longest habit streak</div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {report.longestStreak ? `${report.longestStreak.value}` : '—'}
              {report.longestStreak && (
                <span className="text-sm font-normal text-slate-400">
                  {' '}
                  {report.longestStreak.unit}
                </span>
              )}
            </div>
            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
              {report.longestStreak ? report.longestStreak.habitTitle : 'No streaks yet'}
            </div>
          </div>

          <div className="rounded-xl bg-slate-50/80 p-4 dark:bg-slate-950/60">
            <div className="text-xs text-slate-500 dark:text-slate-400">Goal completion</div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {report.goalCompletionPct !== null ? `${report.goalCompletionPct}%` : '—'}
            </div>
            <div className="mt-0.5 text-xs font-mono text-slate-500 dark:text-slate-400">
              {report.totalGoals > 0
                ? `${report.completedGoals} / ${report.totalGoals} goals`
                : 'No goals set'}
            </div>
          </div>
        </div>

        {/* Highlights row */}
        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800/80">
          <div>
            <div className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
              Best productive month
            </div>
            <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
              {report.bestMonth ? report.bestMonth.label : '—'}
            </div>
            <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {report.bestMonth
                ? `${report.bestMonth.completedTasks}/${report.bestMonth.totalTasks} (${report.bestMonth.pct}%)`
                : 'No completed tasks yet'}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
              Best productive week
            </div>
            <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
              {report.bestWeek ? report.bestWeek.label : '—'}
            </div>
            <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {report.bestWeek
                ? `${report.bestWeek.completedTasks}/${report.bestWeek.totalTasks} (${report.bestWeek.pct}%)`
                : 'No completed tasks yet'}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
              Most productive day
            </div>
            <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
              {report.bestDay ? report.bestDay.label : '—'}
            </div>
            <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {report.bestDay
                ? `${report.bestDay.completedTasks}/${report.bestDay.totalTasks} (${report.bestDay.pct}%)`
                : 'No completed tasks yet'}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
              Most consistent habit
            </div>
            <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {report.mostConsistentHabit ? report.mostConsistentHabit.habit.title : '—'}
            </div>
            <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {report.mostConsistentHabit
                ? `${report.mostConsistentHabit.pct}% (${report.mostConsistentHabit.completedCount} logs)`
                : 'No habit logs yet'}
            </div>
          </div>
        </div>
      </section>

      {/* Interactive 2027 Calendar Heatmap */}
      <section className="print-card lifeos-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                2027 Activity Heatmap
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Tracks completed tasks, habit logs, gym sessions, and reflections across all 365 days. Click any day to inspect.
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <span>Less</span>
            {([0, 1, 2, 3, 4] as const).map((lvl) => (
              <span
                key={lvl}
                className={`h-3 w-3 rounded-[3px] border ${HEATMAP_CELL_CLASSES[lvl]}`}
              />
            ))}
            <span>More</span>
          </div>
        </div>

        {/* Hover preview bar */}
        <div className="mt-3 min-h-[20px] text-xs font-mono text-slate-600 dark:text-slate-400 no-print">
          {hoveredDay ? (
            <span>
              <strong>{formatShortDate(hoveredDay.date)}</strong>: {hoveredDay.completedTasks}{' '}
              tasks · {hoveredDay.completedHabits} habits
              {hoveredDay.wentToGym ? ' · gym session' : ''}
              {hoveredDay.hasReflection ? ' · reflection' : ''}
            </span>
          ) : (
            <span>Hover or click a square to inspect that day&apos;s activity.</span>
          )}
        </div>

        {/* Heatmap Grid */}
        <div className="mt-2 overflow-x-auto pb-2">
          <div className="inline-flex flex-col gap-1 min-w-max">
            {/* Month labels */}
            <div className="flex ml-8 relative h-4">
              {monthLabelColumns.map((m) => (
                <span
                  key={`${m.label}-${m.col}`}
                  style={{ left: `${m.col * 15}px` }}
                  className="absolute text-[10px] font-medium text-slate-400 dark:text-slate-500"
                >
                  {m.label}
                </span>
              ))}
            </div>

            <div className="flex gap-1.5">
              {/* Weekday column */}
              <div className="flex flex-col gap-[3px] pr-1 w-7">
                {weekdayLabels.map((lbl, idx) => (
                  <span
                    key={lbl}
                    className={`h-[12px] text-[9px] leading-[12px] text-right text-slate-400 dark:text-slate-500 ${
                      idx % 2 === 1 ? 'opacity-100' : 'opacity-0'
                    }`}
                  >
                    {lbl}
                  </span>
                ))}
              </div>

              {/* 53 weekly columns */}
              <div className="flex gap-[3px]">
                {report.heatmapWeeks.map((week, wIdx) => (
                  <div key={wIdx} className="flex flex-col gap-[3px]">
                    {week.map((day, dIdx) => {
                      if (!day) {
                        return <div key={dIdx} className="h-[12px] w-[12px]" />;
                      }
                      const isSelected = selectedDay === day.date;
                      const isInSelectedMonth = day.monthIndex === selectedMonth;
                      return (
                        <button
                          key={day.date}
                          type="button"
                          onMouseEnter={() => setHoveredDay(day)}
                          onMouseLeave={() => setHoveredDay(null)}
                          onClick={() => {
                            setSelectedDay(day.date);
                            setSelectedMonth(day.monthIndex);
                          }}
                          aria-label={`${day.date}: ${day.activityCount} activities`}
                          className={`h-[12px] w-[12px] rounded-[2px] border transition-transform hover:scale-125 ${
                            HEATMAP_CELL_CLASSES[day.level]
                          } ${
                            isSelected
                              ? 'ring-2 ring-slate-900 dark:ring-white ring-offset-1 dark:ring-offset-slate-900'
                              : isInSelectedMonth
                                ? ''
                                : 'opacity-60'
                          }`}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Month Selector + Inspector */}
        <div className="mt-5 border-t border-slate-100 pt-5 dark:border-slate-800/80 no-print">
          <div className="flex flex-wrap gap-1.5 mb-4">
            {MONTH_LABELS.map((m, idx) => {
              const mData = report.monthlyComparison[idx];
              const hasActivity =
                mData.completedTasks > 0 ||
                mData.gymSessions > 0 ||
                (mData.habitPct ?? 0) > 0 ||
                mData.reflectionsCount > 0;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setSelectedMonth(idx);
                    setSelectedDay(null);
                  }}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors border ${
                    selectedMonth === idx
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : hasActivity
                        ? 'border-indigo-200 bg-indigo-50/50 text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-indigo-300'
                        : 'border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800'
                  }`}
                >
                  {m}
                </button>
              );
            })}
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-950/50">
            {inspectedDate ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {formatLongDate(inspectedDate)}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setSelectedDay(null)}
                    className="text-xs text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    View all of {MONTH_LABELS[selectedMonth]}
                  </button>
                </div>

                {inspectedTasks.length === 0 &&
                inspectedHabits.length === 0 &&
                !inspectedWorkout &&
                !inspectedReflection ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No recorded activity on this date.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
                    <div>
                      <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Tasks ({inspectedTasks.filter((t) => t.status === 'completed').length}/
                        {inspectedTasks.length})
                      </div>
                      {inspectedTasks.length === 0 ? (
                        <p className="text-slate-400">None planned</p>
                      ) : (
                        <ul className="space-y-1">
                          {inspectedTasks.map((t) => (
                            <li key={t.id} className="flex items-center gap-1.5">
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  t.status === 'completed'
                                    ? 'bg-emerald-500'
                                    : t.status === 'pending'
                                      ? 'bg-slate-400'
                                      : 'bg-rose-500'
                                }`}
                              />
                              <span className="truncate text-slate-700 dark:text-slate-300">
                                {t.title} ({t.status})
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div className="space-y-2">
                      <div>
                        <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Habits completed ({inspectedHabits.length})
                        </div>
                        {inspectedHabits.length === 0 ? (
                          <p className="text-slate-400">None logged</p>
                        ) : (
                          <p className="text-slate-700 dark:text-slate-300">
                            {inspectedHabits.map((h) => h.title).join(', ')}
                          </p>
                        )}
                      </div>
                      {inspectedWorkout && (
                        <div>
                          <div className="font-semibold text-slate-700 dark:text-slate-300">
                            Fitness
                          </div>
                          <p className="text-slate-700 dark:text-slate-300">
                            {inspectedWorkout.wentToGym
                              ? `${inspectedWorkout.title} (${inspectedWorkout.splitType}, ${inspectedWorkout.durationMinutes}m)`
                              : `Rest day: ${inspectedWorkout.title}`}
                          </p>
                        </div>
                      )}
                      {inspectedReflection && (
                        <div>
                          <div className="font-semibold text-slate-700 dark:text-slate-300">
                            Reflection ({inspectedReflection.mood}, energy {inspectedReflection.energyLevel}/5)
                          </div>
                          {inspectedReflection.accomplished && (
                            <p className="text-slate-600 dark:text-slate-400 line-clamp-2">
                              {inspectedReflection.accomplished}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {formatMonthLabel(selectedMonthKey)}
                  </h3>
                  <div className="font-mono text-xs text-slate-500 dark:text-slate-400 flex flex-wrap gap-3">
                    <span>
                      Tasks: {monthSummary.completedTasks}/{monthSummary.totalTasks}
                    </span>
                    <span>Gym: {monthSummary.gymSessions}</span>
                    <span>Reflections: {monthSummary.reflectionsCount}</span>
                  </div>
                </div>
                {monthDaysWithActivity.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No activity recorded in {formatMonthLabel(selectedMonthKey)} yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-200/70 dark:divide-slate-800/70 max-h-48 overflow-y-auto text-xs">
                    {monthDaysWithActivity.map((d) => (
                      <li key={d.date} className="py-1.5 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedDay(d.date)}
                          className="font-mono text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          {formatShortDate(d.date)}
                        </button>
                        <span className="font-mono text-slate-600 dark:text-slate-400">
                          {d.completedTasks} tasks · {d.completedHabits} habits
                          {d.wentToGym ? ' · gym' : ''}
                          {d.hasReflection ? ' · note' : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Monthly Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="print-card lifeos-card p-6">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
            Monthly productivity comparison ({year})
          </h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.monthlyComparison}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={chartTheme.grid}
                  strokeOpacity={0.35}
                  vertical={false}
                />
                <XAxis
                  dataKey="shortLabel"
                  tick={{ fontSize: 11, fill: chartTheme.tick }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: chartTheme.tick }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={chartTheme.tooltip} cursor={{ fill: chartTheme.cursor }} />
                <Bar
                  dataKey="completedTasks"
                  name="Completed tasks"
                  fill="#4f46e5"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="gymSessions"
                  name="Gym sessions"
                  fill="#10b981"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="print-card lifeos-card p-6">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
            Habit consistency throughout {year} (%)
          </h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={report.monthlyComparison}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={chartTheme.grid}
                  strokeOpacity={0.35}
                  vertical={false}
                />
                <XAxis
                  dataKey="shortLabel"
                  tick={{ fontSize: 11, fill: chartTheme.tick }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: chartTheme.tick }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={chartTheme.tooltip} />
                <Area
                  type="monotone"
                  dataKey="habitPct"
                  name="Habit consistency %"
                  stroke="#10b981"
                  fill="#10b981"
                  fillOpacity={0.14}
                  strokeWidth={2}
                  connectNulls={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Personal Annual Report (Exportable PDF Core) */}
      <section className="print-card rounded-2xl border border-indigo-200/80 bg-white p-6 sm:p-8 dark:border-indigo-900/60 dark:bg-slate-900 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200/80 pb-5 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              <Award className="h-4 w-4" />
              <span>Personal Annual Report · {year}</span>
            </div>
            <h2 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
              How {displayName ? displayName.split(' ')[0] : 'you'} spent 2027
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {report.isYearEndReady
                ? 'Compiled from your full 2027 stored records.'
                : 'Live report based only on data stored so far. Full year-end snapshot completes December 2027.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handlePrintPdf}
            className="no-print inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Save as PDF</span>
          </button>
        </div>

        {report.activeDaysCount === 0 && report.totalGoals === 0 ? (
          <EmptyState
            compact
            icon={Award}
            title="Your 2027 annual report is waiting for real entries"
            description="Complete tasks, log habits, record workouts, or write reflections — every insight here is generated strictly from your saved records with zero fake statistics."
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {/* Biggest Achievements */}
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-5 dark:border-slate-800 dark:bg-slate-950/40">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>Biggest achievements</span>
              </div>
              {report.biggestAchievements.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No completed goals, peak task days, or monthly achievement notes recorded yet.
                </p>
              ) : (
                <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                  {report.biggestAchievements.map((item, i) => (
                    <li key={i} className="leading-relaxed">
                      • {item}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Strongest Habits */}
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-5 dark:border-slate-800 dark:bg-slate-950/40">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
                <Flame className="h-4 w-4 text-amber-500" />
                <span>Strongest habits</span>
              </div>
              {report.strongestHabits.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No completed habit logs recorded in {year} yet.
                </p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {report.strongestHabits.map((h) => (
                    <li key={h.habit.id} className="flex items-center justify-between gap-2">
                      <span className="truncate text-slate-800 dark:text-slate-200">
                        {h.habit.title}
                      </span>
                      <span className="font-mono text-xs text-emerald-700 dark:text-emerald-400 shrink-0">
                        {h.pct}% · best {h.longestStreak}
                        {h.streakUnit === 'weeks' ? 'w' : 'd'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Weakest Areas */}
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-5 dark:border-slate-800 dark:bg-slate-950/40">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
                <AlertCircle className="h-4 w-4 text-rose-500" />
                <span>Weakest areas</span>
              </div>
              {report.weakestAreas.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No low-completion categories, lagging habits, or missed tasks detected in the data logged so far.
                </p>
              ) : (
                <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                  {report.weakestAreas.map((item, i) => (
                    <li key={i} className="leading-relaxed">
                      • {item}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Consistency Improvements */}
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-5 dark:border-slate-800 dark:bg-slate-950/40">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
                <TrendingUp className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <span>Consistency improvements</span>
              </div>
              {report.consistencyImprovements.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Track across at least two months to unlock trend comparisons.
                </p>
              ) : (
                <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                  {report.consistencyImprovements.map((item, i) => (
                    <li key={i} className="leading-relaxed">
                      • {item}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Unfinished Goals */}
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-5 dark:border-slate-800 dark:bg-slate-950/40">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
                <Target className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <span>Unfinished goals ({report.unfinishedGoals.length})</span>
              </div>
              {report.unfinishedGoals.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {report.totalGoals === 0
                    ? 'No 2027 goals created yet.'
                    : 'All recorded 2027 goals are complete.'}
                </p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {report.unfinishedGoals.map((g) => (
                    <li key={g.id} className="flex items-center justify-between gap-2">
                      <span className="truncate text-slate-800 dark:text-slate-200">{g.title}</span>
                      <span className="font-mono text-xs text-amber-700 dark:text-amber-400 shrink-0">
                        {g.progressPct}%
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Suggested Focus for 2028 */}
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-5 dark:border-slate-800 dark:bg-slate-950/40">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
                <Compass className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <span>Suggested focus areas for 2028</span>
              </div>
              {report.suggestedFocus2028.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Continue logging your year to generate personalized 2028 recommendations grounded in your records.
                </p>
              ) : (
                <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                  {report.suggestedFocus2028.map((item, i) => (
                    <li key={i} className="leading-relaxed">
                      • {item}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* Fitness & Category Summary Footer inside Report */}
        {report.categoryBreakdown.length > 0 && (
          <div className="border-t border-slate-100 pt-5 dark:border-slate-800/80">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400 mb-3">
              <Dumbbell className="h-3.5 w-3.5" />
              <span>Category completion breakdown</span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {report.categoryBreakdown.map((c) => (
                <div key={c.category} className="text-xs">
                  <div className="flex justify-between mb-1">
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {c.category}
                    </span>
                    <span className="font-mono text-slate-500 dark:text-slate-400">
                      {c.completed}/{c.total} ({c.pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        c.pct >= 70
                          ? 'bg-emerald-500'
                          : c.pct >= 40
                            ? 'bg-amber-500'
                            : 'bg-rose-500'
                      }`}
                      style={{ width: `${c.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
