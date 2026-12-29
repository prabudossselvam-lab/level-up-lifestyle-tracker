import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  BookOpen,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Dumbbell,
  Flame,
  FolderKanban,
  HeartPulse,
  Paperclip,
  Pin,
  Plus,
  Sparkles,
  Target,
  TrendingUp,
  Zap,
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
  DailyPlan,
  DailyReflection,
  Goal,
  Habit,
  HabitLog,
  NavSection,
  Reminder,
  Task,
  Workout,
} from '../../shared/types.ts';
import {
  addDays,
  computeHabitStats,
  formatShortDate,
  formatTimeDisplay,
  formatWeekdayShort,
  getDailyQuote,
  getGreetingInTz,
  getNowTimeInTz,
  isHabitScheduledOnDate,
  isReminderDueOnDate,
} from '../../shared/date.ts';
import { generateInsights } from '../../lib/insights.ts';
import { detectScheduleOverlaps, evaluateFocusTasks } from '../../lib/planner.ts';
import { ProgressRing } from '../ProgressRing.tsx';
import { BrandEmblem } from '../AppShell.tsx';
import { EmptyState, getChartTheme } from '../ui/Surface.tsx';

interface DashboardViewProps {
  displayName: string;
  today: string;
  timezone: string;
  weekStartDay: number;
  timeFormat: '12h' | '24h';
  isDark: boolean;
  tasks: Task[];
  habits: Habit[];
  habitLogs: HabitLog[];
  reminders: Reminder[];
  workouts: Workout[];
  goals: Goal[];
  dailyPlans: DailyPlan[];
  dailyReflections: DailyReflection[];
  onNavigate: (section: NavSection) => void;
  onOpenPlanner: (date?: string) => void;
  onQuickAddTask: () => void;
  onQuickCreateInline: (title: string, date: string) => Promise<void>;
  onEditTask: (task: Task) => void;
  onToggleTaskComplete: (task: Task) => Promise<void>;
  onToggleHabitToday: (habit: Habit, completed: boolean) => Promise<void>;
}

const TIMELINE_ACCENTS = [
  'border-cyan-500/40 bg-cyan-500/[0.06] dark:border-cyan-400/45 dark:bg-cyan-500/[0.09] text-cyan-600 dark:text-cyan-300',
  'border-violet-500/40 bg-violet-500/[0.06] dark:border-violet-400/45 dark:bg-violet-500/[0.09] text-violet-600 dark:text-violet-300',
  'border-emerald-500/40 bg-emerald-500/[0.06] dark:border-emerald-400/45 dark:bg-emerald-500/[0.09] text-emerald-600 dark:text-emerald-300',
  'border-pink-500/40 bg-pink-500/[0.06] dark:border-pink-400/45 dark:bg-pink-500/[0.09] text-pink-600 dark:text-pink-300',
  'border-amber-500/40 bg-amber-500/[0.06] dark:border-amber-400/45 dark:bg-amber-500/[0.09] text-amber-600 dark:text-amber-300',
];

const BAR_GRADIENTS = [
  'lifeos-bar-cyan',
  'lifeos-bar-emerald',
  'lifeos-bar-pink',
  'lifeos-bar-violet',
];

const MOOD_LABELS: Record<DailyReflection['mood'], string> = {
  excellent: 'Excellent',
  good: 'Good',
  normal: 'Normal',
  low: 'Low',
  bad: 'Tough',
};

function FlameHeroIcon() {
  const uid = React.useId().replace(/:/g, '');
  const gradId = `flame-hero-${uid}`;
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className="h-16 w-16 sm:h-20 sm:w-20 drop-shadow-[0_0_22px_rgba(236,72,153,0.55)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#fb923c" />
          <stop offset="52%" stopColor="#ec4899" />
          <stop offset="100%" stopColor="#c084fc" />
        </linearGradient>
      </defs>
      <path
        d="M34 5C34 5 22 16 22 27c0 3 1 5.5 2.5 7.5-3.2-1.8-5.5-5.5-5.5-10 0 0-8 7.5-8 18C11 53.5 20.4 61 32 61s21-7.5 21-18.5C53 26.5 41 19 34 5z"
        fill={`url(#${gradId})`}
      />
      <path
        d="M32 34c-4.5 4-7 7.8-7 12.2 0 4.2 3.1 7.8 7 7.8s7-3.6 7-7.8c0-4.4-2.5-8.2-7-12.2z"
        fill="#fde047"
        fillOpacity="0.88"
      />
    </svg>
  );
}

