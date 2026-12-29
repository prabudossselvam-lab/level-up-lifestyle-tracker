import React from 'react';
import { History, Plus, RefreshCw, X } from 'lucide-react';
import type {
  Exercise,
  ExerciseLibraryItem,
  Workout,
  WorkoutCompletion,
  WorkoutSplitRecord,
} from '../../shared/types.ts';
import { WORKOUT_SPLITS } from '../../shared/types.ts';
import { formatShortDate } from '../../shared/date.ts';
import { getPreviousExerciseReference } from '../../lib/fitness.ts';

export interface DraftExercise {
  id?: number;
  name: string;
  sets: string;
  reps: string;
  weightKg: string;
  completed: boolean;
  notes: string;
}

interface WorkoutModalProps {
  open: boolean;
  today: string;
  editing: Workout | null;
  allWorkouts: Workout[];
  customSplits: WorkoutSplitRecord[];
  exerciseLibrary: ExerciseLibraryItem[];
  initialSplit?: string;
  initialWentToGym?: boolean;
  initialExercises?: DraftExercise[];
  busy: boolean;
  onClose: () => void;
  onSave: (
    payload: Omit<Workout, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'exercises'> & {
      exercises: Array<
        Omit<Exercise, 'id' | 'userId' | 'workoutId' | 'createdAt' | 'orderIndex'> & {
          id?: number;
        }
      >;
    },
    editingId?: number,
  ) => Promise<void>;
}

