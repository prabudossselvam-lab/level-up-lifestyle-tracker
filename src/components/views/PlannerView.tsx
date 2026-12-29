import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Moon,
  Plus,
  Sparkles,
  Star,
  Sun,
  X,
} from 'lucide-react';
import type {
  DailyPlan,
  NavSection,
  Priority,
  Task,
  TaskStatus,
} from '../../shared/types.ts';
import {
  addDays,
  formatLongDate,
  formatShortDate,
  formatTimeDisplay,
  getNowTimeInTz,
} from '../../shared/date.ts';
import {
  compareEstimatedVsActual,
  detectScheduleOverlaps,
  evaluateFocusTasks,
  formatMinutesLabel,
  getTaskDurationMinutes,
  suggestBalancedSchedule,
  type ScheduleSuggestion,
} from '../../lib/planner.ts';
import { EmptyState, PageHeader } from '../ui/Surface.tsx';

interface PlannerViewProps {
  today: string;
  timezone: string;
  timeFormat: '12h' | '24h';
  categories: string[];
  tasks: Task[];
  dailyPlans: DailyPlan[];
  initialDate?: string;
  onNavigate: (section: NavSection) => void;
  onCreateTaskQuick: (payload: {
    title: string;
    plannedDate: string;
    priority: Priority;
    estimatedMinutes: number | null;
    category: string;
  }) => Promise<void>;
  onOpenNewTaskModal: (date: string) => void;
  onEditTask: (task: Task) => void;
  onUpdateTask: (
    task: Task,
    patch: Partial<Task> & { rescheduleTo?: string },
    successMsg?: string,
  ) => Promise<void>;
  onSaveDailyPlan: (
    payload: Omit<DailyPlan, 'id' | 'userId' | 'updatedAt'>,
    silent?: boolean,
  ) => Promise<void>;
}

const DEFAULT_START = '08:00';
const DEFAULT_END = '20:00';
const DURATION_PRESETS = [15, 30, 45, 60];

