import React from 'react';
import { ChevronLeft, ChevronRight, Save } from 'lucide-react';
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
  Goal,
  Habit,
  HabitLog,
  MonthlyReview,
  Task,
  Workout,
} from '../../shared/types.ts';
import {
  addMonths,
  computeHabitStats,
  formatMonthLabel,
  formatShortDate,
  getMonthBounds,
  getMonthKey,
  isHabitScheduledOnDate,
} from '../../shared/date.ts';
import { PageHeader, getChartTheme } from '../ui/Surface.tsx';

interface MonthlyViewProps {
  today: string;
  weekStartDay: number;
  isDark: boolean;
  tasks: Task[];
  habits: Habit[];
  habitLogs: HabitLog[];
  goals: Goal[];
  workouts: Workout[];
  monthlyReviews: MonthlyReview[];
  onSaveReview: (data: Omit<MonthlyReview, 'id' | 'userId' | 'updatedAt'>) => Promise<void>;
}

export function MonthlyView({
  today,
  weekStartDay,
  isDark,
  tasks,
  habits,
  habitLogs,
  goals,
  workouts,
  monthlyReviews,
  onSaveReview,
}: MonthlyViewProps) {
  const chartTheme = getChartTheme(isDark);
  const [monthKey, setMonthKey] = React.useState(getMonthKey(today));
  const month = getMonthBounds(monthKey);
  const activeHabits = habits.filter((h) => !h.archived);

  const monthTasks = tasks.filter(
    (t) => t.plannedDate >= month.start && t.plannedDate <= month.end,
  );
  const completedTasks = monthTasks.filter((t) => t.status === 'completed').length;
  const missedTasks = monthTasks.filter(
    (t) => t.status === 'missed' || t.status === 'skipped',
  ).length;
  const completionPct =
    monthTasks.length > 0 ? Math.round((completedTasks / monthTasks.length) * 100) : 0;

  const monthWorkouts = workouts.filter(
    (w) => w.date >= month.start && w.date <= month.end && w.wentToGym,
  );

  const monthlyGoals = goals.filter(
    (g) =>
      g.horizon === 'monthly' &&
      (!g.targetDate || g.targetDate.slice(0, 7) === monthKey),
  );
  const monthlyGoalPct =
    monthlyGoals.length > 0
      ? Math.round(
          monthlyGoals.reduce((s, g) => s + g.progressPct, 0) / monthlyGoals.length,
        )
      : 0;

  const dailyData = React.useMemo(() => {
    const completedLookup = new Set(
      habitLogs.filter((l) => l.completed).map((l) => `${l.habitId}:${l.date}`),
    );
    return month.days.map((date) => {
      const dt = tasks.filter((t) => t.plannedDate === date);
      const done = dt.filter((t) => t.status === 'completed').length;
      const pct = dt.length > 0 ? Math.round((done / dt.length) * 100) : 0;
      const scheduledHabits = activeHabits.filter((h) => isHabitScheduledOnDate(h, date));
      const hDone = scheduledHabits.filter((h) => completedLookup.has(`${h.id}:${date}`)).length;
      return {
        date,
        day: Number.parseInt(date.slice(8, 10), 10),
        planned: dt.length,
        done,
        pct,
        habitPct:
          scheduledHabits.length > 0
            ? Math.round((hDone / scheduledHabits.length) * 100)
            : 0,
        workout: workouts.some((w) => w.date === date && w.wentToGym) ? 1 : 0,
      };
    });
  }, [month.days, tasks, activeHabits, habitLogs, workouts]);

  const weeklyBuckets = React.useMemo(() => {
    const buckets: Array<{ label: string; pct: number; completed: number; planned: number; workouts: number }> = [];
    for (let i = 0; i < dailyData.length; i += 7) {
      const slice = dailyData.slice(i, i + 7);
      const planned = slice.reduce((s, d) => s + d.planned, 0);
      const completed = slice.reduce((s, d) => s + d.done, 0);
      const wCount = slice.reduce((s, d) => s + d.workout, 0);
      buckets.push({
        label: `W${Math.floor(i / 7) + 1}`,
        planned,
        completed,
        pct: planned > 0 ? Math.round((completed / planned) * 100) : 0,
        workouts: wCount,
      });
    }
    return buckets;
  }, [dailyData]);

  const bestWeek =
    weeklyBuckets.some((w) => w.planned > 0)
      ? [...weeklyBuckets].filter((w) => w.planned > 0).sort((a, b) => b.pct - a.pct)[0]
      : null;

  const bestDay =
    dailyData.some((d) => d.planned > 0)
      ? [...dailyData].filter((d) => d.planned > 0).sort((a, b) => b.pct - a.pct || b.done - a.done)[0]
      : null;

  const habitMonthPct = React.useMemo(() => {
    if (activeHabits.length === 0) return 0;
    const completedLookup = new Set(
      habitLogs.filter((l) => l.completed).map((l) => `${l.habitId}:${l.date}`),
    );
    let totalTarget = 0;
    let totalDone = 0;
    for (const h of activeHabits) {
      if (h.frequencyType === 'weekly') {
        const expected = Math.max(1, Math.round((Math.min(7, h.targetDaysPerWeek) / 7) * month.daysInMonth));
        const done = month.days.filter((d) => completedLookup.has(`${h.id}:${d}`)).length;
        totalTarget += expected;
        totalDone += Math.min(done, expected);
      } else {
        for (const d of month.days) {
          if (isHabitScheduledOnDate(h, d)) {
            totalTarget += 1;
            if (completedLookup.has(`${h.id}:${d}`)) totalDone += 1;
          }
        }
      }
    }
    return totalTarget > 0 ? Math.round((totalDone / totalTarget) * 100) : 0;
  }, [activeHabits, habitLogs, month.days, month.daysInMonth]);

  const topStreak = activeHabits.reduce(
    (max, h) => Math.max(max, computeHabitStats(h, habitLogs, today, weekStartDay).currentStreak),
    0,
  );

  // Review form
  const existing = monthlyReviews.find((r) => r.monthKey === monthKey);
  const [biggestAchievements, setBiggestAchievements] = React.useState('');
  const [improved, setImproved] = React.useState('');
  const [struggledWith, setStruggledWith] = React.useState('');
  const [maintainedHabits, setMaintainedHabits] = React.useState('');
  const [changeNextMonth, setChangeNextMonth] = React.useState('');
  const [topPriorities, setTopPriorities] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [savedMsg, setSavedMsg] = React.useState(false);

  React.useEffect(() => {
    setBiggestAchievements(existing?.biggestAchievements ?? '');
    setImproved(existing?.improved ?? '');
    setStruggledWith(existing?.struggledWith ?? '');
    setMaintainedHabits(existing?.maintainedHabits ?? '');
    setChangeNextMonth(existing?.changeNextMonth ?? '');
    setTopPriorities(existing?.topPriorities ?? '');
    setSavedMsg(false);
  }, [existing, monthKey]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveReview({
        monthKey,
        biggestAchievements,
        improved,
        struggledWith,
        maintainedHabits,
        changeNextMonth,
        topPriorities,
      });
      setSavedMsg(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Monthly progress"
        subtitle={`${formatMonthLabel(monthKey)} overview and saved reflection`}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMonthKey((m) => addMonths(m, -1))}
              aria-label="Previous month"
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[140px] text-center text-sm font-semibold">
              {formatMonthLabel(monthKey)}
            </span>
            <button
              type="button"
              onClick={() => setMonthKey((m) => addMonths(m, 1))}
              aria-label="Next month"
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        }
      />

      {/* KPIs */}
      <section className="lifeos-card p-6 grid grid-cols-2 gap-6 sm:grid-cols-4 lg:grid-cols-7">
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">Planned</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{monthTasks.length}</div>
        </div>
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">Completed</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
            {completedTasks}
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">Missed</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-rose-600 dark:text-rose-400">
            {missedTasks}
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">Completion</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{completionPct}%</div>
        </div>
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">Habits</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{habitMonthPct}%</div>
        </div>
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">Workouts</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{monthWorkouts.length}</div>
        </div>
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">Goals</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{monthlyGoalPct}%</div>
        </div>
      </section>

      {/* Heatmap */}
      <section className="lifeos-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Monthly activity heatmap
          </h2>
          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Best week: {bestWeek ? `${bestWeek.label} (${bestWeek.pct}%)` : '—'} · Best day:{' '}
            {bestDay ? `${formatShortDate(bestDay.date)} (${bestDay.pct}%)` : '—'} · Current streak:{' '}
            {topStreak}d
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1.5 sm:grid-cols-11 lg:flex lg:flex-wrap lg:gap-1.5">
          {dailyData.map((d) => {
            const intensity =
              d.planned === 0 && d.habitPct === 0
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                : Math.max(d.pct, d.habitPct) >= 80
                  ? 'bg-emerald-600 text-white'
                  : Math.max(d.pct, d.habitPct) >= 50
                    ? 'bg-indigo-500 text-white'
                    : 'bg-indigo-200 text-indigo-950 dark:bg-indigo-900/60 dark:text-indigo-200';
            return (
              <div
                key={d.date}
                title={`${formatShortDate(d.date)} · Tasks ${d.done}/${d.planned} (${d.pct}%) · Habits ${d.habitPct}%`}
                className={`flex h-9 w-9 items-center justify-center rounded-md font-mono text-xs tabular-nums transition-transform hover:scale-105 ${intensity}`}
              >
                {d.day}
              </div>
            );
          })}
        </div>
      </section>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="lifeos-card p-6">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
            Daily productivity trend (%)
          </h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyData}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} strokeOpacity={0.35} vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 10, fill: chartTheme.tick }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: chartTheme.tick }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={chartTheme.tooltip} />
                <Area
                  type="monotone"
                  dataKey="pct"
                  name="Task %"
                  stroke="#4f46e5"
                  fill="#4f46e5"
                  fillOpacity={0.14}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lifeos-card p-6">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
            Weekly comparison &amp; workouts
          </h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyBuckets}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} strokeOpacity={0.35} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: chartTheme.tick }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: chartTheme.tick }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={chartTheme.tooltip} cursor={{ fill: chartTheme.cursor }} />
                <Bar dataKey="pct" name="Completion %" fill="#4f46e5" radius={[6, 6, 0, 0]} maxBarSize={36} />
                <Bar dataKey="workouts" name="Workouts" fill="#16a34a" radius={[6, 6, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Monthly Review */}
      <form
        onSubmit={handleSave}
        className="lifeos-card p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Monthly review — {formatMonthLabel(monthKey)}
          </h2>
          <div className="flex items-center gap-3">
            {savedMsg && (
              <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                Review saved
              </span>
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg lifeos-btn-primary px-3.5 py-2 text-xs font-medium disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? 'Saving...' : 'Save monthly review'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              What were my biggest achievements?
            </label>
            <textarea
              value={biggestAchievements}
              onChange={(e) => setBiggestAchievements(e.target.value)}
              rows={3}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              What did I improve this month?
            </label>
            <textarea
              value={improved}
              onChange={(e) => setImproved(e.target.value)}
              rows={3}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              What did I struggle with?
            </label>
            <textarea
              value={struggledWith}
              onChange={(e) => setStruggledWith(e.target.value)}
              rows={3}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Which habits did I maintain?
            </label>
            <textarea
              value={maintainedHabits}
              onChange={(e) => setMaintainedHabits(e.target.value)}
              rows={3}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              What should I change next month?
            </label>
            <textarea
              value={changeNextMonth}
              onChange={(e) => setChangeNextMonth(e.target.value)}
              rows={3}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              What are my top 3 priorities for next month?
            </label>
            <textarea
              value={topPriorities}
              onChange={(e) => setTopPriorities(e.target.value)}
              rows={3}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>
      </form>
    </div>
  );
}