export function WorkoutModal({
  open,
  today,
  editing,
  allWorkouts,
  customSplits,
  exerciseLibrary,
  initialSplit,
  initialWentToGym = true,
  initialExercises,
  busy,
  onClose,
  onSave,
}: WorkoutModalProps) {
  const [date, setDate] = React.useState(today);
  const [title, setTitle] = React.useState('');
  const [splitType, setSplitType] = React.useState('Push');
  const [wentToGym, setWentToGym] = React.useState(true);
  const [durationMinutes, setDurationMinutes] = React.useState('60');
  const [performanceRating, setPerformanceRating] = React.useState(4);
  const [completionStatus, setCompletionStatus] = React.useState<WorkoutCompletion>('completed');
  const [notes, setNotes] = React.useState('');
  const [draftExercises, setDraftExercises] = React.useState<DraftExercise[]>([]);
  const [replacingIndex, setReplacingIndex] = React.useState<number | null>(null);
  const [replaceQuery, setReplaceQuery] = React.useState('');
  const [formError, setFormError] = React.useState<string | null>(null);

  const allSplitOptions = React.useMemo(() => {
    const names = new Set<string>(WORKOUT_SPLITS);
    for (const s of customSplits) names.add(s.name);
    if (editing?.splitType) names.add(editing.splitType);
    if (initialSplit) names.add(initialSplit);
    return Array.from(names);
  }, [customSplits, editing, initialSplit]);

  const libraryNames = React.useMemo(() => {
    const set = new Set<string>();
    for (const item of exerciseLibrary) set.add(item.name);
    for (const w of allWorkouts) {
      for (const ex of w.exercises) {
        if (ex.name.trim()) set.add(ex.name.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [exerciseLibrary, allWorkouts]);

  React.useEffect(() => {
    if (!open) return;
    setFormError(null);
    setReplacingIndex(null);
    setReplaceQuery('');
    if (editing) {
      setDate(editing.date);
      setTitle(editing.title);
      setSplitType(editing.splitType);
      setWentToGym(editing.wentToGym);
      setDurationMinutes(String(editing.durationMinutes));
      setPerformanceRating(editing.performanceRating);
      setCompletionStatus(editing.completionStatus);
      setNotes(editing.notes);
      setDraftExercises(
        editing.exercises.length > 0
          ? editing.exercises.map((e) => ({
              id: e.id,
              name: e.name,
              sets: String(e.sets),
              reps: e.reps,
              weightKg: e.weightKg !== null ? String(e.weightKg) : '',
              completed: e.completed,
              notes: e.notes,
            }))
          : [],
      );
    } else {
      setDate(today);
      setSplitType(initialSplit ?? 'Push');
      setWentToGym(initialWentToGym);
      setTitle(initialWentToGym ? (initialSplit ? `${initialSplit} Session` : '') : 'Rest Day');
      setDurationMinutes(initialWentToGym ? '60' : '0');
      setPerformanceRating(4);
      setCompletionStatus('completed');
      setNotes('');
      setDraftExercises(
        initialWentToGym
          ? initialExercises && initialExercises.length > 0
            ? initialExercises
            : [{ name: '', sets: '3', reps: '10', weightKg: '', completed: false, notes: '' }]
          : [],
      );
    }
  }, [open, editing, today, initialSplit, initialWentToGym, initialExercises]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onClose]);

  if (!open) return null;

  const addExerciseRow = () => {
    setDraftExercises((prev) => [
      ...prev,
      { name: '', sets: '3', reps: '10', weightKg: '', completed: false, notes: '' },
    ]);
  };

  const updateExerciseRow = (idx: number, patch: Partial<DraftExercise>) => {
    setDraftExercises((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)),
    );
  };

  const removeExerciseRow = (idx: number) => {
    setDraftExercises((prev) => prev.filter((_, i) => i !== idx));
    if (replacingIndex === idx) setReplacingIndex(null);
  };

  const applyReplacement = (idx: number, newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const lib = exerciseLibrary.find(
      (i) => i.name.trim().toLowerCase() === trimmed.toLowerCase(),
    );
    // Clear weight on replacement so user never accidentally keeps an unrelated weight
    updateExerciseRow(idx, {
      name: trimmed,
      weightKg: '',
      sets: lib ? String(lib.defaultSets) : draftExercises[idx]?.sets ?? '3',
      reps: lib ? lib.defaultReps : draftExercises[idx]?.reps ?? '10',
      completed: false,
    });
    setReplacingIndex(null);
    setReplaceQuery('');
  };

  const handleLoadSplitTemplate = (splitName: string) => {
    setSplitType(splitName);
    if (editing || draftExercises.some((d) => d.name.trim().length > 0)) return;
    const found = customSplits.find((s) => s.name === splitName);
    if (found && found.templateExercises.length > 0) {
      setDraftExercises(
        found.templateExercises.map((t) => ({
          name: t.name,
          sets: String(t.sets),
          reps: t.reps,
          weightKg: '',
          completed: false,
          notes: '',
        })),
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Please enter a session title.');
      return;
    }
    setFormError(null);
    const cleanedExercises = wentToGym
      ? draftExercises
          .filter((ex) => ex.name.trim().length > 0)
          .map((ex) => {
            const parsedWeight =
              ex.weightKg.trim() !== '' ? Number.parseFloat(ex.weightKg) : null;
            const weightKg =
              parsedWeight !== null && Number.isFinite(parsedWeight) && parsedWeight >= 0
                ? Math.min(1000, parsedWeight)
                : null;
            return {
              ...(ex.id ? { id: ex.id } : {}),
              name: ex.name.trim(),
              sets: Math.max(1, Math.min(50, Number.parseInt(ex.sets, 10) || 3)),
              reps: ex.reps.trim() || '10',
              weightKg,
              completed: ex.completed,
              notes: ex.notes.trim(),
            };
          })
      : [];

    await onSave(
      {
        date,
        title: title.trim(),
        splitType: wentToGym ? splitType : 'Rest',
        wentToGym,
        durationMinutes: wentToGym
          ? Math.max(0, Math.min(600, Number.parseInt(durationMinutes, 10) || 0))
          : 0,
        performanceRating,
        completionStatus,
        notes: notes.trim(),
        exercises: cleanedExercises,
      },
      editing?.id,
    );
  };

  const filteredReplacements = libraryNames.filter((name) =>
    name.toLowerCase().includes(replaceQuery.trim().toLowerCase()),
  );

  return (
    <div
      className="animate-modal-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="animate-modal-surface w-full max-w-3xl max-h-[92vh] sm:max-h-[90vh] overflow-y-auto lifeos-card-cyan shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200/80 bg-white/90 backdrop-blur-md px-6 py-4 dark:border-cyan-400/15 dark:bg-[#0e121f]/90">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {editing
              ? 'Edit workout session'
              : wentToGym
                ? 'Log workout'
                : 'Log rest day'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              {formError}
            </div>
          )}

          {/* Session Type Toggle */}
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-800 dark:bg-slate-950">
            <button
              type="button"
              onClick={() => {
                setWentToGym(true);
                if (title === 'Rest Day') setTitle('');
                if (durationMinutes === '0') setDurationMinutes('60');
              }}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
                wentToGym
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
              }`}
            >
              Gym / Training Session
            </button>
            <button
              type="button"
              onClick={() => {
                setWentToGym(false);
                if (!title.trim()) setTitle('Rest Day');
                setDurationMinutes('0');
              }}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
                !wentToGym
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
              }`}
            >
              Rest Day
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Session title *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder={wentToGym ? 'e.g., Upper Body A' : 'e.g., Active Recovery / Rest'}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          {wentToGym && (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Split
                </label>
                <select
                  value={splitType}
                  onChange={(e) => handleLoadSplitTemplate(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {allSplitOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Duration (min)
                </label>
                <input
                  type="number"
                  min={0}
                  max={600}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Completion
                </label>
                <select
                  value={completionStatus}
                  onChange={(e) => setCompletionStatus(e.target.value as WorkoutCompletion)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="completed">Completed</option>
                  <option value="partial">Partial</option>
                  <option value="planned">Planned</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Effort / Feel (1–5)
                </label>
                <select
                  value={performanceRating}
                  onChange={(e) => setPerformanceRating(Number(e.target.value))}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n} / 5
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {wentToGym && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Exercises ({draftExercises.length})
                </span>
                <button
                  type="button"
                  onClick={addExerciseRow}
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add exercise</span>
                </button>
              </div>

              <datalist id="fitness-exercise-suggestions">
                {libraryNames.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>

              <div className="space-y-3">
                {draftExercises.map((ex, idx) => {
                  const prevRef = ex.name.trim()
                    ? getPreviousExerciseReference(ex.name, date, allWorkouts, editing?.id)
                    : null;
                  return (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-950/40 space-y-2"
                    >
                      <div className="grid grid-cols-12 gap-2 items-center">
                        <input
                          type="text"
                          list="fitness-exercise-suggestions"
                          value={ex.name}
                          onChange={(e) => updateExerciseRow(idx, { name: e.target.value })}
                          placeholder="Exercise name"
                          className="col-span-12 sm:col-span-5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={ex.sets}
                          onChange={(e) => updateExerciseRow(idx, { sets: e.target.value })}
                          placeholder="Sets"
                          title="Sets"
                          className="col-span-3 sm:col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                        <input
                          type="text"
                          value={ex.reps}
                          onChange={(e) => updateExerciseRow(idx, { reps: e.target.value })}
                          placeholder="Reps"
                          title="Reps"
                          className="col-span-3 sm:col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                        <input
                          type="number"
                          step="0.5"
                          min={0}
                          value={ex.weightKg}
                          onChange={(e) => updateExerciseRow(idx, { weightKg: e.target.value })}
                          placeholder="kg"
                          title="Weight in kg (leave blank if bodyweight or untracked)"
                          className="col-span-4 sm:col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                        <div className="col-span-2 sm:col-span-1 flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setReplacingIndex(replacingIndex === idx ? null : idx);
                              setReplaceQuery('');
                            }}
                            title="Replace exercise"
                            aria-label={`Replace ${ex.name || 'exercise'}`}
                            className="p-1 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeExerciseRow(idx)}
                            aria-label="Remove exercise"
                            className="p-1 text-slate-400 hover:text-rose-600"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-3 min-w-0">
                          <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400 shrink-0">
                            <input
                              type="checkbox"
                              checked={ex.completed}
                              onChange={(e) =>
                                updateExerciseRow(idx, { completed: e.target.checked })
                              }
                              className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-600"
                            />
                            <span>Done</span>
                          </label>
                          {prevRef && (
                            <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 font-mono truncate">
                              <History className="h-3 w-3 shrink-0" />
                              Last ({formatShortDate(prevRef.date)}): {prevRef.sets}×
                              {prevRef.reps}
                              {prevRef.weightKg !== null ? ` @ ${prevRef.weightKg} kg` : ''}
                            </span>
                          )}
                        </div>
                        <input
                          type="text"
                          value={ex.notes}
                          onChange={(e) => updateExerciseRow(idx, { notes: e.target.value })}
                          placeholder="Exercise note (optional)"
                          className="w-full sm:w-48 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
                        />
                      </div>

                      {replacingIndex === idx && (
                        <div className="rounded-lg border border-indigo-200 bg-white p-2.5 dark:border-indigo-900/60 dark:bg-slate-900 space-y-2">
                          <div className="flex items-center justify-between text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                            <span>Replace exercise (clears weight so you can log fresh)</span>
                            <button
                              type="button"
                              onClick={() => setReplacingIndex(null)}
                              className="text-slate-400 hover:text-slate-600"
                            >
                              Cancel
                            </button>
                          </div>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={replaceQuery}
                              onChange={(e) => setReplaceQuery(e.target.value)}
                              placeholder="Type replacement exercise name..."
                              className="flex-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                            <button
                              type="button"
                              onClick={() => applyReplacement(idx, replaceQuery)}
                              disabled={!replaceQuery.trim()}
                              className="rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white disabled:opacity-45"
                            >
                              Replace
                            </button>
                          </div>
                          {filteredReplacements.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                              {filteredReplacements.slice(0, 12).map((name) => (
                                <button
                                  key={name}
                                  type="button"
                                  onClick={() => applyReplacement(idx, name)}
                                  className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-700 hover:border-indigo-400 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                >
                                  {name}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {wentToGym ? 'Workout notes' : 'Rest / recovery notes'}
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder={
                wentToGym
                  ? 'How did your energy, form, and recovery feel?'
                  : 'e.g., Light walk, stretching, soreness check-in.'
              }
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg lifeos-btn-primary px-5 py-2 text-sm font-medium disabled:opacity-50"
            >
              {busy ? 'Saving...' : editing ? 'Save changes' : wentToGym ? 'Save workout' : 'Save rest day'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
