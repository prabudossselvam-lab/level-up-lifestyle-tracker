import React from 'react';
import {
  CheckCircle2,
  Circle,
  Edit2,
  Flame,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { Goal, Habit, HabitFrequency, HabitLog } from '../../shared/types.ts';
import {
  addDays,
  computeHabitStats,
  formatShortDate,
  isHabitScheduledOnDate,
} from '../../shared/date.ts';
import { ConfirmModal } from '../ConfirmModal.tsx';
import { EmptyState, PageHeader } from '../ui/Surface.tsx';

interface HabitsViewProps {
  today: string;
  weekStartDay: number;
  categories: string[];
  goals: Goal[];
  habits: Habit[];
  habitLogs: HabitLog[];
  onCreateHabit: (data: Partial<Habit> & { title: string }) => Promise<void>;
  onUpdateHabit: (id: number, data: Partial<Habit>) => Promise<void>;
  onDeleteHabit: (id: number) => Promise<void>;
  onToggleLog: (habitId: number, date: string, completed: boolean) => Promise<void>;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function HabitsView({
  today,
  weekStartDay,
  categories,
  goals,
  habits,
  habitLogs,
  onCreateHabit,
  onUpdateHabit,
  onDeleteHabit,
  onToggleLog,
}: HabitsViewProps) {
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Habit | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<Habit | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [poppingKey, setPoppingKey] = React.useState<string | null>(null);

  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [whyImportant, setWhyImportant] = React.useState('');
  const [category, setCategory] = React.useState(categories[0] ?? 'Personal');
  const [frequencyType, setFrequencyType] = React.useState<HabitFrequency>('daily');
  const [targetDaysPerWeek, setTargetDaysPerWeek] = React.useState(5);
  const [scheduledDays, setScheduledDays] = React.useState<number[]>([1, 2, 3, 4, 5]);
  const [reminderTime, setReminderTime] = React.useState('');
  const [goalId, setGoalId] = React.useState('');

  const last28Days = React.useMemo(
    () => Array.from({ length: 28 }, (_, i) => addDays(today, i - 27)),
    [today],
  );

  const logLookup = React.useMemo(() => {
    const set = new Set<string>();
    for (const l of habitLogs) {
      if (l.completed) set.add(`${l.habitId}:${l.date}`);
    }
    return set;
  }, [habitLogs]);

  const activeHabits = habits.filter((h) => !h.archived);

  const summaryStats = React.useMemo(() => {
    if (activeHabits.length === 0) {
      return { doneToday: 0, dueToday: 0, avgWeekly: 0 };
    }
    const due = activeHabits.filter((h) => isHabitScheduledOnDate(h, today));
    const done = due.filter((h) => logLookup.has(`${h.id}:${today}`)).length;
    const avgWeekly = Math.round(
      activeHabits.reduce(
        (s, h) => s + computeHabitStats(h, habitLogs, today, weekStartDay).last7Pct,
        0,
      ) / activeHabits.length,
    );
    return { doneToday: done, dueToday: due.length, avgWeekly };
  }, [activeHabits, habitLogs, logLookup, today, weekStartDay]);

  const handleToggle = async (habitId: number, date: string, nextVal: boolean) => {
    if (nextVal) {
      const k = `${habitId}:${date}`;
      setPoppingKey(k);
      window.setTimeout(() => setPoppingKey((cur) => (cur === k ? null : cur)), 250);
    }
    await onToggleLog(habitId, date, nextVal);
  };

  const openNew = () => {
    setEditing(null);
    setTitle('');
    setDescription('');
    setWhyImportant('');
    setCategory(categories[0] ?? 'Personal');
    setFrequencyType('daily');
    setTargetDaysPerWeek(5);
    setScheduledDays([1, 2, 3, 4, 5]);
    setReminderTime('');
    setGoalId('');
    setModalOpen(true);
  };

  const openEdit = (h: Habit) => {
    setEditing(h);
    setTitle(h.title);
    setDescription(h.description);
    setWhyImportant(h.whyImportant);
    setCategory(h.category);
    setFrequencyType(h.frequencyType);
    setTargetDaysPerWeek(h.targetDaysPerWeek);
    setScheduledDays(Array.isArray(h.scheduledDays) ? h.scheduledDays : [1, 2, 3, 4, 5]);
    setReminderTime(h.reminderTime ?? '');
    setGoalId(h.goalId ? String(h.goalId) : '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (frequencyType === 'custom' && scheduledDays.length === 0) return;
    setBusy(true);
    try {
      const payload: Partial<Habit> & { title: string } = {
        title: title.trim(),
        description: description.trim(),
        whyImportant: whyImportant.trim(),
        category,
        frequencyType,
        targetDaysPerWeek:
          frequencyType === 'daily'
            ? 7
            : frequencyType === 'custom'
              ? scheduledDays.length
              : targetDaysPerWeek,
        scheduledDays: frequencyType === 'custom' ? scheduledDays : [0, 1, 2, 3, 4, 5, 6],
        reminderTime: reminderTime || null,
        goalId: goalId ? Number.parseInt(goalId, 10) : null,
      };
      if (editing) {
        await onUpdateHabit(editing.id, payload);
      } else {
        await onCreateHabit(payload);
      }
      setModalOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const toggleDay = (d: number) => {
    setScheduledDays((prev) =>
      prev.includes(d)
        ? prev.length > 1
          ? prev.filter((x) => x !== d)
          : prev
        : [...prev, d].sort((a, b) => a - b),
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Habits"
        subtitle="Track daily, weekly, and custom-day habits independently of tasks."
        actions={
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg lifeos-btn-primary px-3.5 py-2 text-xs font-medium transition-all active:scale-[0.98]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New habit</span>
          </button>
        }
      />

      {activeHabits.length > 0 && (
        <section className="lifeos-card p-5 sm:p-6 grid grid-cols-3 gap-6">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Today</div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {summaryStats.doneToday}/{summaryStats.dueToday}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Active habits</div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {activeHabits.length}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Avg 7-day rate</div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              {summaryStats.avgWeekly}%
            </div>
          </div>
        </section>
      )}

      {activeHabits.length === 0 ? (
        <div className="lifeos-card">
          <EmptyState
            icon={Flame}
            title="Start building streaks"
            description="Create flexible daily, weekly-target, or custom-weekday habits like reading, coding, hydration, or early wake-ups."
            actionLabel="Create your first habit"
            onAction={openNew}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {activeHabits.map((habit) => {
            const stats = computeHabitStats(habit, habitLogs, today, weekStartDay);
            const todayKey = `${habit.id}:${today}`;
            return (
              <section
                key={habit.id}
                className="lifeos-card p-5 sm:p-6 transition-colors hover:border-slate-300 dark:hover:border-slate-700"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => void handleToggle(habit.id, today, !stats.completedToday)}
                      aria-label={`Toggle ${habit.title} for today`}
                      className={`mt-0.5 shrink-0 transition-transform active:scale-90 ${
                        poppingKey === todayKey ? 'animate-check-pop' : ''
                      }`}
                    >
                      {stats.completedToday ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Circle className="h-5 w-5 text-slate-300 hover:text-indigo-600 dark:text-slate-600 dark:hover:text-indigo-400" />
                      )}
                    </button>
                    <div className="min-w-0">
                      <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                        {habit.title}
                      </h2>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                        <span>{habit.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">
                          {habit.frequencyType === 'weekly'
                            ? `${habit.targetDaysPerWeek} days / week`
                            : habit.frequencyType === 'custom'
                              ? habit.scheduledDays.map((d) => WEEKDAYS[d]).join(', ')
                              : 'Daily'}
                        </span>
                        {habit.whyImportant && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate max-w-xs">{habit.whyImportant}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right">
                      <div className="flex items-center justify-end gap-1 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        <Flame className="h-3.5 w-3.5 text-amber-500" />
                        <span>
                          {stats.currentStreak}
                          {habit.frequencyType === 'weekly' ? 'w' : 'd'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        Best: {stats.longestStreak}
                        {habit.frequencyType === 'weekly' ? 'w' : 'd'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(habit)}
                        aria-label={`Edit ${habit.title}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(habit)}
                        aria-label={`Delete ${habit.title}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>Weekly consistency</span>
                      <span className="font-mono font-medium text-slate-700 dark:text-slate-200">
                        {stats.last7Pct}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-indigo-600 transition-[width] duration-300 dark:bg-indigo-500"
                        style={{ width: `${stats.last7Pct}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>30-day consistency</span>
                      <span className="font-mono font-medium text-slate-700 dark:text-slate-200">
                        {stats.last30Pct}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-emerald-600 transition-[width] duration-300 dark:bg-emerald-500"
                        style={{ width: `${stats.last30Pct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-5">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-2">
                    <span>Last 28 days · tap any day to toggle</span>
                    <span className="font-mono tabular-nums">
                      {formatShortDate(last28Days[0])} – {formatShortDate(today)}
                    </span>
                  </div>
                  <div className="grid grid-cols-14 gap-1 sm:flex sm:flex-wrap sm:gap-1.5">
                    {last28Days.map((date) => {
                      const k = `${habit.id}:${date}`;
                      const done = logLookup.has(k);
                      const scheduled = isHabitScheduledOnDate(habit, date);
                      return (
                        <button
                          key={date}
                          type="button"
                          onClick={() => void handleToggle(habit.id, date, !done)}
                          title={`${formatShortDate(date)}${done ? ' — Done' : scheduled ? ' — Not logged' : ' — Rest day'}`}
                          className={`h-6 w-6 rounded-md transition-all active:scale-90 ${
                            poppingKey === k ? 'animate-check-pop' : ''
                          } ${
                            done
                              ? 'bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400'
                              : scheduled
                                ? 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700'
                                : 'bg-slate-50 opacity-55 hover:opacity-90 dark:bg-slate-900'
                          } ${date === today ? 'ring-1.5 ring-indigo-500 ring-offset-1 dark:ring-offset-slate-900' : ''}`}
                        />
                      );
                    })}
                  </div>
                </div>
              </section>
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
                {editing ? 'Edit habit' : 'New habit'}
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
                  Habit title *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  autoFocus
                  placeholder="e.g., Practice coding for 1 hour"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Why does this habit matter?
                </label>
                <textarea
                  value={whyImportant}
                  onChange={(e) => setWhyImportant(e.target.value)}
                  rows={2}
                  placeholder="What kind of person does this help you become?"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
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
                    Frequency
                  </label>
                  <select
                    value={frequencyType}
                    onChange={(e) => setFrequencyType(e.target.value as HabitFrequency)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly target</option>
                    <option value="custom">Custom days</option>
                  </select>
                </div>
              </div>

              {frequencyType === 'weekly' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Target days per week (1–7)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={7}
                    value={targetDaysPerWeek}
                    onChange={(e) =>
                      setTargetDaysPerWeek(Math.max(1, Math.min(7, Number(e.target.value) || 1)))
                    }
                    className="mt-1.5 w-28 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              )}

              {frequencyType === 'custom' && (
                <div>
                  <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                    Active weekdays
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {WEEKDAYS.map((w, idx) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => toggleDay(idx)}
                        className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                          scheduledDays.includes(idx)
                            ? 'border-indigo-600 bg-indigo-600 text-white'
                            : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                        }`}
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Reminder time
                  </label>
                  <input
                    type="time"
                    value={reminderTime}
                    onChange={(e) => setReminderTime(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Link goal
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
                  {busy ? 'Saving...' : editing ? 'Save changes' : 'Create habit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete habit"
        description={`Delete "${deleteTarget?.title ?? ''}" and all of its logged history? This cannot be undone.`}
        confirmLabel="Delete"
        destructive
        loading={busy}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setBusy(true);
          try {
            await onDeleteHabit(deleteTarget.id);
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