export function PlannerView({
  today,
  timezone,
  timeFormat,
  categories,
  tasks,
  dailyPlans,
  initialDate,
  onNavigate,
  onCreateTaskQuick,
  onOpenNewTaskModal,
  onEditTask,
  onUpdateTask,
  onSaveDailyPlan,
}: PlannerViewProps) {
  const yesterday = addDays(today, -1);
  const tomorrow = addDays(today, 1);
  const nowHour = Number.parseInt((getNowTimeInTz(timezone).split(':')[0] ?? '9'), 10);

  const [selectedDate, setSelectedDate] = React.useState(initialDate ?? today);
  const [mode, setMode] = React.useState<'morning' | 'evening'>(
    nowHour >= 17 && (initialDate ?? today) === today ? 'evening' : 'morning',
  );

  // Sync if user clicked "Plan tomorrow" from Dashboard
  React.useEffect(() => {
    if (initialDate) {
      setSelectedDate(initialDate);
      if (initialDate > today) setMode('morning');
    }
  }, [initialDate, today]);

  const savedPlan = React.useMemo(
    () => dailyPlans.find((p) => p.date === selectedDate) ?? null,
    [dailyPlans, selectedDate],
  );

  const [availableStart, setAvailableStart] = React.useState(DEFAULT_START);
  const [availableEnd, setAvailableEnd] = React.useState(DEFAULT_END);
  const [morningIntention, setMorningIntention] = React.useState('');
  const [eveningSummary, setEveningSummary] = React.useState('');
  const [planSaving, setPlanSaving] = React.useState(false);

  // Quick-add state
  const [quickTitle, setQuickTitle] = React.useState('');
  const [quickPriority, setQuickPriority] = React.useState<Priority>('medium');
  const [quickEstimate, setQuickEstimate] = React.useState<number | null>(30);
  const [quickSaving, setQuickSaving] = React.useState(false);

  // Suggestion preview state (never auto-applied!)
  const [previewOpen, setPreviewOpen] = React.useState(false);
  const [applyingSchedule, setApplyingSchedule] = React.useState(false);
  const [showOlderOverdue, setShowOlderOverdue] = React.useState(false);

  // Inline actual-minutes drafts for evening review
  const [actualDrafts, setActualDrafts] = React.useState<Record<number, string>>({});
  const [focusHint, setFocusHint] = React.useState<string | null>(null);
  const [windowError, setWindowError] = React.useState<string | null>(null);

  React.useEffect(() => {
    setAvailableStart(savedPlan?.availableStart ?? DEFAULT_START);
    setAvailableEnd(savedPlan?.availableEnd ?? DEFAULT_END);
    setMorningIntention(savedPlan?.morningIntention ?? '');
    setEveningSummary(savedPlan?.eveningSummary ?? '');
    setPreviewOpen(false);
    setWindowError(null);
    setFocusHint(null);
  }, [selectedDate, savedPlan?.id, savedPlan?.availableStart, savedPlan?.availableEnd, savedPlan?.morningIntention, savedPlan?.eveningSummary]);

  const dayTasks = React.useMemo(
    () =>
      tasks
        .filter((t) => t.plannedDate === selectedDate)
        .sort((a, b) => {
          const pr = { high: 0, medium: 1, low: 2 };
          if (a.status === 'pending' && b.status !== 'pending') return -1;
          if (a.status !== 'pending' && b.status === 'pending') return 1;
          const ta = a.plannedTime ?? '99:99';
          const tb = b.plannedTime ?? '99:99';
          if (ta !== tb) return ta.localeCompare(tb);
          return pr[a.priority] - pr[b.priority];
        }),
    [tasks, selectedDate],
  );

  // Focus task IDs restricted to tasks still belonging to the user (and shown on selected date)
  const focusTaskIds = React.useMemo(
    () => (savedPlan?.focusTaskIds ?? []).filter((id) => dayTasks.some((t) => t.id === id)),
    [savedPlan, dayTasks],
  );
  const focusSet = React.useMemo(() => new Set(focusTaskIds), [focusTaskIds]);
  const focusEval = React.useMemo(
    () => evaluateFocusTasks(focusTaskIds, dayTasks),
    [focusTaskIds, dayTasks],
  );

  const yesterdayUnfinished = React.useMemo(
    () => tasks.filter((t) => t.plannedDate === yesterday && t.status === 'pending'),
    [tasks, yesterday],
  );
  const olderUnfinished = React.useMemo(
    () => tasks.filter((t) => t.plannedDate < yesterday && t.status === 'pending'),
    [tasks, yesterday],
  );

  const overlapInfo = React.useMemo(() => detectScheduleOverlaps(dayTasks), [dayTasks]);

  const schedulePlan = React.useMemo(
    () =>
      suggestBalancedSchedule({
        tasks: dayTasks,
        availableStart,
        availableEnd: availableEnd > availableStart ? availableEnd : '23:59',
        focusTaskIds,
      }),
    [dayTasks, availableStart, availableEnd, focusTaskIds],
  );

  const timeComparison = React.useMemo(
    () => compareEstimatedVsActual(dayTasks),
    [dayTasks],
  );

  const totalDayEstimated = React.useMemo(
    () =>
      dayTasks
        .filter((t) => t.status !== 'skipped' && t.status !== 'missed')
        .reduce((sum, t) => sum + getTaskDurationMinutes(t).minutes, 0),
    [dayTasks],
  );

  const capacityPct = Math.min(
    140,
    schedulePlan.availableMinutes > 0
      ? Math.round((totalDayEstimated / schedulePlan.availableMinutes) * 100)
      : 0,
  );

  const highPriorityPending = dayTasks.filter(
    (t) => t.priority === 'high' && t.status === 'pending',
  );

  const persistPlan = async (
    overrides?: Partial<Omit<DailyPlan, 'id' | 'userId' | 'updatedAt'>>,
    silent = false,
  ) => {
    const start = overrides?.availableStart ?? availableStart;
    const end = overrides?.availableEnd ?? availableEnd;
    if (end <= start) {
      setWindowError('End time must be after start time.');
      return;
    }
    setWindowError(null);
    setPlanSaving(true);
    try {
      await onSaveDailyPlan(
        {
          date: selectedDate,
          focusTaskIds: overrides?.focusTaskIds ?? focusTaskIds,
          availableStart: start,
          availableEnd: end,
          morningIntention: overrides?.morningIntention ?? morningIntention,
          eveningSummary: overrides?.eveningSummary ?? eveningSummary,
        },
        silent,
      );
    } finally {
      setPlanSaving(false);
    }
  };

  const handleToggleFocus = async (taskId: number) => {
    setFocusHint(null);
    let next: number[];
    if (focusSet.has(taskId)) {
      next = focusTaskIds.filter((id) => id !== taskId);
    } else {
      if (focusTaskIds.length >= 3) {
        setFocusHint("You can select up to 3 priorities for Today's Focus. Remove one to swap.");
        return;
      }
      next = [...focusTaskIds, taskId];
    }
    await persistPlan({ focusTaskIds: next }, true);
  };

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed || quickSaving) return;
    setQuickSaving(true);
    try {
      await onCreateTaskQuick({
        title: trimmed,
        plannedDate: selectedDate,
        priority: quickPriority,
        estimatedMinutes: quickEstimate,
        category: categories[0] ?? 'Personal',
      });
      setQuickTitle('');
    } finally {
      setQuickSaving(false);
    }
  };

  const handleApplySuggestion = async (s: ScheduleSuggestion) => {
    await onUpdateTask(s.task, { plannedTime: s.suggestedTime }, 'Schedule updated');
  };

  const handleConfirmAllSuggestions = async () => {
    const toApply = schedulePlan.suggestions.filter((s) => s.changed && s.fitsInWindow);
    if (toApply.length === 0) {
      setPreviewOpen(false);
      return;
    }
    setApplyingSchedule(true);
    try {
      for (const s of toApply) {
        await onUpdateTask(s.task, { plannedTime: s.suggestedTime });
      }
      setPreviewOpen(false);
    } finally {
      setApplyingSchedule(false);
    }
  };

  const handleSaveActualMinutes = async (task: Task) => {
    const raw = actualDrafts[task.id];
    if (raw === undefined) return;
    const trimmed = raw.trim();
    if (trimmed === '') {
      await onUpdateTask(task, { actualMinutes: null }, 'Actual time cleared');
      return;
    }
    const parsed = Number.parseInt(trimmed, 10);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 1440) return;
    await onUpdateTask(task, { actualMinutes: parsed }, 'Actual time saved');
  };

  const handleSetEstimate = async (task: Task, minutes: number) => {
    await onUpdateTask(task, { estimatedMinutes: minutes }, `Estimate set to ${minutes}m`);
  };

  const handleSetStatus = async (task: Task, status: TaskStatus) => {
    const msg =
      status === 'completed'
        ? 'Task completed'
        : status === 'missed'
          ? 'Marked as missed'
          : status === 'skipped'
            ? 'Marked as skipped'
            : 'Task reopened';
    await onUpdateTask(task, { status }, msg);
  };

  const dateLabel =
    selectedDate === today
      ? 'Today'
      : selectedDate === tomorrow
        ? 'Tomorrow'
        : formatShortDate(selectedDate);

  const dayDateHeading = formatLongDate(selectedDate);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Daily Planner"
        subtitle="Plan today or tomorrow with clear top priorities, realistic time blocks, and honest end-of-day review."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-800 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setSelectedDate(today)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  selectedDate === today
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedDate(tomorrow);
                  setMode('morning');
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  selectedDate === tomorrow
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                Tomorrow
              </button>
            </div>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
              aria-label="Choose planning date"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            />
          </div>
        }
      />

      {/* Mode Switch + Date Context */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between lifeos-card px-5 py-3.5">
        <div className="min-w-0">
          <div className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
            {dateLabel}
          </div>
          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {dayDateHeading}
          </div>
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-800 dark:bg-slate-950 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setMode('morning')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
              mode === 'morning'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            <Sun className="h-3.5 w-3.5 text-amber-500" />
            <span>Morning Planning</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('evening')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
              mode === 'evening'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            <Moon className="h-3.5 w-3.5 text-indigo-500" />
            <span>Evening Review</span>
          </button>
        </div>
      </div>

      {/* Unfinished tasks from yesterday (explicit confirmation only, never auto-moved) */}
      {(yesterdayUnfinished.length > 0 || olderUnfinished.length > 0) && (
        <section className="rounded-2xl border border-amber-200/90 bg-amber-50/60 p-5 dark:border-amber-900/60 dark:bg-amber-950/20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              <h2 className="text-sm font-semibold text-amber-950 dark:text-amber-100">
                Unfinished from yesterday ({yesterdayUnfinished.length})
              </h2>
            </div>
            {olderUnfinished.length > 0 && (
              <button
                type="button"
                onClick={() => setShowOlderOverdue((v) => !v)}
                className="text-xs font-medium text-amber-800 hover:underline dark:text-amber-300"
              >
                {showOlderOverdue
                  ? 'Hide older pending'
                  : `Show ${olderUnfinished.length} older overdue`}
              </button>
            )}
          </div>
          <p className="mt-1 text-xs text-amber-800/85 dark:text-amber-200/75">
            Nothing is rescheduled automatically. Choose what to move forward or close.
          </p>

          <ul className="mt-3 divide-y divide-amber-200/70 dark:divide-amber-900/50">
            {[...yesterdayUnfinished, ...(showOlderOverdue ? olderUnfinished : [])].map((task) => (
              <li
                key={task.id}
                className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2 w-2 rounded-full shrink-0 ${
                        task.priority === 'high'
                          ? 'bg-rose-500'
                          : task.priority === 'medium'
                            ? 'bg-amber-500'
                            : 'bg-slate-400'
                      }`}
                    />
                    <span className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                      {task.title}
                    </span>
                    <span className="text-[11px] font-mono text-amber-700 dark:text-amber-300 shrink-0">
                      {formatShortDate(task.plannedDate)}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      void onUpdateTask(
                        task,
                        { plannedDate: today, rescheduleTo: today },
                        'Moved to today',
                      )
                    }
                    className="rounded-md bg-white px-2.5 py-1 text-xs font-medium text-slate-800 border border-amber-200 hover:border-indigo-400 hover:text-indigo-700 dark:bg-slate-900 dark:text-slate-100 dark:border-amber-800"
                  >
                    Move to Today
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void onUpdateTask(
                        task,
                        { plannedDate: tomorrow, rescheduleTo: tomorrow },
                        'Moved to tomorrow',
                      )
                    }
                    className="rounded-md bg-white px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200 hover:border-indigo-400 hover:text-indigo-700 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700"
                  >
                    Tomorrow
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSetStatus(task, 'missed')}
                    className="rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400"
                  >
                    Mark missed
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Today's Focus (Top 3 Priorities) */}
      <section className="rounded-2xl border border-indigo-200/80 bg-white p-6 dark:border-indigo-900/60 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Star className="h-4 w-4 text-indigo-600 dark:text-indigo-400 fill-indigo-600/15" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {selectedDate === today ? "Today's Focus" : `${dateLabel}'s Focus`}
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Select your top 3 important tasks. Completed priorities are evaluated at the end of the day.
            </p>
          </div>
          <div className="font-mono text-sm font-semibold tabular-nums text-indigo-700 dark:text-indigo-300">
            {focusEval.completedCount} / {focusEval.totalSelected || 3} done
          </div>
        </div>

        {focusHint && (
          <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200 flex items-center justify-between gap-2">
            <span>{focusHint}</span>
            <button
              type="button"
              onClick={() => setFocusHint(null)}
              aria-label="Dismiss notice"
              className="text-amber-700 hover:text-amber-900 dark:text-amber-300"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          {[0, 1, 2].map((slot) => {
            const task = focusEval.selectedTasks[slot] ?? null;
            if (!task) {
              return (
                <div
                  key={slot}
                  className="flex flex-col justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-4 dark:border-slate-800 dark:bg-slate-950/60 min-h-[88px]"
                >
                  <div className="font-mono text-[11px] font-medium text-slate-400 dark:text-slate-500">
                    Priority {slot + 1}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {dayTasks.length > 0
                      ? 'Click the star on any task below to pin it here.'
                      : 'Add a task first to set this priority.'}
                  </div>
                </div>
              );
            }
            const done = task.status === 'completed';
            return (
              <div
                key={task.id}
                className={`rounded-xl border p-4 transition-colors min-h-[88px] flex flex-col justify-between ${
                  done
                    ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/60 dark:bg-emerald-950/20'
                    : task.priority === 'high'
                      ? 'border-rose-200/90 bg-rose-50/35 dark:border-rose-900/50 dark:bg-rose-950/15'
                      : 'border-indigo-200/90 bg-indigo-50/35 dark:border-indigo-900/50 dark:bg-indigo-950/20'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void handleSetStatus(task, done ? 'pending' : 'completed')
                    }
                    aria-label={done ? `Reopen ${task.title}` : `Complete ${task.title}`}
                    className="flex items-start gap-2.5 text-left min-w-0 flex-1"
                  >
                    {done ? (
                      <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Circle className="h-4 w-4 mt-0.5 shrink-0 text-slate-400 hover:text-indigo-600 dark:text-slate-500" />
                    )}
                    <span
                      className={`text-sm font-medium leading-snug ${
                        done
                          ? 'line-through text-slate-500 dark:text-slate-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {task.title}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleFocus(task.id)}
                    title="Remove from Focus"
                    aria-label={`Remove ${task.title} from Focus`}
                    className="text-indigo-600 hover:text-slate-500 dark:text-indigo-400 shrink-0"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="font-mono tabular-nums">
                    #{slot + 1} · {getTaskDurationMinutes(task).minutes}m
                    {task.plannedTime
                      ? ` · ${formatTimeDisplay(task.plannedTime, timeFormat)}`
                      : ''}
                  </span>
                  <span
                    className={`capitalize font-medium ${
                      done
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : task.status === 'missed' || task.status === 'skipped'
                          ? 'text-rose-600 dark:text-rose-400'
                          : task.priority === 'high'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {done ? 'Completed' : task.status === 'pending' ? task.priority : task.status}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {mode === 'morning' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Tasks & Duration Planning */}
          <div className="lg:col-span-7 space-y-6">
            {/* Overlap Warning Banner */}
            {overlapInfo.overlaps.length > 0 && (
              <section className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 dark:border-rose-900/60 dark:bg-rose-950/25">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-rose-900 dark:text-rose-200">
                    <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                    <span>
                      {overlapInfo.overlaps.length} schedule{' '}
                      {overlapInfo.overlaps.length === 1 ? 'overlap' : 'overlaps'} detected
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewOpen(true)}
                    className="rounded-md bg-white px-2.5 py-1 text-xs font-medium text-rose-700 border border-rose-200 hover:bg-rose-50 dark:bg-slate-900 dark:text-rose-300 dark:border-rose-800"
                  >
                    Preview balanced schedule
                  </button>
                </div>
                <ul className="mt-2 space-y-1 text-xs text-rose-800 dark:text-rose-200/90">
                  {overlapInfo.overlaps.map((o, idx) => (
                    <li key={idx}>
                      <strong>{o.taskA.title}</strong> and <strong>{o.taskB.title}</strong>{' '}
                      overlap by <span className="font-mono">{o.overlapMinutes}m</span> (
                      <span className="font-mono">
                        {formatTimeDisplay(o.windowStart, timeFormat)}–
                        {formatTimeDisplay(o.windowEnd, timeFormat)}
                      </span>
                      ).
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Quick-add for selected date (great for planning tomorrow) */}
            <section className="lifeos-card p-6">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Plan tasks for {dateLabel.toLowerCase()}
                </h2>
                <button
                  type="button"
                  onClick={() => onOpenNewTaskModal(selectedDate)}
                  className="text-xs font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
                >
                  Full task form
                </button>
              </div>

              <form onSubmit={handleQuickAdd} className="mt-3 space-y-2.5">
                <div className="flex gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Plus className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={quickTitle}
                      onChange={(e) => setQuickTitle(e.target.value)}
                      placeholder={`Add a task for ${dateLabel.toLowerCase()}...`}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!quickTitle.trim() || quickSaving}
                    className="rounded-lg lifeos-btn-primary px-4 py-2 text-xs font-medium disabled:opacity-45 shrink-0"
                  >
                    {quickSaving ? 'Adding...' : 'Add'}
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-slate-500 dark:text-slate-400">Priority:</span>
                  {(['high', 'medium', 'low'] as Priority[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setQuickPriority(p)}
                      className={`rounded-md px-2.5 py-1 font-medium capitalize border transition-colors ${
                        quickPriority === p
                          ? p === 'high'
                            ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                            : p === 'medium'
                              ? 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                              : 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                          : 'border-transparent text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                  <span className="ml-auto flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                    <Clock className="h-3.5 w-3.5" />
                    <select
                      value={quickEstimate ?? 30}
                      onChange={(e) => setQuickEstimate(Number(e.target.value))}
                      aria-label="Estimated task duration"
                      className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-mono text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                    >
                      <option value={15}>15m</option>
                      <option value={30}>30m</option>
                      <option value={45}>45m</option>
                      <option value={60}>60m</option>
                      <option value={90}>90m</option>
                      <option value={120}>120m</option>
                    </select>
                  </span>
                </div>
              </form>

              {dayTasks.length === 0 ? (
                <EmptyState
                  compact
                  icon={Sparkles}
                  title={`Nothing planned for ${dateLabel.toLowerCase()} yet`}
                  description="Add your activities above with an estimated duration, then pin up to 3 Focus priorities."
                />
              ) : (
                <ul className="mt-5 divide-y divide-slate-100 dark:divide-slate-800/80">
                  {dayTasks.map((task) => {
                    const isFocus = focusSet.has(task.id);
                    const hasOverlap = overlapInfo.conflictingTaskIds.has(task.id);
                    const dur = getTaskDurationMinutes(task);
                    const done = task.status === 'completed';
                    return (
                      <li
                        key={task.id}
                        className={`py-3 px-2 -mx-2 rounded-lg transition-colors ${
                          task.priority === 'high' && !done
                            ? 'bg-rose-50/40 border-l-2 border-rose-500 pl-3 dark:bg-rose-950/15'
                            : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/35'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <button
                            type="button"
                            onClick={() =>
                              void handleSetStatus(task, done ? 'pending' : 'completed')
                            }
                            aria-label={`Toggle ${task.title}`}
                            className="mt-0.5 shrink-0 text-slate-300 hover:text-emerald-600 dark:text-slate-600"
                          >
                            {done ? (
                              <CheckCircle2 className="h-[18px] w-[18px] text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Circle className="h-[18px] w-[18px]" />
                            )}
                          </button>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <button
                                type="button"
                                onClick={() => onEditTask(task)}
                                className={`text-sm font-medium text-left hover:text-indigo-600 dark:hover:text-indigo-400 ${
                                  done
                                    ? 'line-through text-slate-400 dark:text-slate-500'
                                    : 'text-slate-900 dark:text-slate-100'
                                }`}
                              >
                                {task.title}
                              </button>
                              {hasOverlap && (
                                <span className="inline-flex items-center gap-1 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                                  <AlertTriangle className="h-2.5 w-2.5" />
                                  Overlap
                                </span>
                              )}
                            </div>

                            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                              <span
                                className={`capitalize font-medium ${
                                  task.priority === 'high'
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : task.priority === 'medium'
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : ''
                                }`}
                              >
                                {task.priority}
                              </span>
                              <span className="font-mono tabular-nums">
                                {task.plannedTime
                                  ? formatTimeDisplay(task.plannedTime, timeFormat)
                                  : 'Unscheduled'}
                              </span>
                              <span className="font-mono tabular-nums">
                                Est: {dur.minutes}m{dur.isDefault ? '*' : ''}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                {DURATION_PRESETS.map((m) => (
                                  <button
                                    key={m}
                                    type="button"
                                    onClick={() => void handleSetEstimate(task, m)}
                                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] transition-colors ${
                                      task.estimatedMinutes === m
                                        ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300'
                                        : 'bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700'
                                    }`}
                                  >
                                    {m}m
                                  </button>
                                ))}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => void handleToggleFocus(task.id)}
                            title={isFocus ? 'Remove from Focus' : "Add to Today's Focus"}
                            aria-label={isFocus ? 'Remove from Focus' : "Add to Today's Focus"}
                            className={`mt-0.5 p-1 rounded-md shrink-0 transition-colors ${
                              isFocus
                                ? 'text-indigo-600 bg-indigo-50 dark:bg-indigo-500/15 dark:text-indigo-400'
                                : 'text-slate-300 hover:text-indigo-500 dark:text-slate-600 dark:hover:text-indigo-400'
                            }`}
                          >
                            <Star className={`h-4 w-4 ${isFocus ? 'fill-current' : ''}`} />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              {dayTasks.some((t) => !t.estimatedMinutes) && (
                <p className="mt-3 text-[11px] text-slate-400 dark:text-slate-500">
                  * Defaulting to 30m estimate for scheduling until you choose a duration.
                </p>
              )}
            </section>
          </div>

          {/* Right: Smart Schedule Assistant & Morning Intention */}
          <div className="lg:col-span-5 space-y-6">
            <section className="lifeos-card p-6">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Schedule Assistant
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Set your available window to check workload and preview a balanced plan. Nothing changes until you confirm.
              </p>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <label className="block text-xs">
                  <span className="text-slate-500 dark:text-slate-400">Available start</span>
                  <input
                    type="time"
                    value={availableStart}
                    onChange={(e) => setAvailableStart(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>
                <label className="block text-xs">
                  <span className="text-slate-500 dark:text-slate-400">Available end</span>
                  <input
                    type="time"
                    value={availableEnd}
                    onChange={(e) => setAvailableEnd(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>
              </div>
              {windowError && (
                <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">{windowError}</p>
              )}

              {/* Capacity Bar */}
              <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Workload capacity
                  </span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      totalDayEstimated > schedulePlan.availableMinutes
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {formatMinutesLabel(totalDayEstimated)} /{' '}
                    {formatMinutesLabel(schedulePlan.availableMinutes)}
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-[width] duration-300 ${
                      totalDayEstimated > schedulePlan.availableMinutes
                        ? 'bg-rose-500'
                        : capacityPct >= 80
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.min(100, capacityPct)}%` }}
                  />
                </div>
                <div className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {totalDayEstimated > schedulePlan.availableMinutes
                    ? `${formatMinutesLabel(totalDayEstimated - schedulePlan.availableMinutes)} over capacity — consider rescheduling lower-priority tasks.`
                    : highPriorityPending.length > 0
                      ? `${highPriorityPending.length} high-priority ${highPriorityPending.length === 1 ? 'task' : 'tasks'} pending today.`
                      : 'Balanced workload with room for breaks.'}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void persistPlan()}
                  disabled={planSaving}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {planSaving ? 'Saving...' : 'Save window'}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewOpen((v) => !v)}
                  disabled={schedulePlan.suggestions.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg lifeos-btn-primary px-3.5 py-2 text-xs font-medium disabled:opacity-45"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{previewOpen ? 'Hide suggestion' : 'Suggest balanced schedule'}</span>
                </button>
              </div>

              {/* Preview Confirmation Drawer (never auto-applies) */}
              {previewOpen && (
                <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/20">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-indigo-900 dark:text-indigo-200">
                      Proposed schedule ({schedulePlan.suggestions.length} pending)
                    </h3>
                    <button
                      type="button"
                      onClick={() => setPreviewOpen(false)}
                      className="text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400"
                    >
                      Cancel
                    </button>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                    Ordered by Focus priorities, then High to Low with 10m breathing buffers. Confirm individual rows or apply all fitting changes.
                  </p>

                  <ul className="mt-3 space-y-2 max-h-80 overflow-y-auto pr-1">
                    {schedulePlan.suggestions.map((s) => (
                      <li
                        key={s.task.id}
                        className="rounded-lg border border-slate-200/80 bg-white p-2.5 text-xs dark:border-slate-800 dark:bg-slate-900"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                              {s.isFocus ? '★ ' : ''}
                              {s.task.title}
                            </div>
                            <div className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {s.currentTime
                                ? formatTimeDisplay(s.currentTime, timeFormat)
                                : 'None'}{' '}
                              →{' '}
                              <span
                                className={
                                  s.fitsInWindow
                                    ? 'text-indigo-700 font-semibold dark:text-indigo-300'
                                    : 'text-rose-600 font-semibold dark:text-rose-400'
                                }
                              >
                                {formatTimeDisplay(s.suggestedTime, timeFormat)}–
                                {formatTimeDisplay(s.endTime, timeFormat)}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              {s.reason}
                            </div>
                          </div>
                          {s.changed && s.fitsInWindow ? (
                            <button
                              type="button"
                              onClick={() => void handleApplySuggestion(s)}
                              className="shrink-0 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300"
                            >
                              Apply
                            </button>
                          ) : !s.fitsInWindow ? (
                            <button
                              type="button"
                              onClick={() =>
                                void onUpdateTask(
                                  s.task,
                                  {
                                    plannedDate: addDays(selectedDate, 1),
                                    rescheduleTo: addDays(selectedDate, 1),
                                  },
                                  'Moved to next day',
                                )
                              }
                              className="shrink-0 rounded-md border border-rose-200 px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
                            >
                              Next day
                            </button>
                          ) : (
                            <span className="shrink-0 text-[10px] font-medium text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-0.5">
                              <Check className="h-3 w-3" /> OK
                            </span>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>

                  {schedulePlan.changesCount > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleConfirmAllSuggestions()}
                      disabled={applyingSchedule}
                      className="mt-3 w-full rounded-lg lifeos-btn-primary py-2 text-xs font-medium disabled:opacity-50"
                    >
                      {applyingSchedule
                        ? 'Applying confirmed schedule...'
                        : `Confirm & apply ${schedulePlan.changesCount} time ${
                            schedulePlan.changesCount === 1 ? 'change' : 'changes'
                          }`}
                    </button>
                  )}
                </div>
              )}
            </section>

            {/* Morning Intention */}
            <section className="lifeos-card p-6">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Morning intention
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Write one sentence about what will make {dateLabel.toLowerCase()} a win.
              </p>
              <textarea
                rows={3}
                value={morningIntention}
                onChange={(e) => setMorningIntention(e.target.value)}
                placeholder="e.g., Protect 9–11 AM for deep study before checking messages."
                className="mt-3 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() => void persistPlan()}
                disabled={planSaving}
                className="mt-2.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white disabled:opacity-50"
              >
                {planSaving ? 'Saving...' : 'Save intention'}
              </button>
            </section>
          </div>
        </div>
      ) : (
        /* Evening Review Mode */
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Focus Evaluation & Estimate vs Actual */}
          <div className="lg:col-span-7 space-y-6">
            <section
              className={`rounded-2xl border p-6 ${
                focusEval.tone === 'positive'
                  ? 'border-emerald-200 bg-emerald-50/45 dark:border-emerald-900/60 dark:bg-emerald-950/20'
                  : focusEval.tone === 'attention'
                    ? 'border-amber-200 bg-amber-50/45 dark:border-amber-900/60 dark:bg-amber-950/20'
                    : 'border-slate-200/90 bg-white dark:border-slate-800/90 dark:bg-slate-900'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Focus evaluation ({dateLabel})
                </h2>
                <span className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {focusEval.completionPct}%
                </span>
              </div>
              <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300">
                {focusEval.verdict}
              </p>
              {focusEval.selectedTasks.length > 0 && (
                <ul className="mt-4 divide-y divide-slate-200/60 dark:divide-slate-800/60">
                  {focusEval.selectedTasks.map((t, idx) => (
                    <li key={t.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-xs text-slate-400">#{idx + 1}</span>
                        <span
                          className={`truncate ${
                            t.status === 'completed'
                              ? 'text-emerald-800 dark:text-emerald-300 font-medium'
                              : 'text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {t.title}
                        </span>
                      </span>
                      <span
                        className={`text-xs font-semibold capitalize shrink-0 ${
                          t.status === 'completed'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : t.status === 'pending'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {t.status}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Estimated vs Actual Completion Time */}
            <section className="lifeos-card p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Estimated vs. actual time
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Log actual minutes to sharpen your future daily plans.
                  </p>
                </div>
                {timeComparison.avgAccuracyPct !== null && (
                  <div className="font-mono text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                    {timeComparison.avgAccuracyPct}% estimate accuracy
                  </div>
                )}
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl bg-slate-50 p-3.5 text-center dark:bg-slate-950/70">
                <div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Estimated</div>
                  <div className="mt-0.5 font-mono text-base font-semibold text-slate-900 dark:text-slate-100">
                    {formatMinutesLabel(timeComparison.totalEstimated)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Actual</div>
                  <div className="mt-0.5 font-mono text-base font-semibold text-slate-900 dark:text-slate-100">
                    {formatMinutesLabel(timeComparison.totalActual)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Difference</div>
                  <div
                    className={`mt-0.5 font-mono text-base font-semibold ${
                      timeComparison.totalDelta > 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : timeComparison.totalDelta < 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {timeComparison.rows.length === 0
                      ? '—'
                      : timeComparison.totalDelta === 0
                        ? 'On target'
                        : `${timeComparison.totalDelta > 0 ? '+' : '-'}${formatMinutesLabel(
                            timeComparison.totalDelta,
                          )}`}
                  </div>
                </div>
              </div>

              {dayTasks.length === 0 ? (
                <EmptyState
                  compact
                  icon={Clock}
                  title="No tasks to compare"
                  description="Once you add tasks for this day, you can compare estimated and actual minutes here."
                />
              ) : (
                <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800/80">
                  {dayTasks.map((task) => {
                    const est = task.estimatedMinutes;
                    const act = task.actualMinutes;
                    const delta = est && act ? act - est : null;
                    const draft =
                      actualDrafts[task.id] !== undefined
                        ? actualDrafts[task.id]
                        : act
                          ? String(act)
                          : '';
                    return (
                      <li
                        key={task.id}
                        className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {task.title}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                            Est: {est ? `${est}m` : 'not set'}
                            {delta !== null && (
                              <span
                                className={`ml-2 font-semibold ${
                                  delta > 0
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : delta < 0
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-slate-500'
                                }`}
                              >
                                ({delta === 0 ? 'exact' : delta > 0 ? `+${delta}m over` : `${delta}m under`})
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <input
                            type="number"
                            min={1}
                            max={1440}
                            value={draft}
                            onChange={(e) =>
                              setActualDrafts((prev) => ({
                                ...prev,
                                [task.id]: e.target.value,
                              }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                void handleSaveActualMinutes(task);
                              }
                            }}
                            placeholder="Actual m"
                            aria-label={`Actual minutes for ${task.title}`}
                            className="w-20 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveActualMinutes(task)}
                            className="rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            Save
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          {/* Evening Summary & Plan Tomorrow */}
          <div className="lg:col-span-5 space-y-6">
            <section className="lifeos-card p-6">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Evening wrap-up
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Capture what worked, what slipped, and one lesson to carry into tomorrow.
              </p>
              <textarea
                rows={4}
                value={eveningSummary}
                onChange={(e) => setEveningSummary(e.target.value)}
                placeholder="e.g., Finished priority #1 early; underestimated the afternoon meeting by 25m."
                className="mt-3 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void persistPlan()}
                  disabled={planSaving}
                  className="rounded-lg lifeos-btn-primary px-3.5 py-2 text-xs font-medium disabled:opacity-50"
                >
                  {planSaving ? 'Saving...' : 'Save evening review'}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('journal')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
                >
                  <span>Full journal</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </section>

            <section className="lifeos-card p-6">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Ready for tomorrow?
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Switch to tomorrow&apos;s plan to pick your next 3 Focus priorities before you sign off.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedDate(tomorrow);
                  setMode('morning');
                }}
                className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-4 py-2.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300"
              >
                <span>Plan tomorrow ({formatShortDate(tomorrow)})</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
