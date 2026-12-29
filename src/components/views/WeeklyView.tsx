import React from 'react';
import { ChevronLeft, ChevronRight, Save } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  Habit,
  HabitLog,
  Task,
  WeeklyReview,
  Workout,
} from '../../shared/types.ts';
import {
  addDays,
  formatShortDate,
  formatWeekdayLong,
  formatWeekdayShort,
  getWeekBounds,
  isHabitScheduledOnDate,
} from '../../shared/date.ts';
import { PageHeader, getChartTheme } from '../ui/Surface.tsx';

interface WeeklyViewProps {
  today: string;
  weekStartDay: number;
  isDark: boolean;
  tasks: Task[];
  habits: Habit[];
  habitLogs: HabitLog[];
  workouts: Workout[];
  weeklyReviews: WeeklyReview[];
  onSaveReview: (data: Omit<WeeklyReview, 'id' | 'userId' | 'updatedAt'>) => Promise<void>;
}

export function WeeklyView({
  today,
  weekStartDay,
  isDark,
  tasks,
  habits,
  habitLogs,
  workouts,
  weeklyReviews,
  onSaveReview,
}: WeeklyViewProps) {
  const chartTheme = getChartTheme(isDark);
  const [anchorDate, setAnchorDate] = React.useState(today);
  const week = getWeekBounds(anchorDate, weekStartDay);
  const activeHabits = habits.filter((h) => !h.archived);

  const dailyStats = React.useMemo(() => {
    return week.days.map((date) => {
      const dayTasks = tasks.filter((t) => t.plannedDate === date);
      const completed = dayTasks.filter((t) => t.status === 'completed').length;
      const missed = dayTasks.filter(
        (t) => t.status === 'missed' || t.status === 'skipped',
      ).length;
      const pct = dayTasks.length > 0 ? Math.round((completed / dayTasks.length) * 100) : 0;

      const scheduledHabits = activeHabits.filter((h) => isHabitScheduledOnDate(h, date));
      const habitsDone = scheduledHabits.filter((h) =>
        habitLogs.some((l) => l.habitId === h.id && l.date === date && l.completed),
      ).length;
      const habitPct =
        scheduledHabits.length > 0 ? Math.round((habitsDone / scheduledHabits.length) * 100) : 0;

      const workoutDone = workouts.some((w) => w.date === date && w.wentToGym);
      return {
        date,
        day: formatWeekdayShort(date),
        planned: dayTasks.length,
        completed,
        missed,
        pct,
        habitPct,
        habitsDone,
        workoutDone,
      };
    });
  }, [week.days, tasks, activeHabits, habitLogs, workouts]);

  const totalPlanned = dailyStats.reduce((s, d) => s + d.planned, 0);
  const totalCompleted = dailyStats.reduce((s, d) => s + d.completed, 0);
  const totalMissed = dailyStats.reduce((s, d) => s + d.missed, 0);
  const weeklyPct = totalPlanned > 0 ? Math.round((totalCompleted / totalPlanned) * 100) : 0;
  const workoutsCount = dailyStats.filter((d) => d.workoutDone).length;

  const daysWithTasks = dailyStats.filter((d) => d.planned > 0);
  const mostProductive =
    daysWithTasks.length > 0
      ? [...daysWithTasks].sort((a, b) => b.pct - a.pct || b.completed - a.completed)[0]
      : null;
  const leastProductive =
    daysWithTasks.length > 1
      ? [...daysWithTasks].sort((a, b) => a.pct - b.pct || a.completed - b.completed)[0]
      : null;

  const avgHabitPct = React.useMemo(() => {
    if (activeHabits.length === 0) return 0;
    const completedLookup = new Set(
      habitLogs.filter((l) => l.completed).map((l) => `${l.habitId}:${l.date}`),
    );
    let totalTarget = 0;
    let totalDone = 0;
    for (const h of activeHabits) {
      if (h.frequencyType === 'weekly') {
        const target = Math.max(1, Math.min(7, h.targetDaysPerWeek));
        const done = week.days.filter((d) => completedLookup.has(`${h.id}:${d}`)).length;
        totalTarget += target;
        totalDone += Math.min(done, target);
      } else {
        for (const d of week.days) {
          if (isHabitScheduledOnDate(h, d)) {
            totalTarget += 1;
            if (completedLookup.has(`${h.id}:${d}`)) totalDone += 1;
          }
        }
      }
    }
    return totalTarget > 0 ? Math.round((totalDone / totalTarget) * 100) : 0;
  }, [activeHabits, habitLogs, week.days]);

  // Weekly review form
  const existingReview = weeklyReviews.find((r) => r.weekStartDate === week.start);
  const [accomplished, setAccomplished] = React.useState('');
  const [failedToComplete, setFailedToComplete] = React.useState('');
  const [consistentHabits, setConsistentHabits] = React.useState('');
  const [needsImprovement, setNeedsImprovement] = React.useState('');
  const [nextWeekFocus, setNextWeekFocus] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [savedMsg, setSavedMsg] = React.useState(false);

  React.useEffect(() => {
    setAccomplished(existingReview?.accomplished ?? '');
    setFailedToComplete(existingReview?.failedToComplete ?? '');
    setConsistentHabits(existingReview?.consistentHabits ?? '');
    setNeedsImprovement(existingReview?.needsImprovement ?? '');
    setNextWeekFocus(existingReview?.nextWeekFocus ?? '');
    setSavedMsg(false);
  }, [existingReview, week.start]);

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveReview({
        weekStartDate: week.start,
        weekEndDate: week.end,
        accomplished,
        failedToComplete,
        consistentHabits,
        needsImprovement,
        nextWeekFocus,
      });
      setSavedMsg(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Weekly progress"
        subtitle={`${formatShortDate(week.start)} – ${formatShortDate(week.end)}`}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAnchorDate((d) => addDays(d, -7))}
              aria-label="Previous week"
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setAnchorDate(today)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              This week
            </button>
            <button
              type="button"
              onClick={() => setAnchorDate((d) => addDays(d, 7))}
              aria-label="Next week"
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        }
      />

      {/* Summary metrics */}
      <section className="lifeos-card p-6 grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6">
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">Planned</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{totalPlanned}</div>
        </div>
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">Completed</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
            {totalCompleted}
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">Missed / skipped</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-rose-600 dark:text-rose-400">
            {totalMissed}
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">Task rate</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{weeklyPct}%</div>
        </div>
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">Habit avg</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{avgHabitPct}%</div>
        </div>
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">Workouts</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{workoutsCount}</div>
        </div>
      </section>

      {/* Productivity insights */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="lifeos-card p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Most productive day</div>
          <div className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">
            {mostProductive
              ? `${formatWeekdayLong(mostProductive.date)} (${mostProductive.pct}%)`
              : 'Insufficient data yet'}
          </div>
        </div>
        <div className="lifeos-card p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Least productive day</div>
          <div className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">
            {leastProductive
              ? `${formatWeekdayLong(leastProductive.date)} (${leastProductive.pct}%)`
              : 'Log at least two active days'}
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="lifeos-card p-6">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
            Daily task completion (%)
          </h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyStats}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} strokeOpacity={0.35} vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: chartTheme.tick }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: chartTheme.tick }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={chartTheme.tooltip} cursor={{ fill: chartTheme.cursor }} />
                <Bar dataKey="pct" name="Completion %" fill="#4f46e5" radius={[6, 6, 0, 0]} maxBarSize={38} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lifeos-card p-6">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
            Habit consistency (%)
          </h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={dailyStats}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} strokeOpacity={0.35} vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: chartTheme.tick }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: chartTheme.tick }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={chartTheme.tooltip} />
                <Line
                  type="monotone"
                  dataKey="habitPct"
                  name="Habits %"
                  stroke="#16a34a"
                  strokeWidth={2.2}
                  dot={{ r: 4, fill: '#16a34a' }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Weekly Review */}
      <form
        onSubmit={handleSaveReview}
        className="lifeos-card p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Weekly review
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
              <span>{saving ? 'Saving...' : 'Save review'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              1. What did I accomplish?
            </label>
            <textarea
              value={accomplished}
              onChange={(e) => setAccomplished(e.target.value)}
              rows={3}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              2. What did I fail to complete?
            </label>
            <textarea
              value={failedToComplete}
              onChange={(e) => setFailedToComplete(e.target.value)}
              rows={3}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              3. What habits were consistent?
            </label>
            <textarea
              value={consistentHabits}
              onChange={(e) => setConsistentHabits(e.target.value)}
              rows={3}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              4. What needs improvement?
            </label>
            <textarea
              value={needsImprovement}
              onChange={(e) => setNeedsImprovement(e.target.value)}
              rows={3}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            5. What should I focus on next week?
          </label>
          <textarea
            value={nextWeekFocus}
            onChange={(e) => setNextWeekFocus(e.target.value)}
            rows={2}
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
      </form>
    </div>
  );
}
