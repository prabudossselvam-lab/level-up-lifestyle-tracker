import React from 'react';
import { History, X } from 'lucide-react';
import type { Goal, Priority, Recurrence, Task, TaskStatus } from '../shared/types.ts';
import { formatShortDate } from '../shared/date.ts';

interface TaskModalProps {
  open: boolean;
  initialDate: string;
  task: Task | null;
  categories: string[];
  goals: Goal[];
  saving?: boolean;
  onClose: () => void;
  onSave: (
    data: Partial<Task> & { title: string; plannedDate: string; rescheduleTo?: string },
    existingId?: number,
  ) => Promise<void>;
}

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function TaskModal({
  open,
  initialDate,
  task,
  categories,
  goals,
  saving = false,
  onClose,
  onSave,
}: TaskModalProps) {
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [whyImportant, setWhyImportant] = React.useState('');
  const [expectedOutcome, setExpectedOutcome] = React.useState('');
  const [priority, setPriority] = React.useState<Priority>('medium');
  const [category, setCategory] = React.useState(categories[0] ?? 'Personal');
  const [plannedDate, setPlannedDate] = React.useState(initialDate);
  const [plannedTime, setPlannedTime] = React.useState('');
  const [deadlineTime, setDeadlineTime] = React.useState('');
  const [estimatedMinutes, setEstimatedMinutes] = React.useState('');
  const [actualMinutes, setActualMinutes] = React.useState('');
  const [status, setStatus] = React.useState<TaskStatus>('pending');
  const [recurrence, setRecurrence] = React.useState<Recurrence>('none');
  const [recurrenceDays, setRecurrenceDays] = React.useState<number[]>([]);
  const [goalId, setGoalId] = React.useState<string>('');
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setError(null);
    if (task) {
      setTitle(task.title);
      setDescription(task.description);
      setWhyImportant(task.whyImportant);
      setExpectedOutcome(task.expectedOutcome);
      setPriority(task.priority);
      setCategory(task.category);
      setPlannedDate(task.plannedDate);
      setPlannedTime(task.plannedTime ?? '');
      setDeadlineTime(task.deadlineTime ?? '');
      setEstimatedMinutes(task.estimatedMinutes ? String(task.estimatedMinutes) : '');
      setActualMinutes(task.actualMinutes ? String(task.actualMinutes) : '');
      setStatus(task.status);
      setRecurrence(task.recurrence);
      setRecurrenceDays(Array.isArray(task.recurrenceDays) ? task.recurrenceDays : []);
      setGoalId(task.goalId ? String(task.goalId) : '');
    } else {
      setTitle('');
      setDescription('');
      setWhyImportant('');
      setExpectedOutcome('');
      setPriority('medium');
      setCategory(categories[0] ?? 'Personal');
      setPlannedDate(initialDate);
      setPlannedTime('');
      setDeadlineTime('');
      setEstimatedMinutes('');
      setActualMinutes('');
      setStatus('pending');
      setRecurrence('none');
      setRecurrenceDays([]);
      setGoalId('');
    }
  }, [open, task, initialDate, categories]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, saving, onClose]);

  if (!open) return null;

  const toggleDay = (d: number) => {
    setRecurrenceDays((prev) =>
      prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort(),
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Please enter a task title.');
      return;
    }
    if (!plannedDate) {
      setError('Please select a planned date.');
      return;
    }
    if (recurrence === 'custom' && recurrenceDays.length === 0) {
      setError('Please select at least one repeat day for custom recurrence.');
      return;
    }
    const estParsed = estimatedMinutes ? Number.parseInt(estimatedMinutes, 10) : null;
    const actParsed = actualMinutes ? Number.parseInt(actualMinutes, 10) : null;
    setError(null);
    try {
      await onSave(
        {
          title: title.trim(),
          description: description.trim(),
          whyImportant: whyImportant.trim(),
          expectedOutcome: expectedOutcome.trim(),
          priority,
          category,
          plannedDate,
          ...(task && plannedDate !== task.plannedDate ? { rescheduleTo: plannedDate } : {}),
          plannedTime: plannedTime || null,
          deadlineTime: deadlineTime || null,
          estimatedMinutes:
            estParsed !== null && Number.isFinite(estParsed) && estParsed > 0 ? estParsed : null,
          actualMinutes:
            actParsed !== null && Number.isFinite(actParsed) && actParsed > 0 ? actParsed : null,
          status,
          recurrence,
          recurrenceDays: recurrence === 'custom' ? recurrenceDays : [],
          goalId: goalId ? Number.parseInt(goalId, 10) : null,
        },
        task?.id,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save task.');
    }
  };

  return (
    <div
      className="animate-modal-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="animate-modal-surface w-full max-w-2xl max-h-[92vh] sm:max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-xl lifeos-card-cyan shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200/80 bg-white/90 backdrop-blur-md px-6 py-4 dark:border-cyan-400/15 dark:bg-[#0e121f]/90">
          <h2 id="task-modal-title" className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {task ? 'Edit task' : 'New task'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Task title *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Study mathematics for 1 hour"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              autoFocus
            />
          </div>

          <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/25">
            <label className="block text-xs font-semibold text-indigo-800 dark:text-indigo-300">
              Why does this matter?
            </label>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Remind yourself why you started this task before checking it off.
            </p>
            <textarea
              value={whyImportant}
              onChange={(e) => setWhyImportant(e.target.value)}
              rows={2}
              placeholder="e.g., To improve my technical knowledge and prepare for examinations."
              className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Description
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                placeholder="Notes, chapters, or steps"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Expected outcome
              </label>
              <textarea
                value={expectedOutcome}
                onChange={(e) => setExpectedOutcome(e.target.value)}
                rows={2}
                placeholder="What does done look like?"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="pending">Pending</option>
                <option value="completed">Completed</option>
                <option value="skipped">Skipped</option>
                <option value="missed">Missed</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Linked goal
              </label>
              <select
                value={goalId}
                onChange={(e) => setGoalId(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="">None</option>
                {goals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Planned date *
              </label>
              <input
                type="date"
                value={plannedDate}
                onChange={(e) => setPlannedDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Start time
              </label>
              <input
                type="time"
                value={plannedTime}
                onChange={(e) => setPlannedTime(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Deadline time
              </label>
              <input
                type="time"
                value={deadlineTime}
                onChange={(e) => setDeadlineTime(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Estimated min
              </label>
              <input
                type="number"
                min={1}
                max={1440}
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(e.target.value)}
                placeholder="60"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Actual min
              </label>
              <input
                type="number"
                min={1}
                max={1440}
                value={actualMinutes}
                onChange={(e) => setActualMinutes(e.target.value)}
                placeholder="55"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Recurrence
              </label>
              <select
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as Recurrence)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="none">One-time</option>
                <option value="daily">Daily</option>
                <option value="weekdays">Weekdays</option>
                <option value="weekly">Weekly</option>
                <option value="custom">Custom days</option>
              </select>
            </div>
          </div>

          {recurrence === 'custom' && (
            <div>
              <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                Select repeat days
              </div>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAY_LABELS.map((lbl, idx) => {
                  const active = recurrenceDays.includes(idx);
                  return (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => toggleDay(idx)}
                      className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-indigo-600 bg-indigo-600 text-white'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                      }`}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {task && Array.isArray(task.rescheduleHistory) && task.rescheduleHistory.length > 0 && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                <History className="h-3.5 w-3.5" />
                <span>
                  Rescheduled {task.rescheduleCount}{' '}
                  {task.rescheduleCount === 1 ? 'time' : 'times'} (originally{' '}
                  {formatShortDate(task.originalDate ?? task.plannedDate)})
                </span>
              </div>
              <div className="mt-2 space-y-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {task.rescheduleHistory.map((h, i) => (
                  <div key={i}>
                    {h.from} -&gt; {h.to}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="whitespace-nowrap rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="whitespace-nowrap rounded-lg lifeos-btn-primary px-5 py-2 text-sm font-medium disabled:opacity-50"
            >
              {saving ? 'Saving...' : task ? 'Save changes' : 'Create task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
