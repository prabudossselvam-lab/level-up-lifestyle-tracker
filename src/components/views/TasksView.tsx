import React from 'react';
import {
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  Edit2,
  Plus,
  Search,
  SkipForward,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { Goal, Priority, Task, TaskStatus } from '../../shared/types.ts';
import {
  addDays,
  formatLongDate,
  formatShortDate,
  formatTimeDisplay,
} from '../../shared/date.ts';
import { ConfirmModal } from '../ConfirmModal.tsx';
import { EmptyState, PageHeader } from '../ui/Surface.tsx';

interface TasksViewProps {
  today: string;
  timeFormat: '12h' | '24h';
  categories: string[];
  goals: Goal[];
  tasks: Task[];
  onCreateTask: (date: string) => void;
  onQuickCreateInline: (title: string, date: string) => Promise<void>;
  onEditTask: (task: Task) => void;
  onUpdateStatus: (task: Task, status: TaskStatus) => Promise<void>;
  onReschedule: (task: Task, newDate: string) => Promise<void>;
  onDeleteTask: (id: number) => Promise<void>;
}

export function TasksView({
  today,
  timeFormat,
  categories,
  goals,
  tasks,
  onCreateTask,
  onQuickCreateInline,
  onEditTask,
  onUpdateStatus,
  onReschedule,
  onDeleteTask,
}: TasksViewProps) {
  const [selectedDate, setSelectedDate] = React.useState(today);
  const [viewMode, setViewMode] = React.useState<'day' | 'all'>('day');
  const [statusFilter, setStatusFilter] = React.useState<'all' | TaskStatus>('all');
  const [priorityFilter, setPriorityFilter] = React.useState<'all' | Priority>('all');
  const [categoryFilter, setCategoryFilter] = React.useState<string>('all');
  const [search, setSearch] = React.useState('');
  const [quickTitle, setQuickTitle] = React.useState('');
  const [quickSaving, setQuickSaving] = React.useState(false);
  const [expandedId, setExpandedId] = React.useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<Task | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = React.useState<Task | null>(null);
  const [rescheduleDate, setRescheduleDate] = React.useState(addDays(today, 1));
  const [busy, setBusy] = React.useState(false);

  const hasFilters =
    statusFilter !== 'all' ||
    priorityFilter !== 'all' ||
    categoryFilter !== 'all' ||
    search.trim() !== '';

  const clearFilters = () => {
    setStatusFilter('all');
    setPriorityFilter('all');
    setCategoryFilter('all');
    setSearch('');
  };

  const filteredTasks = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks
      .filter((t) => (viewMode === 'day' ? t.plannedDate === selectedDate : true))
      .filter((t) => (statusFilter === 'all' ? true : t.status === statusFilter))
      .filter((t) => (priorityFilter === 'all' ? true : t.priority === priorityFilter))
      .filter((t) => (categoryFilter === 'all' ? true : t.category === categoryFilter))
      .filter(
        (t) =>
          !q ||
          t.title.toLowerCase().includes(q) ||
          t.whyImportant.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q),
      )
      .sort((a, b) => {
        if (viewMode === 'all' && a.plannedDate !== b.plannedDate) {
          return b.plannedDate.localeCompare(a.plannedDate);
        }
        const rank = { pending: 0, missed: 1, skipped: 2, completed: 3 };
        if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
        return (a.plannedTime ?? '99:99').localeCompare(b.plannedTime ?? '99:99');
      });
  }, [tasks, viewMode, selectedDate, statusFilter, priorityFilter, categoryFilter, search]);

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed || quickSaving) return;
    setQuickSaving(true);
    try {
      await onQuickCreateInline(trimmed, selectedDate);
      setQuickTitle('');
    } finally {
      setQuickSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await onDeleteTask(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget || !rescheduleDate) return;
    setBusy(true);
    try {
      await onReschedule(rescheduleTarget, rescheduleDate);
      setRescheduleTarget(null);
    } finally {
      setBusy(false);
    }
  };

  const goalById = React.useMemo(() => {
    const map = new Map<number, Goal>();
    for (const g of goals) map.set(g.id, g);
    return map;
  }, [goals]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="My tasks"
        subtitle={
          viewMode === 'day'
            ? formatLongDate(selectedDate)
            : `${filteredTasks.length} tasks across all planned dates`
        }
        actions={
          <>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setViewMode('day')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  viewMode === 'day'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Single day
              </button>
              <button
                type="button"
                onClick={() => setViewMode('all')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  viewMode === 'all'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                All dates
              </button>
            </div>
            <button
              type="button"
              onClick={() => onCreateTask(selectedDate)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg lifeos-btn-primary px-3.5 py-2 text-xs font-medium transition-all active:scale-[0.98]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Detailed task</span>
            </button>
          </>
        }
      />

      {/* Quick inline add bar */}
      <form
        onSubmit={handleQuickAdd}
        className="flex items-center gap-2 lifeos-card p-2 pl-4"
      >
        <Plus className="h-4 w-4 text-slate-400 shrink-0" />
        <input
          type="text"
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          placeholder={`Quick add a task for ${selectedDate === today ? 'today' : formatShortDate(selectedDate)}...`}
          className="flex-1 bg-transparent py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
        />
        <button
          type="submit"
          disabled={!quickTitle.trim() || quickSaving}
          className="whitespace-nowrap rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition-all hover:bg-slate-800 disabled:opacity-40 dark:bg-indigo-600 dark:hover:bg-indigo-500"
        >
          {quickSaving ? 'Adding...' : 'Add task'}
        </button>
      </form>

      {/* Filters & date navigation */}
      <div className="flex flex-col gap-3 lifeos-card p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          {viewMode === 'day' && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSelectedDate((d) => addDays(d, -1))}
                aria-label="Previous day"
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() => setSelectedDate((d) => addDays(d, 1))}
                aria-label="Next day"
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              {selectedDate !== today && (
                <button
                  type="button"
                  onClick={() => setSelectedDate(today)}
                  className="ml-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/30"
                >
                  Today
                </button>
              )}
            </div>
          )}

          <div className="relative flex-1 min-w-[180px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks or reasons..."
              className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | TaskStatus)}
            aria-label="Filter by status"
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
          >
            <option value="all">All statuses</option>
            <option value="pending">Pending</option>
            <option value="completed">Completed</option>
            <option value="skipped">Skipped</option>
            <option value="missed">Missed</option>
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'all' | Priority)}
            aria-label="Filter by priority"
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
          >
            <option value="all">All priorities</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
          >
            <option value="all">All categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400 px-1 whitespace-nowrap"
            >
              Reset filters
            </button>
          )}
        </div>
      </div>

      {/* Task list */}
      <div className="lifeos-card">
        {filteredTasks.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title={hasFilters ? 'No matching tasks' : 'Nothing planned yet'}
            description={
              hasFilters
                ? 'Try clearing your search or status filters to see other tasks.'
                : 'Use the quick-add bar above or create a detailed task with your "Why does this matter?" note.'
            }
            actionLabel={hasFilters ? 'Reset filters' : 'Create detailed task'}
            onAction={hasFilters ? clearFilters : () => onCreateTask(selectedDate)}
          />
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {filteredTasks.map((task) => {
              const isExpanded = expandedId === task.id;
              const linkedGoal = task.goalId ? goalById.get(task.goalId) : null;
              return (
                <li
                  key={task.id}
                  className="px-5 py-4 transition-colors hover:bg-slate-50/60 dark:hover:bg-slate-800/25"
                >
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        void onUpdateStatus(
                          task,
                          task.status === 'completed' ? 'pending' : 'completed',
                        )
                      }
                      aria-label={
                        task.status === 'completed'
                          ? `Reopen ${task.title}`
                          : `Complete ${task.title}`
                      }
                      className="mt-0.5 shrink-0 transition-transform active:scale-90"
                    >
                      {task.status === 'completed' ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                      ) : task.status === 'missed' ? (
                        <XCircle className="h-5 w-5 text-rose-500 dark:text-rose-400" />
                      ) : task.status === 'skipped' ? (
                        <SkipForward className="h-5 w-5 text-slate-400" />
                      ) : (
                        <Circle className="h-5 w-5 text-slate-300 hover:text-indigo-600 dark:text-slate-600 dark:hover:text-indigo-400" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : task.id)}
                        className="w-full text-left"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-sm font-medium ${
                              task.status === 'completed'
                                ? 'line-through text-slate-400 dark:text-slate-500'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {task.title}
                          </span>
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                          <span
                            className={`capitalize font-medium ${
                              task.priority === 'high'
                                ? 'text-rose-600 dark:text-rose-400'
                                : task.priority === 'medium'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {task.priority}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{task.category}</span>
                          {viewMode === 'all' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {formatShortDate(task.plannedDate)}
                              </span>
                            </>
                          )}
                          {task.plannedTime && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {formatTimeDisplay(task.plannedTime, timeFormat)}
                                {task.deadlineTime
                                  ? ` – ${formatTimeDisplay(task.deadlineTime, timeFormat)}`
                                  : ''}
                              </span>
                            </>
                          )}
                          {task.estimatedMinutes && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {task.estimatedMinutes}m est
                              </span>
                            </>
                          )}
                          {task.status !== 'pending' && task.status !== 'completed' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span
                                className={`capitalize font-medium ${
                                  task.status === 'missed'
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {task.status}
                              </span>
                            </>
                          )}
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="animate-page-enter mt-3 space-y-2.5 border-t border-slate-100 pt-3 text-sm dark:border-slate-800">
                          {task.whyImportant && (
                            <div>
                              <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-400">
                                Why does this matter?
                              </span>
                              <p className="mt-0.5 text-slate-700 dark:text-slate-300">
                                {task.whyImportant}
                              </p>
                            </div>
                          )}
                          {task.expectedOutcome && (
                            <div>
                              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                Expected outcome
                              </span>
                              <p className="mt-0.5 text-slate-700 dark:text-slate-300">
                                {task.expectedOutcome}
                              </p>
                            </div>
                          )}
                          {task.description && (
                            <div>
                              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                Notes
                              </span>
                              <p className="mt-0.5 text-slate-600 dark:text-slate-400">
                                {task.description}
                              </p>
                            </div>
                          )}
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                            {linkedGoal && <span>Goal: {linkedGoal.title}</span>}
                            {task.actualMinutes && (
                              <span className="font-mono tabular-nums">
                                Actual: {task.actualMinutes}m
                              </span>
                            )}
                            {task.recurrence !== 'none' && (
                              <span className="capitalize">Repeats {task.recurrence}</span>
                            )}
                            {task.rescheduleCount > 0 && (
                              <span className="tabular-nums">
                                Rescheduled {task.rescheduleCount}x (originally{' '}
                                {formatShortDate(task.originalDate ?? task.plannedDate)})
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {task.status !== 'skipped' && (
                              <button
                                type="button"
                                onClick={() => void onUpdateStatus(task, 'skipped')}
                                className="rounded-md border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                              >
                                Mark skipped
                              </button>
                            )}
                            {task.status !== 'missed' && (
                              <button
                                type="button"
                                onClick={() => void onUpdateStatus(task, 'missed')}
                                className="rounded-md border border-slate-200 px-2.5 py-1 text-xs text-rose-600 hover:bg-rose-50 dark:border-slate-700 dark:text-rose-400 dark:hover:bg-rose-950/30"
                              >
                                Mark missed
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setRescheduleTarget(task);
                                setRescheduleDate(addDays(task.plannedDate, 1));
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              <CalendarPlus className="h-3 w-3" />
                              <span>Reschedule</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditTask(task)}
                        aria-label={`Edit ${task.title}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(task)}
                        aria-label={`Delete ${task.title}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete task"
        description={`Are you sure you want to delete "${deleteTarget?.title ?? ''}"? It will be removed from all active statistics.`}
        confirmLabel="Delete"
        destructive
        loading={busy}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      {rescheduleTarget && (
        <div
          className="animate-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) setRescheduleTarget(null);
          }}
        >
          <form
            onSubmit={handleConfirmReschedule}
            className="animate-modal-surface w-full max-w-sm rounded-xl lifeos-card-cyan p-6 shadow-2xl"
          >
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Reschedule task
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Moving &ldquo;{rescheduleTarget.title}&rdquo; preserves its original date history.
            </p>
            <input
              type="date"
              value={rescheduleDate}
              onChange={(e) => setRescheduleDate(e.target.value)}
              required
              className="mt-4 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg lifeos-btn-primary px-4 py-2 text-xs font-medium disabled:opacity-50"
              >
                Move task
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
