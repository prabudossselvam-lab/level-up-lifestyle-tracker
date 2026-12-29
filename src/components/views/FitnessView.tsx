import React from 'react';
import {
  ArrowLeftRight,
  BedDouble,
  CheckCircle2,
  Circle,
  Dumbbell,
  Edit2,
  History,
  Layers,
  Plus,
  Search,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  EQUIPMENT_TYPES,
  MUSCLE_GROUPS,
  WORKOUT_SPLITS,
  type Exercise,
  type ExerciseLibraryItem,
  type SplitTemplateExercise,
  type Workout,
  type WorkoutSplitRecord,
} from '../../shared/types.ts';
import {
  formatMonthLabel,
  formatShortDate,
  formatWeekdayShort,
  getMonthKey,
  getWeekBounds,
} from '../../shared/date.ts';
import {
  compareWorkoutWithPrevious,
  computeMonthlyWorkoutStats,
  computePersonalRecords,
  computeWeeklyConsistencyData,
  computeWorkoutVolume,
} from '../../lib/fitness.ts';
import { ConfirmModal } from '../ConfirmModal.tsx';
import { EmptyState, PageHeader, getChartTheme } from '../ui/Surface.tsx';
import { WorkoutModal, type DraftExercise } from '../fitness/WorkoutModal.tsx';
import { ExerciseHistoryModal } from '../fitness/ExerciseHistoryModal.tsx';

type FitnessTab = 'overview' | 'history' | 'library' | 'splits';

interface FitnessViewProps {
  today: string;
  weekStartDay: number;
  isDark: boolean;
  workouts: Workout[];
  workoutSplits: WorkoutSplitRecord[];
  exerciseLibrary: ExerciseLibraryItem[];
  onCreateWorkout: (
    data: Omit<Workout, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'exercises'> & {
      exercises: Array<Omit<Exercise, 'id' | 'userId' | 'workoutId' | 'createdAt' | 'orderIndex'>>;
    },
  ) => Promise<void>;
  onUpdateWorkout: (
    id: number,
    data: Partial<Omit<Workout, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'exercises'>> & {
      exercises?: Array<
        Omit<Exercise, 'id' | 'userId' | 'workoutId' | 'createdAt' | 'orderIndex'> & {
          id?: number;
        }
      >;
    },
  ) => Promise<void>;
  onDeleteWorkout: (id: number) => Promise<void>;
  onToggleExercise: (exerciseId: number, completed: boolean) => Promise<void>;
  onCreateSplit: (
    data: Omit<WorkoutSplitRecord, 'id' | 'userId' | 'createdAt'>,
  ) => Promise<void>;
  onUpdateSplit: (
    id: number,
    data: Partial<Omit<WorkoutSplitRecord, 'id' | 'userId' | 'createdAt'>>,
  ) => Promise<void>;
  onDeleteSplit: (id: number) => Promise<void>;
  onCreateLibraryItem: (
    data: Omit<ExerciseLibraryItem, 'id' | 'userId' | 'createdAt'>,
  ) => Promise<void>;
  onUpdateLibraryItem: (
    id: number,
    data: Partial<Omit<ExerciseLibraryItem, 'id' | 'userId' | 'createdAt'>>,
  ) => Promise<void>;
  onDeleteLibraryItem: (id: number) => Promise<void>;
}