export function DashboardView({
  displayName,
  today,
  timezone,
  weekStartDay,
  timeFormat,
  isDark,
  tasks,
  habits,
  habitLogs,
  reminders,
  workouts,
  goals,
  dailyPlans,
  dailyReflections,
  onNavigate,
  onOpenPlanner,
  onQuickAddTask,
  onQuickCreateInline,
  onEditTask,
  onToggleTaskComplete,
  onToggleHabitToday,
}: DashboardViewProps) {
  const greeting = getGreetingInTz(timezone);
  const firstName = (displayName || 'Friend').split(' ')[0];
  const quote = getDailyQuote(today);
  const chartTheme = getChartTheme(isDark);

  const [nowHHMM, setNowHHMM] = React.useState(() => getNowTimeInTz(timezone));
  const [quickTitle, setQuickTitle] = React.useState('');
  const [quickSaving, setQuickSaving] = React.useState(false);
  const [justCheckedHabitId, setJustCheckedHabitId] = React.useState<number | null>(null);

  React.useEffect(() => {
    setNowHHMM(getNowTimeInTz(timezone));
    const timer = window.setInterval(() => {
      setNowHHMM(getNowTimeInTz(timezone));
    }, 15000);
    return () => window.clearInterval(timer);
  }, [timezone]);

  const clockParts = React.useMemo(() => {
    const formatted = formatTimeDisplay(nowHHMM, timeFormat);
    const [timeStr, period] = formatted.split(' ');
    return { timeStr: timeStr || nowHHMM, period: period || (timeFormat === '24h' ? '24H' : '') };
  }, [nowHHMM, timeFormat]);

  const shortClockDate = `${formatWeekdayShort(today)}, ${formatShortDate(today)}`.toUpperCase();

  const todayTasks = React.useMemo(
    () =>
      tasks
        .filter((t) => t.plannedDate === today)
        .sort((a, b) => {
          const ta = a.plannedTime ?? '99:99';
          const tb = b.plannedTime ?? '99:99';
          return ta.localeCompare(tb);
        }),
    [tasks, today],
  );

  const totalTasks = todayTasks.length;
  const completedTasks = todayTasks.filter((t) => t.status === 'completed').length;
  const pendingTasks = todayTasks.filter((t) => t.status === 'pending').length;
  const missedTasks = todayTasks.filter(
    (t) => t.status === 'missed' || t.status === 'skipped',
  ).length;
  const completionPct =
    totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const activeHabits = habits.filter((h) => !h.archived);
  const habitsDueToday = activeHabits.filter((h) => isHabitScheduledOnDate(h, today));
  const habitsDoneToday = habitsDueToday.filter(
    (h) => computeHabitStats(h, habitLogs, today, weekStartDay).completedToday,
  ).length;
  const bestStreak = activeHabits.reduce((max, h) => {
    const st = computeHabitStats(h, habitLogs, today, weekStartDay);
    return Math.max(max, st.currentStreak);
  }, 0);

  const todayWorkout = workouts.find((w) => w.date === today) ?? null;

  const upcomingReminder = React.useMemo(() => {
    const candidates = reminders
      .filter((r) => r.status !== 'completed' && r.status !== 'dismissed')
      .filter((r) => r.lastCompletedDate !== today)
      .filter((r) => isReminderDueOnDate(r, today))
      .sort((a, b) => a.remindTime.localeCompare(b.remindTime));
    return candidates.find((r) => r.remindTime >= nowHHMM) ?? candidates[0] ?? null;
  }, [reminders, today, nowHHMM]);

  const priorityTasks = todayTasks
    .filter((t) => t.status === 'pending')
    .sort((a, b) => {
      const rank = { high: 0, medium: 1, low: 2 };
      return rank[a.priority] - rank[b.priority];
    });

  const scheduledTasks = todayTasks.filter((t) => Boolean(t.plannedTime));

  const todayPlan = React.useMemo(
    () => dailyPlans.find((p) => p.date === today) ?? null,
    [dailyPlans, today],
  );
  const focusEval = React.useMemo(
    () => evaluateFocusTasks(todayPlan?.focusTaskIds ?? [], todayTasks),
    [todayPlan, todayTasks],
  );

  // Use Today's Focus if selected, otherwise top 3 tasks from today
  const ringChecklistTasks = React.useMemo(() => {
    if (focusEval.selectedTasks.length > 0) return focusEval.selectedTasks;
    return todayTasks.slice(0, 3);
  }, [focusEval.selectedTasks, todayTasks]);

  const yesterday = addDays(today, -1);
  const tomorrow = addDays(today, 1);
  const yesterdayPendingCount = React.useMemo(
    () => tasks.filter((t) => t.plannedDate === yesterday && t.status === 'pending').length,
    [tasks, yesterday],
  );
  const overlapCount = React.useMemo(
    () => detectScheduleOverlaps(todayTasks).overlaps.length,
    [todayTasks],
  );

  // Last 7 days completion trend & bar overview (100% real records)
  const last7Series = React.useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = addDays(today, i - 6);
      const dayTasks = tasks.filter((t) => t.plannedDate === d);
      const done = dayTasks.filter((t) => t.status === 'completed').length;
      const planned = dayTasks.length;
      const rate = planned > 0 ? Math.round((done / planned) * 100) : 0;
      return {
        date: d,
        day: formatWeekdayShort(d),
        planned,
        completed: done,
        rate,
      };
    });
  }, [tasks, today]);

  const last7Totals = React.useMemo(() => {
    const planned = last7Series.reduce((s, d) => s + d.planned, 0);
    const completed = last7Series.reduce((s, d) => s + d.completed, 0);
    const rate = planned > 0 ? Math.round((completed / planned) * 100) : 0;

    let prevPlanned = 0;
    let prevCompleted = 0;
    for (let i = 7; i < 14; i++) {
      const d = addDays(today, -i);
      const dayTasks = tasks.filter((t) => t.plannedDate === d);
      prevPlanned += dayTasks.length;
      prevCompleted += dayTasks.filter((t) => t.status === 'completed').length;
    }
    const prevRate = prevPlanned > 0 ? Math.round((prevCompleted / prevPlanned) * 100) : null;
    const delta = prevRate !== null && planned > 0 ? rate - prevRate : null;

    return { planned, completed, rate, delta };
  }, [last7Series, tasks, today]);

  // Active goals sorted by priority/status
  const activeGoals = React.useMemo(() => {
    const rank = { high: 0, medium: 1, low: 2 };
    return goals
      .filter((g) => g.status !== 'paused')
      .sort((a, b) => {
        if (a.status === 'completed' && b.status !== 'completed') return 1;
        if (b.status === 'completed' && a.status !== 'completed') return -1;
        return rank[a.priority] - rank[b.priority];
      })
      .slice(0, 4);
  }, [goals]);

  // Latest reflection for Wellness & Quick Notes
  const todayReflection = React.useMemo(
    () => dailyReflections.find((r) => r.date === today) ?? null,
    [dailyReflections, today],
  );
  const latestReflection = todayReflection ?? dailyReflections[0] ?? null;

  const insights = React.useMemo(
    () => generateInsights({ tasks, habits, habitLogs, workouts, today, weekStartDay }),
    [tasks, habits, habitLogs, workouts, today, weekStartDay],
  );

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed || quickSaving) return;
    setQuickSaving(true);
    try {
      await onQuickCreateInline(trimmed, today);
      setQuickTitle('');
    } finally {
      setQuickSaving(false);
    }
  };

  const handleHabitTap = async (habit: Habit, nextCompleted: boolean) => {
    if (nextCompleted) {
      setJustCheckedHabitId(habit.id);
      window.setTimeout(() => setJustCheckedHabitId(null), 260);
    }
    await onToggleHabitToday(habit, nextCompleted);
  };

  const areaGradId = `trend-area-${isDark ? 'dark' : 'light'}`;
  const areaStrokeId = `trend-stroke-${isDark ? 'dark' : 'light'}`;

  return (
    <div className="space-y-5 lg:space-y-6">
      {/* Top Life OS Header Strip: Digital Clock | Brand Wordmark | Live Status */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-12 items-stretch">
        {/* Left glowing clock tile */}
        <div className="md:col-span-3 lifeos-card-cyan px-5 py-4 flex flex-col items-center justify-center text-center">
          <div className="flex items-start gap-1.5">
            <span className="font-mono text-3xl sm:text-[34px] font-bold leading-none tracking-tight tabular-nums text-cyan-600 dark:text-cyan-300 lifeos-clock-glow">
              {clockParts.timeStr}
            </span>
            {clockParts.period && (
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-700/80 dark:text-cyan-200/80 mt-0.5">
                {clockParts.period}
              </span>
            )}
          </div>
          <div className="mt-1.5 font-display text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-600 dark:text-slate-300">
            {shortClockDate}
          </div>
        </div>

        {/* Center gradient wordmark + greeting + inline quick-add */}
        <div className="md:col-span-6 lifeos-card px-5 py-4 flex flex-col justify-center">
          <div className="flex items-center justify-center gap-2.5 text-center">
            <BrandEmblem className="h-8 w-8 shrink-0 hidden sm:block" />
            <div className="min-w-0">
              <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight lifeos-text-gradient">
                LEVEL UP
              </h1>
              <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {greeting}, {firstName}
              </p>
            </div>
          </div>

          <form onSubmit={handleQuickSubmit} className="mt-3 flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Plus className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-cyan-600 dark:text-cyan-300" />
              <input
                type="text"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder="Quick add a task for today..."
                aria-label="Quick add a task for today"
                className="w-full rounded-xl border border-slate-200/90 bg-slate-50/90 pl-8 pr-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:outline-none dark:border-cyan-400/25 dark:bg-[#07090f]/75 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/70"
              />
            </div>
            <button
              type="submit"
              disabled={!quickTitle.trim() || quickSaving}
              className="whitespace-nowrap rounded-xl lifeos-btn-primary px-3.5 py-1.5 text-xs font-semibold disabled:opacity-45"
            >
              {quickSaving ? 'Adding...' : 'Add'}
            </button>
            <button
              type="button"
              onClick={onQuickAddTask}
              title="Open full task form with Why does this matter?"
              className="hidden sm:inline-flex whitespace-nowrap rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-cyan-400/50 hover:text-cyan-700 dark:border-cyan-400/25 dark:text-slate-300 dark:hover:text-cyan-200"
            >
              Details
            </button>
          </form>
        </div>

        {/* Right live workout/reminder status tile */}
        <button
          type="button"
          onClick={() => onNavigate(upcomingReminder ? 'settings' : 'fitness')}
          className="md:col-span-3 lifeos-card-violet px-5 py-4 flex flex-col items-center justify-center text-center hover:scale-[1.01]"
        >
          {upcomingReminder ? (
            <>
              <Bell className="h-6 w-6 text-violet-600 dark:text-cyan-300 mb-1.5" />
              <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-violet-700 dark:text-cyan-300 font-mono tabular-nums">
                {formatTimeDisplay(upcomingReminder.remindTime, timeFormat)}
              </div>
              <div className="mt-0.5 text-xs font-semibold text-slate-800 dark:text-slate-100 truncate max-w-full">
                {upcomingReminder.title}
              </div>
            </>
          ) : (
            <>
              <Dumbbell className="h-6 w-6 text-violet-600 dark:text-violet-300 mb-1.5" />
              <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-violet-700 dark:text-violet-300">
                {todayWorkout
                  ? todayWorkout.wentToGym
                    ? todayWorkout.splitType
                    : 'Rest Day'
                  : 'No Workout Logged'}
              </div>
              <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {todayWorkout
                  ? `${todayWorkout.durationMinutes} min · ${todayWorkout.completionStatus}`
                  : 'Tap to log session'}
              </div>
            </>
          )}
        </button>
      </section>

      {/* Alert strip when yesterday has unfinished tasks or schedule overlaps exist */}
      {(yesterdayPendingCount > 0 || overlapCount > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-50/80 px-4 py-2.5 text-xs dark:border-amber-400/35 dark:bg-amber-950/30">
          <div className="flex flex-wrap items-center gap-3">
            {yesterdayPendingCount > 0 && (
              <span className="font-medium text-amber-800 dark:text-amber-200">
                {yesterdayPendingCount} unfinished task{yesterdayPendingCount === 1 ? '' : 's'} from yesterday
              </span>
            )}
            {overlapCount > 0 && (
              <span className="inline-flex items-center gap-1 font-medium text-rose-700 dark:text-rose-300">
                <AlertTriangle className="h-3.5 w-3.5" />
                {overlapCount} schedule {overlapCount === 1 ? 'overlap' : 'overlaps'} today
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenPlanner(tomorrow)}
              className="rounded-lg border border-amber-400/40 px-2.5 py-1 font-medium text-amber-900 hover:bg-amber-100/70 dark:text-amber-200 dark:hover:bg-amber-500/15"
            >
              Plan tomorrow
            </button>
            <button
              type="button"
              onClick={() => onOpenPlanner(today)}
              className="inline-flex items-center gap-1 font-semibold text-cyan-700 dark:text-cyan-300"
            >
              <span>Review in Planner</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}

      {/* =====================================================
          ROW 1: Goals/Tasks Ring | Habits Flame | 7-Day Trend
          ===================================================== */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {/* Card 1: Daily Progress Ring + Focus Checklist */}
        <section className="lifeos-card-cyan p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <h2 className="lifeos-section-label text-slate-800 dark:text-slate-100">
              {focusEval.selectedTasks.length > 0 ? "Today's Focus" : 'Daily Tasks'}
            </h2>
            <button
              type="button"
              onClick={() => onOpenPlanner(today)}
              className="text-[11px] font-semibold text-cyan-600 hover:text-cyan-700 dark:text-cyan-300"
            >
              {focusEval.selectedTasks.length > 0 ? 'Edit focus' : 'Pick top 3'}
            </button>
          </div>

          <div className="mt-4 flex flex-col items-center">
            <ProgressRing
              value={completionPct}
              size={146}
              strokeWidth={11}
              sublabel={totalTasks > 0 ? 'Completed' : 'No tasks'}
            />
            <div className="mt-2 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {completedTasks} / {totalTasks} done · {pendingTasks} pending
              {missedTasks > 0 ? ` · ${missedTasks} skipped` : ''}
            </div>
          </div>

          <div className="mt-5 space-y-2.5 flex-1">
            {ringChecklistTasks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-cyan-500/30 bg-cyan-500/[0.04] px-3.5 py-3 text-center">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Add tasks for today to track your daily execution ring.
                </p>
                <button
                  type="button"
                  onClick={onQuickAddTask}
                  className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-cyan-600 dark:text-cyan-300"
                >
                  <Plus className="h-3.5 w-3.5" /> Add first task
                </button>
              </div>
            ) : (
              ringChecklistTasks.map((task, idx) => {
                const done = task.status === 'completed';
                const barCls = BAR_GRADIENTS[idx % BAR_GRADIENTS.length];
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => void onToggleTaskComplete(task)}
                    className="group w-full text-left rounded-xl px-2 py-1.5 hover:bg-slate-100/80 dark:hover:bg-white/[0.04] transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition-colors ${
                          done
                            ? 'border-cyan-400 bg-gradient-to-br from-cyan-500 to-violet-500 text-white'
                            : 'border-slate-300 dark:border-cyan-400/45'
                        }`}
                      >
                        {done && <Check className="h-3 w-3 stroke-[3]" />}
                      </span>
                      <span
                        className={`truncate text-xs font-medium flex-1 ${
                          done
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : 'text-slate-800 dark:text-slate-100'
                        }`}
                      >
                        {task.title}
                      </span>
                      <span className="font-mono text-[10px] uppercase text-slate-400 dark:text-slate-500">
                        {task.priority}
                      </span>
                    </div>
                    <div className="mt-1.5 ml-7 h-1.5 rounded-full bg-slate-200/80 dark:bg-white/[0.07] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-[width] duration-300 ${barCls}`}
                        style={{
                          width: done
                            ? '100%'
                            : task.priority === 'high'
                              ? '65%'
                              : task.priority === 'medium'
                                ? '40%'
                                : '20%',
                        }}
                      />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Card 2: Habits Flame Streak Hero */}
        <section className="lifeos-card-violet p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <h2 className="lifeos-section-label text-slate-800 dark:text-slate-100">
              Habits
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('habits')}
              className="text-[11px] font-semibold text-violet-600 hover:text-violet-700 dark:text-violet-300"
            >
              Manage
            </button>
          </div>

          <div className="mt-4 flex flex-col items-center text-center">
            <FlameHeroIcon />
            <div className="mt-2 font-display text-xl font-extrabold tracking-tight text-slate-900 dark:text-white tabular-nums">
              {bestStreak} DAY STREAK{bestStreak > 0 ? '!' : ''}
            </div>
            <div className="mt-0.5 font-mono text-xs tabular-nums text-slate-500 dark:text-pink-300/85">
              {habitsDoneToday}/{habitsDueToday.length} completed today
            </div>
          </div>

          <div className="mt-5 flex-1">
            {habitsDueToday.length === 0 ? (
              <div className="rounded-xl border border-dashed border-violet-500/30 bg-violet-500/[0.04] px-3.5 py-4 text-center">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  No habits scheduled today. Build daily routines to grow your streak.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('habits')}
                  className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-violet-600 dark:text-violet-300"
                >
                  <Plus className="h-3.5 w-3.5" /> Create habit
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {habitsDueToday.slice(0, 5).map((habit) => {
                  const stats = computeHabitStats(habit, habitLogs, today, weekStartDay);
                  const popping = justCheckedHabitId === habit.id;
                  return (
                    <button
                      key={habit.id}
                      type="button"
                      onClick={() => void handleHabitTap(habit, !stats.completedToday)}
                      className={`flex w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-left transition-all ${
                        stats.completedToday
                          ? 'border-emerald-500/35 bg-emerald-500/[0.08] dark:border-emerald-400/35 dark:bg-emerald-500/[0.12]'
                          : 'border-slate-200/80 bg-white/60 hover:border-pink-400/45 dark:border-white/[0.08] dark:bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className={popping ? 'animate-check-pop inline-flex' : 'inline-flex'}>
                          {stats.completedToday ? (
                            <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-500 dark:text-emerald-400" />
                          ) : (
                            <Circle className="h-4.5 w-4.5 shrink-0 text-slate-300 dark:text-slate-600" />
                          )}
                        </span>
                        <span
                          className={`truncate text-xs font-medium ${
                            stats.completedToday
                              ? 'line-through text-slate-400 dark:text-slate-400'
                              : 'text-slate-800 dark:text-slate-100'
                          }`}
                        >
                          {habit.title}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-pink-600 dark:text-pink-300 shrink-0">
                        <Flame className="h-3 w-3" />
                        {stats.currentStreak}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Card 3: 7-Day Task Completion Rate (Glowing AreaChart) */}
        <section className="lifeos-card-pink p-5 sm:p-6 flex flex-col md:col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between gap-2">
            <h2 className="lifeos-section-label text-slate-800 dark:text-slate-100">
              7-Day Execution
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('weekly')}
              className="text-[11px] font-semibold text-pink-600 hover:text-pink-700 dark:text-pink-300"
            >
              Weekly view
            </button>
          </div>

          <div className="mt-3">
            <div className="font-mono text-3xl sm:text-4xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white">
              {last7Totals.rate}%
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-xs">
              <TrendingUp className="h-3.5 w-3.5 text-emerald-500 dark:text-emerald-400" />
              <span className="font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
                {last7Totals.completed}/{last7Totals.planned} tasks completed
              </span>
              {last7Totals.delta !== null && (
                <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                  ({last7Totals.delta >= 0 ? '+' : ''}
                  {last7Totals.delta}% vs prev)
                </span>
              )}
            </div>
          </div>

          <div className="mt-4 flex-1 min-h-[168px]">
            {last7Totals.planned === 0 ? (
              <div className="h-full min-h-[150px] flex flex-col items-center justify-center rounded-xl border border-dashed border-pink-500/30 bg-pink-500/[0.04] px-4 text-center">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Complete tasks over the coming week to see your live consistency curve.
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={175}>
                <AreaChart data={last7Series} margin={{ top: 10, right: 8, left: -24, bottom: 0 }}>
                  <defs>
                    <linearGradient id={areaStrokeId} x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#22d3ee" />
                      <stop offset="50%" stopColor="#818cf8" />
                      <stop offset="100%" stopColor="#ec4899" />
                    </linearGradient>
                    <linearGradient id={areaGradId} x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="#ec4899" stopOpacity={isDark ? 0.35 : 0.22} />
                      <stop offset="55%" stopColor="#6366f1" stopOpacity={isDark ? 0.14 : 0.08} />
                      <stop offset="100%" stopColor="#22d3ee" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke={chartTheme.grid} strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="day"
                    tick={{ fill: chartTheme.tick, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fill: chartTheme.tick, fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    contentStyle={chartTheme.tooltip}
                    formatter={(value: unknown, name: unknown) => [
                      `${String(value)}%`,
                      name === 'rate' ? 'Completion' : String(name),
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="rate"
                    stroke={`url(#${areaStrokeId})`}
                    strokeWidth={3}
                    fill={`url(#${areaGradId})`}
                    dot={{ r: 3.5, fill: '#ec4899', strokeWidth: 0 }}
                    activeDot={{ r: 5.5, fill: '#22d3ee', stroke: '#ffffff', strokeWidth: 1.5 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>
      </div>

      {/* =====================================================
          ROW 2: Today's Schedule | Active Goals | Quick Notes
          ===================================================== */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {/* Card 4: Today's Schedule Timeline */}
        <section className="lifeos-card-cyan p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <h2 className="lifeos-section-label text-slate-800 dark:text-slate-100">
              Today&apos;s Schedule
            </h2>
            <button
              type="button"
              onClick={() => onOpenPlanner(today)}
              className="text-[11px] font-semibold text-cyan-600 hover:text-cyan-700 dark:text-cyan-300"
            >
              Planner
            </button>
          </div>

          {scheduledTasks.length === 0 ? (
            <EmptyState
              compact
              icon={Clock}
              title="No timed blocks today"
              description="Add a start time to any task to build your color-coded daily schedule."
              actionLabel="Schedule a task"
              onAction={() => onOpenPlanner(today)}
            />
          ) : (
            <div className="mt-4 space-y-2.5">
              {scheduledTasks.slice(0, 6).map((task, idx) => {
                const accent = TIMELINE_ACCENTS[idx % TIMELINE_ACCENTS.length];
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => onEditTask(task)}
                    className={`w-full rounded-xl border px-3.5 py-2.5 text-left transition-transform hover:translate-x-0.5 ${accent}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold tabular-nums">
                        {formatTimeDisplay(task.plannedTime, timeFormat)}
                        {task.estimatedMinutes ? ` · ${task.estimatedMinutes}m` : ''}
                      </span>
                      <span className="text-[10px] font-semibold uppercase tracking-wider opacity-80">
                        {task.status}
                      </span>
                    </div>
                    <div
                      className={`mt-0.5 text-xs font-semibold truncate text-slate-900 dark:text-white ${
                        task.status === 'completed' ? 'line-through opacity-60' : ''
                      }`}
                    >
                      {task.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {task.category}
                      {task.whyImportant ? ` · ${task.whyImportant}` : ''}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Card 5: Active Goals */}
        <section className="lifeos-card-violet p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <h2 className="lifeos-section-label text-slate-800 dark:text-slate-100">
              Active Goals
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('goals')}
              className="text-[11px] font-semibold text-violet-600 hover:text-violet-700 dark:text-violet-300"
            >
              View all
            </button>
          </div>

          {activeGoals.length === 0 ? (
            <EmptyState
              compact
              icon={Target}
              title="No active goals yet"
              description="Define your 2027 yearly, monthly, or weekly goals and link tasks to track progress."
              actionLabel="Create goal"
              onAction={() => onNavigate('goals')}
            />
          ) : (
            <div className="mt-4 space-y-3">
              {activeGoals.map((goal, idx) => {
                const barCls =
                  goal.status === 'completed'
                    ? 'lifeos-bar-emerald'
                    : BAR_GRADIENTS[idx % BAR_GRADIENTS.length];
                const statusLabel =
                  goal.status === 'completed'
                    ? 'COMPLETED'
                    : goal.progressPct >= 60
                      ? 'ON TRACK'
                      : goal.priority === 'high' && goal.progressPct < 30
                        ? 'NEEDS FOCUS'
                        : 'IN PROGRESS';
                return (
                  <button
                    key={goal.id}
                    type="button"
                    onClick={() => onNavigate('goals')}
                    className="w-full rounded-xl border border-slate-200/80 bg-white/60 p-3 text-left transition-colors hover:border-violet-400/55 dark:border-white/[0.1] dark:bg-white/[0.03]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 min-w-0">
                        <FolderKanban className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-300" />
                        <span className="truncate text-xs font-bold uppercase tracking-wide text-slate-800 dark:text-slate-100">
                          {goal.title}
                        </span>
                      </span>
                      <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-500 dark:text-slate-300 shrink-0">
                        {goal.progressPct}%
                      </span>
                    </div>
                    <div className="mt-2 h-5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/[0.08] relative flex items-center">
                      <div
                        className={`h-full rounded-full transition-[width] duration-500 ${barCls}`}
                        style={{ width: `${Math.max(12, Math.min(100, goal.progressPct))}%` }}
                      />
                      <span className="absolute inset-0 flex items-center justify-center font-display text-[9px] font-bold uppercase tracking-[0.12em] text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]">
                        {statusLabel}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Card 6: Quick Notes / Reflection (Pink-magenta glass panel) */}
        <section className="lifeos-card-note p-5 sm:p-6 flex flex-col md:col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between gap-2">
            <h2 className="lifeos-section-label text-pink-800 dark:text-pink-200">
              Quick Notes
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('journal')}
                className="text-[11px] font-semibold text-pink-700 hover:text-pink-800 dark:text-pink-300"
              >
                Open Journal
              </button>
            </div>
          </div>

          <div className="mt-4 flex-1 rounded-2xl border border-pink-400/35 bg-white/55 p-4 dark:border-pink-400/30 dark:bg-pink-950/35 flex flex-col">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.12em] text-pink-700 dark:text-pink-300">
              <span className="inline-flex items-center gap-1.5">
                <Paperclip className="h-3.5 w-3.5" />
                2027 Reflection
              </span>
              <Pin className="h-3.5 w-3.5" />
            </div>

            {todayPlan?.morningIntention || latestReflection ? (
              <div className="mt-3 space-y-3 text-sm leading-relaxed text-slate-800 dark:text-pink-50/95">
                {todayPlan?.morningIntention && (
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-pink-600 dark:text-pink-300">
                      Morning intention
                    </div>
                    <p className="mt-0.5 italic line-clamp-3">{todayPlan.morningIntention}</p>
                  </div>
                )}
                {latestReflection?.accomplished && (
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-pink-600 dark:text-pink-300">
                      {todayReflection ? 'Today win' : `Latest (${formatShortDate(latestReflection.date)})`}
                    </div>
                    <p className="mt-0.5 italic line-clamp-3">{latestReflection.accomplished}</p>
                  </div>
                )}
                {latestReflection?.improveTomorrow && (
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-pink-600 dark:text-pink-300">
                      Next focus
                    </div>
                    <p className="mt-0.5 italic line-clamp-2">{latestReflection.improveTomorrow}</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="my-auto py-6 text-center">
                <BookOpen className="mx-auto h-6 w-6 text-pink-500/80 dark:text-pink-300/80" />
                <p className="mt-2 text-xs text-slate-600 dark:text-pink-200/80">
                  Capture your morning intention in Planner or log an evening reflection in Journal.
                </p>
                <div className="mt-3 flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenPlanner(today)}
                    className="rounded-lg border border-pink-400/45 px-2.5 py-1 text-[11px] font-semibold text-pink-700 dark:text-pink-200"
                  >
                    Set intention
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('journal')}
                    className="rounded-lg bg-pink-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-pink-500"
                  >
                    Write reflection
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* =====================================================
          ROW 3: Weekly Overview + Quote | Fitness & Wellness | Insights & Queue
          ===================================================== */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {/* Column 1: Dual Bar Chart + Daily Quote */}
        <div className="flex flex-col gap-5">
          <section className="lifeos-card-cyan p-5 sm:p-6 flex-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="lifeos-section-label text-slate-800 dark:text-slate-100">
                Weekly Overview
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('monthly')}
                className="text-[11px] font-semibold text-cyan-600 hover:text-cyan-700 dark:text-cyan-300"
              >
                Monthly
              </button>
            </div>

            {last7Totals.planned === 0 ? (
              <div className="mt-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Planned vs completed task bars will appear as you track your week.
              </div>
            ) : (
              <div className="mt-4">
                <ResponsiveContainer width="100%" height={150}>
                  <BarChart data={last7Series} margin={{ top: 4, right: 4, left: -26, bottom: 0 }}>
                    <CartesianGrid stroke={chartTheme.grid} strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="day"
                      tick={{ fill: chartTheme.tick, fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: chartTheme.tick, fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={chartTheme.tooltip}
                      cursor={{ fill: chartTheme.cursor }}
                    />
                    <Bar dataKey="planned" name="Planned" fill="#22d3ee" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="completed" name="Completed" fill="#ec4899" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
                <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-200/70 pt-3 dark:border-white/[0.08]">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Total Planned
                    </div>
                    <div className="font-mono text-lg font-bold tabular-nums text-cyan-600 dark:text-cyan-300">
                      {last7Totals.planned}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Completed
                    </div>
                    <div className="font-mono text-lg font-bold tabular-nums text-pink-600 dark:text-pink-400">
                      {last7Totals.completed}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Daily Quote Glow Box */}
          <section className="lifeos-card-pink px-5 py-4">
            <p className="font-display text-sm italic font-medium leading-relaxed text-slate-800 dark:text-pink-50">
              &ldquo;{quote}&rdquo;
            </p>
            <div className="mt-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-pink-600 dark:text-pink-300">
              Daily Focus · {shortClockDate}
            </div>
          </section>
        </div>

        {/* Column 2: Fitness & Wellness Metrics (100% real data) */}
        <section className="lifeos-card-violet p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <h2 className="lifeos-section-label text-slate-800 dark:text-slate-100">
              Fitness &amp; Wellness
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('fitness')}
              className="text-[11px] font-semibold text-violet-600 hover:text-violet-700 dark:text-violet-300"
            >
              Open Fitness
            </button>
          </div>

          <div className="mt-4 space-y-4 flex-1">
            {/* Workout status */}
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-pink-500/35 bg-pink-500/10 text-pink-600 dark:text-pink-400">
                <Dumbbell className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Today&apos;s Session
                </div>
                <div className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                  {todayWorkout
                    ? todayWorkout.wentToGym
                      ? `${todayWorkout.title} (${todayWorkout.splitType})`
                      : 'Rest Day Logged'
                    : 'Not logged yet'}
                </div>
                {todayWorkout && (
                  <div className="mt-1 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-300">
                    {todayWorkout.durationMinutes} min · {todayWorkout.completionStatus}
                  </div>
                )}
              </div>
            </div>

            {/* Exercises completed bar */}
            {todayWorkout && todayWorkout.exercises.length > 0 && (
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-500/35 bg-cyan-500/10 text-cyan-600 dark:text-cyan-300">
                  <HeartPulse className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <span>Exercises Done</span>
                    <span className="font-mono text-cyan-600 dark:text-cyan-300 tabular-nums">
                      {todayWorkout.exercises.filter((e) => e.completed).length}/
                      {todayWorkout.exercises.length}
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full rounded-full bg-slate-200 dark:bg-white/[0.08] overflow-hidden">
                    <div
                      className="h-full rounded-full lifeos-bar-cyan transition-[width] duration-300"
                      style={{
                        width: `${Math.round(
                          (todayWorkout.exercises.filter((e) => e.completed).length /
                            todayWorkout.exercises.length) *
                            100,
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Logged mood & energy from Journal */}
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-violet-500/35 bg-violet-500/10 text-violet-600 dark:text-violet-300">
                <Zap className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <span>Energy Level</span>
                  <span className="font-mono tabular-nums text-slate-700 dark:text-violet-200">
                    {latestReflection ? `${latestReflection.energyLevel} / 5` : 'Not logged'}
                  </span>
                </div>
                <div className="mt-2 h-2 w-full rounded-full bg-slate-200 dark:bg-white/[0.08] overflow-hidden">
                  <div
                    className="h-full rounded-full lifeos-bar-pink transition-[width] duration-300"
                    style={{
                      width: latestReflection ? `${(latestReflection.energyLevel / 5) * 100}%` : '0%',
                    }}
                  />
                </div>
                {latestReflection && (
                  <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    Mood: <span className="font-medium text-slate-700 dark:text-slate-200">{MOOD_LABELS[latestReflection.mood]}</span>
                    {!todayReflection ? ` · from ${formatShortDate(latestReflection.date)}` : ' · today'}
                  </div>
                )}
              </div>
            </div>

            {!todayWorkout && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('fitness')}
                  className="w-full rounded-xl border border-violet-400/40 bg-violet-500/[0.08] py-2 text-xs font-semibold text-violet-700 hover:bg-violet-500/15 dark:text-violet-200 transition-colors"
                >
                  Log Today&apos;s Workout
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Column 3: Priority Queue & Honest Insights */}
        <section className="lifeos-card-pink p-5 sm:p-6 flex flex-col md:col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between gap-2">
            <h2 className="lifeos-section-label text-slate-800 dark:text-slate-100">
              Priority Queue &amp; Insights
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-[11px] font-semibold text-pink-600 hover:text-pink-700 dark:text-pink-300"
            >
              All tasks
            </button>
          </div>

          <div className="mt-4 space-y-2.5">
            {priorityTasks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-pink-500/30 bg-pink-500/[0.04] px-3.5 py-3 text-center text-xs text-slate-500 dark:text-slate-400">
                {totalTasks === 0 ? 'No pending tasks queued today.' : 'All planned tasks complete!'}
              </div>
            ) : (
              priorityTasks.slice(0, 4).map((task, idx) => (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => onEditTask(task)}
                  className="w-full rounded-xl border border-slate-200/80 bg-white/60 px-3 py-2.5 text-left transition-colors hover:border-cyan-400/50 dark:border-white/[0.08] dark:bg-white/[0.03]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                      {task.title}
                    </span>
                    <span className="text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400 shrink-0">
                      {task.priority}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="h-1.5 flex-1 rounded-full bg-slate-200 dark:bg-white/[0.08] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${BAR_GRADIENTS[idx % BAR_GRADIENTS.length]}`}
                        style={{
                          width: task.priority === 'high' ? '85%' : task.priority === 'medium' ? '55%' : '30%',
                        }}
                      />
                    </div>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-[90px]">
                      {task.category}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="mt-4 pt-3.5 border-t border-slate-200/70 dark:border-white/[0.08] flex-1">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-cyan-700 dark:text-cyan-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Insights</span>
            </div>
            {insights.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                Complete a few tasks, habits, or workouts to unlock honest productivity insights.
              </p>
            ) : (
              <ul className="mt-2 space-y-2">
                {insights.slice(0, 3).map((item) => (
                  <li key={item.id} className="text-xs leading-relaxed text-slate-700 dark:text-slate-300 flex gap-2">
                    <span
                      className={`font-mono text-[10px] font-bold uppercase mt-0.5 shrink-0 ${
                        item.tone === 'positive'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : item.tone === 'attention'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-cyan-600 dark:text-cyan-300'
                      }`}
                    >
                      {item.tone === 'positive' ? 'UP' : item.tone === 'attention' ? 'TIP' : 'INFO'}
                    </span>
                    <span>{item.text}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
