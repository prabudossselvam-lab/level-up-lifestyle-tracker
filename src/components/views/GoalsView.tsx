import React from 'react';
import { Edit2, Plus, Target, Trash2, X } from 'lucide-react';
import type {
  Goal,
  GoalHorizon,
  GoalStatus,
  Habit,
  Priority,
  Task,
} from '../../shared/types.ts';
import { formatShortDate } from '../../shared/date.ts';
import { ConfirmModal } from '../ConfirmModal.tsx';
import { EmptyState, PageHeader } from '../ui/Surface.tsx';

interface GoalsViewProps {
  today: string;
  categories: string[];
  goals: Goal[];
  tasks: Task[];
  habits: Habit[];
  onCreateGoal: (data: Partial<Goal> & { title: string }) => Promise<void>;
  onUpdateGoal: (id: number, data: Partial<Goal>) => Promise<void>;
  onDeleteGoal: (id: number) => Promise<void>;
}

const HORIZONS: Array<{ id: 'all' | GoalHorizon; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'yearly', label: 'Yearly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'daily', label: 'Daily' },
];

export function GoalsView({
  today,
  categories,
  goals,
  tasks,
  habits,
  onCreateGoal,
  onUpdateGoal,
  onDeleteGoal,
}: GoalsViewProps) {
  const [horizonFilter, setHorizonFilter] = React.useState<'all' | GoalHorizon>('all');
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Goal | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<Goal | null>(null);
  const [busy, setBusy] = React.useState(false);

  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [whyImportant, setWhyImportant] = React.useState('');
  const [horizon, setHorizon] = React.useState<GoalHorizon>('yearly');
  const [targetDate, setTargetDate] = React.useState('2027-12-31');
  const [priority, setPriority] = React.useState<Priority>('high');
  const [progressPct, setProgressPct] = React.useState(0);
  const [status, setStatus] = React.useState<GoalStatus>('active');
  const [category, setCategory] = React.useState(categories[0] ?? 'Personal');

  const filtered = goals.filter((g) =>
    horizonFilter === 'all' ? true : g.horizon === horizonFilter,
  );

  const openNew = () => {
    setEditing(null);
    setTitle('');
    setDescription('');
    setWhyImportant('');
    setHorizon(horizonFilter === 'all' ? 'yearly' : horizonFilter);
    setTargetDate(horizonFilter === 'daily' ? today : '2027-12-31');
    setPriority('high');
    setProgressPct(0);
    setStatus('active');
    setCategory(categories[0] ?? 'Personal');
    setModalOpen(true);
  };

  const openEdit = (g: Goal) => {
    setEditing(g);
    setTitle(g.title);
    setDescription(g.description);
    setWhyImportant(g.whyImportant);
    setHorizon(g.horizon);
    setTargetDate(g.targetDate ?? '');
    setPriority(g.priority);
    setProgressPct(g.progressPct);
    setStatus(g.status);
    setCategory(g.category);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    try {
      const payload: Partial<Goal> & { title: string } = {
        title: title.trim(),
        description: description.trim(),
        whyImportant: whyImportant.trim(),
        horizon,
        targetDate: targetDate || null,
        priority,
        progressPct,
        status: progressPct === 100 ? 'completed' : status,
        category,
      };
      if (editing) await onUpdateGoal(editing.id, payload);
      else await onCreateGoal(payload);
      setModalOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Personal goals"
        subtitle="Align yearly vision with monthly, weekly, and daily execution."
        actions={
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg lifeos-btn-primary px-3.5 py-2 text-xs font-medium transition-all active:scale-[0.98]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New goal</span>
          </button>
        }
      />

      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 w-fit dark:bg-slate-900">
        {HORIZONS.map((h) => (
          <button
            key={h.id}
            type="button"
            onClick={() => setHorizonFilter(h.id)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              horizonFilter === h.id
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {h.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="lifeos-card">
          <EmptyState
            icon={Target}
            title="No goals for this horizon"
            description="Define what matters most in 2027, explain why, and connect daily tasks and habits to it."
            actionLabel="Create a goal"
            onAction={openNew}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((goal) => {
            const linkedTasks = tasks.filter((t) => t.goalId === goal.id);
            const completedLinkedTasks = linkedTasks.filter((t) => t.status === 'completed').length;
            const linkedHabits = habits.filter((h) => h.goalId === goal.id);
            return (
              <article
                key={goal.id}
                className="flex flex-col lifeos-card p-6 transition-colors hover:border-slate-300 dark:hover:border-slate-700"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="capitalize font-medium text-indigo-600 dark:text-indigo-400">
                        {goal.horizon}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{goal.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{goal.priority}</span>
                      {goal.targetDate && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            Due {formatShortDate(goal.targetDate)}
                          </span>
                        </>
                      )}
                    </div>
                    <h2 className="mt-1.5 text-base font-semibold text-slate-900 dark:text-slate-100">
                      {goal.title}
                    </h2>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(goal)}
                      aria-label={`Edit ${goal.title}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(goal)}
                      aria-label={`Delete ${goal.title}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {goal.whyImportant && (
                  <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-400">
                    Why: {goal.whyImportant}
                  </p>
                )}

                <div className="mt-auto pt-5">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                      {completedLinkedTasks}/{linkedTasks.length} linked tasks · {linkedHabits.length} habits
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {goal.progressPct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full ${
                        goal.status === 'completed' || goal.progressPct >= 100
                          ? 'bg-emerald-600 dark:bg-emerald-500'
                          : 'bg-indigo-600 dark:bg-indigo-500'
                      }`}
                      style={{ width: `${goal.progressPct}%` }}
                    />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div
          className="animate-modal-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) setModalOpen(false);
          }}
        >
          <div className="animate-modal-surface w-full max-w-lg max-h-[92vh] sm:max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-xl lifeos-card-cyan shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                {editing ? 'Edit goal' : 'New goal'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Goal title *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  placeholder="e.g., Become better at programming"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Why is this goal important?
                </label>
                <textarea
                  value={whyImportant}
                  onChange={(e) => setWhyImportant(e.target.value)}
                  rows={2}
                  placeholder="e.g., Improve technical knowledge and build useful projects."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Description / milestones
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Horizon
                  </label>
                  <select
                    value={horizon}
                    onChange={(e) => setHorizon(e.target.value as GoalHorizon)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="yearly">Yearly</option>
                    <option value="monthly">Monthly</option>
                    <option value="weekly">Weekly</option>
                    <option value="daily">Daily</option>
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
              </div>
              <div className="grid grid-cols-3 gap-3">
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
                    Target date
                  </label>
                  <input
                    type="date"
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as GoalStatus)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="active">Active</option>
                    <option value="completed">Completed</option>
                    <option value="paused">Paused</option>
                  </select>
                </div>
              </div>
              <div>
                <div className="flex justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                  <span>Progress</span>
                  <span className="font-mono tabular-nums">{progressPct}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={progressPct}
                  onChange={(e) => setProgressPct(Number(e.target.value))}
                  className="mt-2 w-full accent-indigo-600"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg lifeos-btn-primary px-4 py-2 text-sm font-medium disabled:opacity-50"
                >
                  {busy ? 'Saving...' : editing ? 'Save changes' : 'Create goal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete goal"
        description={`Delete "${deleteTarget?.title ?? ''}"? Linked tasks and habits will remain but will be unlinked.`}
        confirmLabel="Delete"
        destructive
        loading={busy}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setBusy(true);
          try {
            await onDeleteGoal(deleteTarget.id);
            setDeleteTarget(null);
          } finally {
            setBusy(false);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