export function FitnessView({
  today,
  weekStartDay,
  isDark,
  workouts,
  workoutSplits,
  exerciseLibrary,
  onCreateWorkout,
  onUpdateWorkout,
  onDeleteWorkout,
  onToggleExercise,
  onCreateSplit,
  onUpdateSplit,
  onDeleteSplit,
  onCreateLibraryItem,
  onUpdateLibraryItem,
  onDeleteLibraryItem,
}: FitnessViewProps) {
  const chartTheme = getChartTheme(isDark);
  const [tab, setTab] = React.useState<FitnessTab>('overview');

  // Workout modal state
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Workout | null>(null);
  const [modalInitialSplit, setModalInitialSplit] = React.useState<string | undefined>(undefined);
  const [modalInitialGym, setModalInitialGym] = React.useState(true);
  const [modalInitialExercises, setModalInitialExercises] = React.useState<
    DraftExercise[] | undefined
  >(undefined);
  const [deleteTarget, setDeleteTarget] = React.useState<Workout | null>(null);
  const [busy, setBusy] = React.useState(false);

  // History filters & comparison drawer
  const [splitFilter, setSplitFilter] = React.useState<string>('all');
  const [typeFilter, setTypeFilter] = React.useState<'all' | 'gym' | 'rest' | 'partial'>('all');
  const [expandedCompareId, setExpandedCompareId] = React.useState<number | null>(null);

  // Exercise history modal
  const [historyExerciseName, setHistoryExerciseName] = React.useState<string | null>(null);

  // Exercise library state
  const [libSearch, setLibSearch] = React.useState('');
  const [libMuscleFilter, setLibMuscleFilter] = React.useState<string>('all');
  const [libModalOpen, setLibModalOpen] = React.useState(false);
  const [editingLib, setEditingLib] = React.useState<ExerciseLibraryItem | null>(null);
  const [deleteLibTarget, setDeleteLibTarget] = React.useState<ExerciseLibraryItem | null>(null);
  const [libName, setLibName] = React.useState('');
  const [libMuscle, setLibMuscle] = React.useState<string>('Chest');
  const [libEquipment, setLibEquipment] = React.useState<string>('Barbell');
  const [libSets, setLibSets] = React.useState('3');
  const [libReps, setLibReps] = React.useState('10');
  const [libNotes, setLibNotes] = React.useState('');

  // Custom split state
  const [splitModalOpen, setSplitModalOpen] = React.useState(false);
  const [editingSplit, setEditingSplit] = React.useState<WorkoutSplitRecord | null>(null);
  const [deleteSplitTarget, setDeleteSplitTarget] = React.useState<WorkoutSplitRecord | null>(null);
  const [splitName, setSplitName] = React.useState('');
  const [splitDesc, setSplitDesc] = React.useState('');
  const [splitTargetDays, setSplitTargetDays] = React.useState('1');
  const [splitExercises, setSplitExercises] = React.useState<SplitTemplateExercise[]>([
    { name: '', sets: 3, reps: '10' },
  ]);

  const monthKey = getMonthKey(today);
  const week = getWeekBounds(today, weekStartDay);
  const weekGym = workouts.filter((w) => week.days.includes(w.date) && w.wentToGym);
  const weekRestDays = workouts.filter((w) => week.days.includes(w.date) && !w.wentToGym).length;
  const monthStats = React.useMemo(
    () => computeMonthlyWorkoutStats(workouts, monthKey),
    [workouts, monthKey],
  );
  const weeklyChartData = React.useMemo(
    () =>
      computeWeeklyConsistencyData(workouts, today, weekStartDay, 6).map((item) => ({
        label: formatShortDate(item.start),
        sessions: item.sessions,
        restDays: item.restDays,
        minutes: item.minutes,
      })),
    [workouts, today, weekStartDay],
  );
  const personalRecords = React.useMemo(() => computePersonalRecords(workouts), [workouts]);
  const weightedPrCount = personalRecords.filter((r) => r.maxWeightKg !== null).length;

  const totalMinutesWeek = weekGym.reduce((sum, w) => sum + (w.durationMinutes || 0), 0);

  const allSplitNames = React.useMemo(() => {
    const names = new Set<string>(WORKOUT_SPLITS);
    for (const s of workoutSplits) names.add(s.name);
    for (const w of workouts) {
      if (w.wentToGym) names.add(w.splitType);
    }
    return Array.from(names);
  }, [workoutSplits, workouts]);

  const filteredHistory = React.useMemo(() => {
    return workouts.filter((w) => {
      if (typeFilter === 'gym' && !w.wentToGym) return false;
      if (typeFilter === 'rest' && w.wentToGym) return false;
      if (typeFilter === 'partial' && (!w.wentToGym || w.completionStatus !== 'partial')) {
        return false;
      }
      if (splitFilter !== 'all' && w.splitType !== splitFilter) return false;
      return true;
    });
  }, [workouts, typeFilter, splitFilter]);

  const filteredLibrary = React.useMemo(() => {
    return exerciseLibrary.filter((item) => {
      if (libMuscleFilter !== 'all' && item.muscleGroup !== libMuscleFilter) return false;
      if (libSearch.trim()) {
        const q = libSearch.trim().toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          item.muscleGroup.toLowerCase().includes(q) ||
          item.equipment.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [exerciseLibrary, libMuscleFilter, libSearch]);

  const openNewWorkout = (opts?: {
    split?: string;
    wentToGym?: boolean;
    exercises?: DraftExercise[];
  }) => {
    setEditing(null);
    setModalInitialSplit(opts?.split);
    setModalInitialGym(opts?.wentToGym ?? true);
    setModalInitialExercises(opts?.exercises);
    setModalOpen(true);
  };

  const openEditWorkout = (w: Workout) => {
    setEditing(w);
    setModalInitialSplit(w.splitType);
    setModalInitialGym(w.wentToGym);
    setModalInitialExercises(undefined);
    setModalOpen(true);
  };

  const openNewLib = () => {
    setEditingLib(null);
    setLibName('');
    setLibMuscle('Chest');
    setLibEquipment('Barbell');
    setLibSets('3');
    setLibReps('10');
    setLibNotes('');
    setLibModalOpen(true);
  };

  const openEditLib = (item: ExerciseLibraryItem) => {
    setEditingLib(item);
    setLibName(item.name);
    setLibMuscle(item.muscleGroup);
    setLibEquipment(item.equipment);
    setLibSets(String(item.defaultSets));
    setLibReps(item.defaultReps);
    setLibNotes(item.notes);
    setLibModalOpen(true);
  };

  const openNewSplit = () => {
    setEditingSplit(null);
    setSplitName('');
    setSplitDesc('');
    setSplitTargetDays('1');
    setSplitExercises([{ name: '', sets: 3, reps: '10' }]);
    setSplitModalOpen(true);
  };

  const openEditSplit = (s: WorkoutSplitRecord) => {
    setEditingSplit(s);
    setSplitName(s.name);
    setSplitDesc(s.description);
    setSplitTargetDays(String(s.targetDaysPerWeek));
    setSplitExercises(
      s.templateExercises.length > 0
        ? s.templateExercises.map((t) => ({ ...t }))
        : [{ name: '', sets: 3, reps: '10' }],
    );
    setSplitModalOpen(true);
  };

  const handleSaveWorkout = async (
    payload: Omit<Workout, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'exercises'> & {
      exercises: Array<
        Omit<Exercise, 'id' | 'userId' | 'workoutId' | 'createdAt' | 'orderIndex'> & {
          id?: number;
        }
      >;
    },
    editingId?: number,
  ) => {
    setBusy(true);
    try {
      if (editingId) {
        await onUpdateWorkout(editingId, payload);
      } else {
        await onCreateWorkout(payload);
      }
      setModalOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveLibraryItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!libName.trim()) return;
    setBusy(true);
    try {
      const payload = {
        name: libName.trim(),
        muscleGroup: libMuscle,
        equipment: libEquipment,
        defaultSets: Math.max(1, Math.min(50, Number.parseInt(libSets, 10) || 3)),
        defaultReps: libReps.trim() || '10',
        notes: libNotes.trim(),
      };
      if (editingLib) {
        await onUpdateLibraryItem(editingLib.id, payload);
      } else {
        await onCreateLibraryItem(payload);
      }
      setLibModalOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSplit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!splitName.trim()) return;
    setBusy(true);
    try {
      const payload = {
        name: splitName.trim(),
        description: splitDesc.trim(),
        targetDaysPerWeek: Math.max(1, Math.min(7, Number.parseInt(splitTargetDays, 10) || 1)),
        templateExercises: splitExercises
          .filter((ex) => ex.name.trim().length > 0)
          .map((ex) => ({
            name: ex.name.trim(),
            sets: Math.max(1, Math.min(50, ex.sets || 3)),
            reps: ex.reps.trim() || '10',
          })),
      };
      if (editingSplit) {
        await onUpdateSplit(editingSplit.id, payload);
      } else {
        await onCreateSplit(payload);
      }
      setSplitModalOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const renderWorkoutCard = (w: Workout) => {
    const exDone = w.exercises.filter((e) => e.completed).length;
    const vol = computeWorkoutVolume(w);
    const compareOpen = expandedCompareId === w.id;
    const comparison = compareOpen ? compareWorkoutWithPrevious(w, workouts) : null;

    return (
      <article key={w.id} className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono tabular-nums">
                {formatWeekdayShort(w.date)}, {formatShortDate(w.date)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {w.wentToGym ? w.splitType : 'Rest Day'}
              </span>
              {w.wentToGym && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{w.durationMinutes} min</span>
                  {vol > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{vol.toLocaleString()} kg vol</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span
                    className={`capitalize font-medium ${
                      w.completionStatus === 'completed'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : w.completionStatus === 'partial'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {w.completionStatus}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">Feel {w.performanceRating}/5</span>
                </>
              )}
            </div>
            <h3 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              {!w.wentToGym && <BedDouble className="h-4 w-4 text-amber-500 shrink-0" />}
              <span>{w.title}</span>
            </h3>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {w.wentToGym && (
              <button
                type="button"
                onClick={() => setExpandedCompareId(compareOpen ? null : w.id)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                  compareOpen
                    ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <ArrowLeftRight className="h-3 w-3" />
                <span>Compare</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => openEditWorkout(w)}
              aria-label={`Edit ${w.title}`}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <Edit2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setDeleteTarget(w)}
              aria-label={`Delete ${w.title}`}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30 dark:hover:text-rose-400"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Previous Workout Comparison Panel */}
        {compareOpen && (
          <div className="mt-4 rounded-xl border border-indigo-200/80 bg-indigo-50/35 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/20">
            {!comparison ? (
              <p className="text-xs text-slate-600 dark:text-slate-400">
                No earlier <strong>{w.splitType}</strong> session logged yet. Log another{' '}
                {w.splitType} workout to compare your real progress over time.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-indigo-950 dark:text-indigo-200">
                    Compared with {comparison.previousWorkout.title} (
                    {formatShortDate(comparison.previousWorkout.date)})
                  </span>
                  <div className="flex flex-wrap gap-3 font-mono tabular-nums">
                    <span
                      className={
                        comparison.durationDelta > 0
                          ? 'text-indigo-700 dark:text-indigo-300'
                          : comparison.durationDelta < 0
                            ? 'text-slate-600 dark:text-slate-400'
                            : 'text-slate-500'
                      }
                    >
                      Time: {comparison.durationDelta >= 0 ? '+' : ''}
                      {comparison.durationDelta}m
                    </span>
                    {(comparison.volumeCurrent > 0 || comparison.volumePrevious > 0) && (
                      <span
                        className={
                          comparison.volumeDelta > 0
                            ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                            : comparison.volumeDelta < 0
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-slate-500'
                        }
                      >
                        Volume: {comparison.volumeDelta >= 0 ? '+' : ''}
                        {comparison.volumeDelta} kg
                      </span>
                    )}
                    <span className="text-slate-600 dark:text-slate-400">
                      Feel: {comparison.ratingDelta >= 0 ? '+' : ''}
                      {comparison.ratingDelta}
                    </span>
                  </div>
                </div>

                {comparison.exercises.length > 0 && (
                  <div className="divide-y divide-indigo-100 dark:divide-indigo-900/40 text-xs">
                    {comparison.exercises.map((row, idx) => (
                      <div
                        key={idx}
                        className="py-1.5 flex flex-wrap items-center justify-between gap-2"
                      >
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {row.name}
                        </span>
                        <div className="font-mono tabular-nums flex items-center gap-3 text-slate-600 dark:text-slate-400">
                          <span>
                            {row.previousSets !== null
                              ? `${row.previousSets}×${row.previousReps}${
                                  row.previousWeightKg !== null ? ` @ ${row.previousWeightKg}kg` : ''
                                }`
                              : 'New'}{' '}
                            → {row.currentSets}×{row.currentReps}
                            {row.currentWeightKg !== null ? ` @ ${row.currentWeightKg}kg` : ''}
                          </span>
                          {row.weightDeltaKg !== null && row.weightDeltaKg !== 0 && (
                            <span
                              className={`font-semibold ${
                                row.weightDeltaKg > 0
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              {row.weightDeltaKg > 0 ? '+' : ''}
                              {row.weightDeltaKg} kg
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {w.exercises.length > 0 && (
          <div className="mt-4">
            <div className="text-xs text-slate-500 dark:text-slate-400 mb-2 tabular-nums">
              Exercises ({exDone}/{w.exercises.length} completed)
            </div>
            <ul className="divide-y divide-slate-100 border-y border-slate-100 dark:divide-slate-800/70 dark:border-slate-800/70">
              {w.exercises.map((ex) => (
                <li
                  key={ex.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => void onToggleExercise(ex.id, !ex.completed)}
                      aria-label={`Toggle ${ex.name}`}
                      className="shrink-0"
                    >
                      {ex.completed ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Circle className="h-4 w-4 text-slate-300 dark:text-slate-600" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setHistoryExerciseName(ex.name)}
                      className={`text-left hover:text-indigo-600 dark:hover:text-indigo-400 truncate ${
                        ex.completed
                          ? 'line-through text-slate-400 dark:text-slate-500'
                          : 'text-slate-800 dark:text-slate-200'
                      }`}
                      title="View exercise history"
                    >
                      {ex.name}
                    </button>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                    <span>
                      {ex.sets} × {ex.reps}
                      {ex.weightKg !== null ? ` · ${ex.weightKg} kg` : ''}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {w.notes && (
          <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">{w.notes}</p>
        )}
      </article>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fitness & gym tracker"
        subtitle="Custom splits, exercise library, real personal records, rest days, and session comparisons."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openNewWorkout({ wentToGym: false })}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <BedDouble className="h-3.5 w-3.5 text-amber-500" />
              <span>Log rest day</span>
            </button>
            <button
              type="button"
              onClick={() => openNewWorkout({ wentToGym: true })}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg lifeos-btn-primary px-3.5 py-2 text-xs font-medium transition-all active:scale-[0.98]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Log workout</span>
            </button>
          </div>
        }
      />

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200/90 bg-white/80 p-1 dark:border-cyan-400/20 dark:bg-[#0e121f]/80 w-fit">
        {(
          [
            { id: 'overview', label: 'Overview', icon: Dumbbell },
            { id: 'history', label: 'History & Compare', icon: History },
            { id: 'library', label: 'Exercises & PRs', icon: Trophy },
            { id: 'splits', label: 'Custom Splits', icon: Layers },
          ] as Array<{ id: FitnessTab; label: string; icon: React.FC<{ className?: string }> }>
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* OVERVIEW TAB */}
      {tab === 'overview' && (
        <div className="space-y-6">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            <div className="lifeos-card p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">This week</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {weekGym.length}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                {totalMinutesWeek} min trained
              </div>
            </div>
            <div className="lifeos-card p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">This month</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {monthStats.gymSessions}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                avg {monthStats.avgDurationMinutes} min / session
              </div>
            </div>
            <div className="lifeos-card p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">Rest days</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {monthStats.restDays}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                {weekRestDays} this week
              </div>
            </div>
            <div className="lifeos-card p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">Logged volume</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {monthStats.totalVolumeKg > 0
                  ? `${Math.round(monthStats.totalVolumeKg).toLocaleString()}`
                  : '—'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                {monthStats.totalVolumeKg > 0 ? 'kg this month' : 'log weights to track'}
              </div>
            </div>
            <div className="lifeos-card p-5 col-span-2 lg:col-span-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">Exercises w/ PRs</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {weightedPrCount}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                {personalRecords.length} total tracked
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* 6-week consistency chart */}
            <section className="lg:col-span-7 lifeos-card p-6">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
                6-week training consistency
              </h2>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weeklyChartData}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={chartTheme.grid}
                      strokeOpacity={0.35}
                      vertical={false}
                    />
                    <XAxis
                      dataKey="label"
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
                      dataKey="sessions"
                      name="Gym sessions"
                      fill="#4f46e5"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={36}
                    />
                    <Bar
                      dataKey="restDays"
                      name="Rest days"
                      fill="#f59e0b"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={24}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Monthly stats & split breakdown */}
            <section className="lg:col-span-5 lifeos-card p-6">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {formatMonthLabel(monthKey)} summary
              </h2>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center rounded-xl bg-slate-50 p-3 dark:bg-slate-950/60 text-xs">
                <div>
                  <div className="font-mono text-base font-semibold text-emerald-700 dark:text-emerald-400">
                    {monthStats.completedSessions}
                  </div>
                  <div className="text-slate-500">Completed</div>
                </div>
                <div>
                  <div className="font-mono text-base font-semibold text-amber-600 dark:text-amber-400">
                    {monthStats.partialSessions}
                  </div>
                  <div className="text-slate-500">Partial</div>
                </div>
                <div>
                  <div className="font-mono text-base font-semibold text-slate-700 dark:text-slate-300">
                    {monthStats.totalMinutes}m
                  </div>
                  <div className="text-slate-500">Total time</div>
                </div>
              </div>

              <div className="mt-4">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                  Split breakdown
                </div>
                {monthStats.splitBreakdown.length === 0 ? (
                  <p className="text-xs text-slate-400 dark:text-slate-500">
                    No gym sessions logged this month yet.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {monthStats.splitBreakdown.map((item) => {
                      const pct = Math.round(
                        (item.count / Math.max(1, monthStats.gymSessions)) * 100,
                      );
                      return (
                        <li key={item.split} className="text-xs">
                          <div className="flex justify-between mb-1">
                            <span className="font-medium text-slate-800 dark:text-slate-200">
                              {item.split}
                            </span>
                            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              {item.count} ({item.minutes}m)
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-indigo-500"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </section>
          </div>

          {/* Recent sessions */}
          <section className="lifeos-card">
            <div className="flex items-center justify-between border-b border-slate-200/80 px-6 py-4 dark:border-slate-800/80">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Recent sessions
              </h2>
              {workouts.length > 3 && (
                <button
                  type="button"
                  onClick={() => setTab('history')}
                  className="text-xs font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
                >
                  View all ({workouts.length})
                </button>
              )}
            </div>
            {workouts.length === 0 ? (
              <EmptyState
                icon={Dumbbell}
                title="No workouts logged yet"
                description="Log your first gym session or rest day. All stats, comparisons, and personal records build directly from your real logs."
                actionLabel="Log first workout"
                onAction={() => openNewWorkout({ wentToGym: true })}
              />
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {workouts.slice(0, 5).map(renderWorkoutCard)}
              </div>
            )}
          </section>
        </div>
      )}

      {/* HISTORY & COMPARE TAB */}
      {tab === 'history' && (
        <section className="lifeos-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-6 py-4 dark:border-slate-800/80">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Workout history & comparisons ({filteredHistory.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
                aria-label="Filter by session type"
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >
                <option value="all">All types</option>
                <option value="gym">Gym sessions</option>
                <option value="rest">Rest days</option>
                <option value="partial">Partial only</option>
              </select>
              <select
                value={splitFilter}
                onChange={(e) => setSplitFilter(e.target.value)}
                aria-label="Filter by split"
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >
                <option value="all">All splits</option>
                {allSplitNames.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredHistory.length === 0 ? (
            <EmptyState
              compact
              icon={History}
              title="No matching sessions"
              description="Try changing the filters or log a new workout or rest day."
            />
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredHistory.map(renderWorkoutCard)}
            </div>
          )}
        </section>
      )}

      {/* EXERCISES & PRs TAB */}
      {tab === 'library' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Personal Records (real data only) */}
          <section className="lg:col-span-5 lifeos-card">
            <div className="border-b border-slate-200/80 px-6 py-4 dark:border-slate-800/80">
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-amber-500" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Personal records
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Computed strictly from your logged gym sessions. No estimates or fabricated values.
              </p>
            </div>

            {personalRecords.length === 0 ? (
              <EmptyState
                compact
                icon={Trophy}
                title="No personal records yet"
                description="Log your first gym session with sets, reps, and weights to start tracking real personal bests."
              />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {personalRecords.map((rec) => (
                  <li key={rec.key} className="px-6 py-3.5">
                    <button
                      type="button"
                      onClick={() => setHistoryExerciseName(rec.name)}
                      className="w-full text-left group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-slate-100 dark:group-hover:text-indigo-400 truncate">
                          {rec.name}
                        </span>
                        <span className="font-mono text-xs text-slate-400 shrink-0">
                          {rec.totalSessions} {rec.totalSessions === 1 ? 'log' : 'logs'}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
                        {rec.maxWeightKg !== null && (
                          <span>
                            Best weight:{' '}
                            <strong className="text-slate-900 dark:text-slate-100">
                              {rec.maxWeightKg} kg
                            </strong>{' '}
                            ({rec.maxWeightSetsReps}, {formatShortDate(rec.maxWeightDate!)})
                          </span>
                        )}
                        {rec.bestVolumeKg !== null && (
                          <span>Vol: {Math.round(rec.bestVolumeKg)} kg</span>
                        )}
                        {rec.maxWeightKg === null && rec.bestReps !== null && (
                          <span>
                            Best reps:{' '}
                            <strong className="text-slate-900 dark:text-slate-100">
                              {rec.bestReps}
                            </strong>{' '}
                            ({formatShortDate(rec.bestRepsDate!)})
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Exercise Library */}
          <section className="lg:col-span-7 lifeos-card">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-6 py-4 dark:border-slate-800/80">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Exercise library ({exerciseLibrary.length})
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Save your go-to movements for quick logging and exercise swaps.
                </p>
              </div>
              <button
                type="button"
                onClick={openNewLib}
                className="inline-flex items-center gap-1 rounded-lg lifeos-btn-primary px-3 py-1.5 text-xs font-medium"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add exercise</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-6 py-3 dark:border-slate-800/70">
              <div className="relative flex-1 min-w-[160px]">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={libSearch}
                  onChange={(e) => setLibSearch(e.target.value)}
                  placeholder="Search exercises..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <select
                value={libMuscleFilter}
                onChange={(e) => setLibMuscleFilter(e.target.value)}
                aria-label="Filter by muscle group"
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >
                <option value="all">All muscles</option>
                {MUSCLE_GROUPS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            {filteredLibrary.length === 0 ? (
              <EmptyState
                compact
                icon={Dumbbell}
                title={exerciseLibrary.length === 0 ? 'Your library is empty' : 'No matches found'}
                description="Add your preferred exercises with muscle group, equipment, and default sets/reps."
                actionLabel={exerciseLibrary.length === 0 ? 'Add first exercise' : undefined}
                onAction={exerciseLibrary.length === 0 ? openNewLib : undefined}
              />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredLibrary.map((item) => (
                  <li
                    key={item.id}
                    className="px-6 py-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => setHistoryExerciseName(item.name)}
                        className="text-sm font-semibold text-slate-900 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-indigo-400 text-left"
                      >
                        {item.name}
                      </button>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {item.muscleGroup} · {item.equipment} ·{' '}
                        <span className="font-mono">
                          {item.defaultSets} × {item.defaultReps}
                        </span>
                      </div>
                      {item.notes && (
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {item.notes}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setHistoryExerciseName(item.name)}
                        title="View history"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800"
                      >
                        <History className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditLib(item)}
                        title="Edit exercise"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteLibTarget(item)}
                        title="Delete exercise"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* CUSTOM SPLITS TAB */}
      {tab === 'splits' && (
        <div className="space-y-6">
          <section className="lifeos-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Custom workout splits ({workoutSplits.length})
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Build reusable routines (e.g., Upper A, Lower B, Conditioning). Weights stay blank until you log them.
                </p>
              </div>
              <button
                type="button"
                onClick={openNewSplit}
                className="inline-flex items-center gap-1 rounded-lg lifeos-btn-primary px-3.5 py-2 text-xs font-medium"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New split</span>
              </button>
            </div>

            {workoutSplits.length === 0 ? (
              <EmptyState
                compact
                icon={Layers}
                title="No custom splits yet"
                description="Create your own training split with template exercises to start sessions in one click."
                actionLabel="Create custom split"
                onAction={openNewSplit}
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {workoutSplits.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-950/50 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {s.name}
                          </h3>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            Target: {s.targetDaysPerWeek}×/week · {s.templateExercises.length}{' '}
                            {s.templateExercises.length === 1 ? 'exercise' : 'exercises'}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditSplit(s)}
                            aria-label={`Edit ${s.name}`}
                            className="rounded-md p-1 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 dark:hover:bg-slate-800"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteSplitTarget(s)}
                            aria-label={`Delete ${s.name}`}
                            className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      {s.description && (
                        <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
                          {s.description}
                        </p>
                      )}
                      {s.templateExercises.length > 0 && (
                        <ul className="mt-2.5 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                          {s.templateExercises.map((ex, i) => (
                            <li key={i} className="flex justify-between gap-2">
                              <span className="truncate">{ex.name}</span>
                              <span className="font-mono text-slate-500 shrink-0">
                                {ex.sets} × {ex.reps}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        openNewWorkout({
                          split: s.name,
                          wentToGym: true,
                          exercises: s.templateExercises.map((t) => ({
                            name: t.name,
                            sets: String(t.sets),
                            reps: t.reps,
                            weightKg: '',
                            completed: false,
                            notes: '',
                          })),
                        })
                      }
                      className="w-full rounded-lg border border-indigo-200 bg-white py-2 text-xs font-medium text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-300"
                    >
                      Log {s.name} session
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="lifeos-card p-6">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
              Built-in splits
            </h2>
            <div className="flex flex-wrap gap-2">
              {WORKOUT_SPLITS.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => openNewWorkout({ split: name, wentToGym: true })}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
                >
                  + Log {name}
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Modals */}
      <WorkoutModal
        open={modalOpen}
        today={today}
        editing={editing}
        allWorkouts={workouts}
        customSplits={workoutSplits}
        exerciseLibrary={exerciseLibrary}
        initialSplit={modalInitialSplit}
        initialWentToGym={modalInitialGym}
        initialExercises={modalInitialExercises}
        busy={busy}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveWorkout}
      />

      <ExerciseHistoryModal
        exerciseName={historyExerciseName}
        workouts={workouts}
        isDark={isDark}
        onClose={() => setHistoryExerciseName(null)}
      />

      {/* Library Item Modal */}
      {libModalOpen && (
        <div
          className="animate-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) setLibModalOpen(false);
          }}
        >
          <div className="animate-modal-surface w-full max-w-md rounded-xl lifeos-card-cyan shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {editingLib ? 'Edit exercise' : 'Add exercise to library'}
              </h2>
              <button
                type="button"
                onClick={() => setLibModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveLibraryItem} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Exercise name *
                </label>
                <input
                  type="text"
                  required
                  value={libName}
                  onChange={(e) => setLibName(e.target.value)}
                  placeholder="e.g., Incline Dumbbell Press"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Muscle group
                  </label>
                  <select
                    value={libMuscle}
                    onChange={(e) => setLibMuscle(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {MUSCLE_GROUPS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Equipment
                  </label>
                  <select
                    value={libEquipment}
                    onChange={(e) => setLibEquipment(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {EQUIPMENT_TYPES.map((eq) => (
                      <option key={eq} value={eq}>
                        {eq}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Default sets
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={libSets}
                    onChange={(e) => setLibSets(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Default reps
                  </label>
                  <input
                    type="text"
                    value={libReps}
                    onChange={(e) => setLibReps(e.target.value)}
                    placeholder="e.g., 8-10"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Notes (optional)
                </label>
                <textarea
                  rows={2}
                  value={libNotes}
                  onChange={(e) => setLibNotes(e.target.value)}
                  placeholder="Personal cues or equipment settings"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setLibModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg lifeos-btn-primary px-4 py-2 text-xs font-medium disabled:opacity-50"
                >
                  {busy ? 'Saving...' : editingLib ? 'Save changes' : 'Add exercise'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Custom Split Modal */}
      {splitModalOpen && (
        <div
          className="animate-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) setSplitModalOpen(false);
          }}
        >
          <div className="animate-modal-surface w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl lifeos-card-cyan shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {editingSplit ? 'Edit custom split' : 'Create custom split'}
              </h2>
              <button
                type="button"
                onClick={() => setSplitModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveSplit} className="p-6 space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Split name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={splitName}
                    onChange={(e) => setSplitName(e.target.value)}
                    placeholder="e.g., Upper Body A"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Days / week
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={7}
                    value={splitTargetDays}
                    onChange={(e) => setSplitTargetDays(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Description (optional)
                </label>
                <input
                  type="text"
                  value={splitDesc}
                  onChange={(e) => setSplitDesc(e.target.value)}
                  placeholder="e.g., Strength-focused upper body session"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Template exercises
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setSplitExercises((prev) => [...prev, { name: '', sets: 3, reps: '10' }])
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add
                  </button>
                </div>
                <div className="space-y-2">
                  {splitExercises.map((ex, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={ex.name}
                        onChange={(e) =>
                          setSplitExercises((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, name: e.target.value } : row,
                            ),
                          )
                        }
                        placeholder="Exercise name"
                        className="col-span-6 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={ex.sets}
                        onChange={(e) =>
                          setSplitExercises((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, sets: Number(e.target.value) || 3 } : row,
                            ),
                          )
                        }
                        className="col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm font-mono text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                      <input
                        type="text"
                        value={ex.reps}
                        onChange={(e) =>
                          setSplitExercises((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, reps: e.target.value } : row,
                            ),
                          )
                        }
                        placeholder="Reps"
                        className="col-span-3 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm font-mono text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setSplitExercises((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="col-span-1 flex justify-center text-slate-400 hover:text-rose-600"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setSplitModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg lifeos-btn-primary px-4 py-2 text-xs font-medium disabled:opacity-50"
                >
                  {busy ? 'Saving...' : editingSplit ? 'Save split' : 'Create split'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete workout"
        description={`Delete "${deleteTarget?.title ?? ''}" and its logged exercises?`}
        confirmLabel="Delete"
        destructive
        loading={busy}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setBusy(true);
          try {
            await onDeleteWorkout(deleteTarget.id);
            setDeleteTarget(null);
          } finally {
            setBusy(false);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmModal
        open={Boolean(deleteLibTarget)}
        title="Remove from library"
        description={`Remove "${deleteLibTarget?.name ?? ''}" from your exercise library? Past workout logs stay intact.`}
        confirmLabel="Remove"
        destructive
        loading={busy}
        onConfirm={async () => {
          if (!deleteLibTarget) return;
          setBusy(true);
          try {
            await onDeleteLibraryItem(deleteLibTarget.id);
            setDeleteLibTarget(null);
          } finally {
            setBusy(false);
          }
        }}
        onCancel={() => setDeleteLibTarget(null)}
      />

      <ConfirmModal
        open={Boolean(deleteSplitTarget)}
        title="Delete custom split"
        description={`Delete split "${deleteSplitTarget?.name ?? ''}"? Previous workouts using this split remain saved.`}
        confirmLabel="Delete"
        destructive
        loading={busy}
        onConfirm={async () => {
          if (!deleteSplitTarget) return;
          setBusy(true);
          try {
            await onDeleteSplit(deleteSplitTarget.id);
            setDeleteSplitTarget(null);
          } finally {
            setBusy(false);
          }
        }}
        onCancel={() => setDeleteSplitTarget(null)}
      />
    </div>
  );
}
