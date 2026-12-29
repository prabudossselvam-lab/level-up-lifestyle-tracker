import type { Exercise, Workout } from '../shared/types.ts';
import { addDays, getMonthBounds, getWeekBounds } from '../shared/date.ts';

export function normalizeExerciseName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Extracts the first positive integer rep count (e.g., "10" -> 10, "8-10" -> 8, "AMRAP" -> null).
 * Never guesses a number for non-numeric prescriptions.
 */
export function parseRepNumber(reps: string): number | null {
  const match = reps.match(/\d+/);
  if (!match) return null;
  const val = Number.parseInt(match[0], 10);
  return Number.isFinite(val) && val > 0 ? val : null;
}

export function computeExerciseVolume(ex: Pick<Exercise, 'sets' | 'reps' | 'weightKg'>): number | null {
  if (ex.weightKg === null || ex.weightKg <= 0) return null;
  const repNum = parseRepNumber(ex.reps);
  if (repNum === null || ex.sets <= 0) return null;
  return Math.round(ex.sets * repNum * ex.weightKg * 100) / 100;
}

export function computeWorkoutVolume(workout: Pick<Workout, 'wentToGym' | 'exercises'>): number {
  if (!workout.wentToGym) return 0;
  let total = 0;
  for (const ex of workout.exercises) {
    const vol = computeExerciseVolume(ex);
    if (vol !== null) total += vol;
  }
  return Math.round(total);
}

export interface ExerciseHistoryEntry {
  workoutId: number;
  date: string;
  workoutTitle: string;
  splitType: string;
  sets: number;
  reps: string;
  weightKg: number | null;
  volumeKg: number | null;
  completed: boolean;
  notes: string;
}

export function getExerciseHistory(
  workouts: Workout[],
  exerciseName: string,
): ExerciseHistoryEntry[] {
  const key = normalizeExerciseName(exerciseName);
  if (!key) return [];
  const entries: ExerciseHistoryEntry[] = [];
  const ordered = [...workouts]
    .filter((w) => w.wentToGym)
    .sort((a, b) => (a.date !== b.date ? b.date.localeCompare(a.date) : b.id - a.id));

  for (const w of ordered) {
    for (const ex of w.exercises) {
      if (normalizeExerciseName(ex.name) === key) {
        entries.push({
          workoutId: w.id,
          date: w.date,
          workoutTitle: w.title,
          splitType: w.splitType,
          sets: ex.sets,
          reps: ex.reps,
          weightKg: ex.weightKg,
          volumeKg: computeExerciseVolume(ex),
          completed: ex.completed,
          notes: ex.notes,
        });
      }
    }
  }
  return entries;
}

export interface PersonalRecord {
  key: string;
  name: string;
  maxWeightKg: number | null;
  maxWeightDate: string | null;
  maxWeightSetsReps: string | null;
  bestVolumeKg: number | null;
  bestVolumeDate: string | null;
  bestReps: number | null;
  bestRepsDate: string | null;
  totalSessions: number;
  lastPerformedDate: string;
}

/**
 * Derives personal records strictly from real logged gym sessions.
 * Never fabricates weights, reps, or records.
 */
export function computePersonalRecords(workouts: Workout[]): PersonalRecord[] {
  const byKey = new Map<string, PersonalRecord>();
  const sessionSeen = new Map<string, Set<number>>();

  const gymWorkouts = [...workouts]
    .filter((w) => w.wentToGym)
    .sort((a, b) => (a.date !== b.date ? a.date.localeCompare(b.date) : a.id - b.id));

  for (const w of gymWorkouts) {
    for (const ex of w.exercises) {
      const key = normalizeExerciseName(ex.name);
      if (!key) continue;

      let rec = byKey.get(key);
      if (!rec) {
        rec = {
          key,
          name: ex.name.trim(),
          maxWeightKg: null,
          maxWeightDate: null,
          maxWeightSetsReps: null,
          bestVolumeKg: null,
          bestVolumeDate: null,
          bestReps: null,
          bestRepsDate: null,
          totalSessions: 0,
          lastPerformedDate: w.date,
        };
        byKey.set(key, rec);
        sessionSeen.set(key, new Set());
      }

      const seen = sessionSeen.get(key)!;
      if (!seen.has(w.id)) {
        seen.add(w.id);
        rec.totalSessions += 1;
      }
      if (w.date >= rec.lastPerformedDate) {
        rec.lastPerformedDate = w.date;
        rec.name = ex.name.trim();
      }

      if (ex.weightKg !== null && ex.weightKg > 0) {
        if (rec.maxWeightKg === null || ex.weightKg > rec.maxWeightKg) {
          rec.maxWeightKg = ex.weightKg;
          rec.maxWeightDate = w.date;
          rec.maxWeightSetsReps = `${ex.sets}×${ex.reps}`;
        }
      }

      const vol = computeExerciseVolume(ex);
      if (vol !== null && (rec.bestVolumeKg === null || vol > rec.bestVolumeKg)) {
        rec.bestVolumeKg = vol;
        rec.bestVolumeDate = w.date;
      }

      const repNum = parseRepNumber(ex.reps);
      if (repNum !== null && (rec.bestReps === null || repNum > rec.bestReps)) {
        rec.bestReps = repNum;
        rec.bestRepsDate = w.date;
      }
    }
  }

  return Array.from(byKey.values()).sort((a, b) =>
    b.lastPerformedDate.localeCompare(a.lastPerformedDate) || a.name.localeCompare(b.name),
  );
}

export interface ExerciseComparisonRow {
  name: string;
  currentSets: number;
  currentReps: string;
  currentWeightKg: number | null;
  currentVolumeKg: number | null;
  previousSets: number | null;
  previousReps: string | null;
  previousWeightKg: number | null;
  previousVolumeKg: number | null;
  weightDeltaKg: number | null;
  volumeDeltaKg: number | null;
}

export interface WorkoutComparison {
  previousWorkout: Workout;
  durationDelta: number;
  volumeCurrent: number;
  volumePrevious: number;
  volumeDelta: number;
  ratingDelta: number;
  completedCurrent: number;
  completedPrevious: number;
  exercises: ExerciseComparisonRow[];
}

export function compareWorkoutWithPrevious(
  workout: Workout,
  allWorkouts: Workout[],
): WorkoutComparison | null {
  if (!workout.wentToGym) return null;
  const splitKey = workout.splitType.trim().toLowerCase();

  const previousWorkout =
    [...allWorkouts]
      .filter(
        (w) =>
          w.id !== workout.id &&
          w.wentToGym &&
          w.splitType.trim().toLowerCase() === splitKey &&
          (w.date < workout.date || (w.date === workout.date && w.id < workout.id)),
      )
      .sort((a, b) => (a.date !== b.date ? b.date.localeCompare(a.date) : b.id - a.id))[0] ??
    null;

  if (!previousWorkout) return null;

  const prevByEx = new Map<string, Exercise>();
  for (const ex of previousWorkout.exercises) {
    const key = normalizeExerciseName(ex.name);
    if (!prevByEx.has(key)) prevByEx.set(key, ex);
  }

  const volumeCurrent = computeWorkoutVolume(workout);
  const volumePrevious = computeWorkoutVolume(previousWorkout);

  const exercises: ExerciseComparisonRow[] = workout.exercises.map((curr) => {
    const prev = prevByEx.get(normalizeExerciseName(curr.name)) ?? null;
    const currVol = computeExerciseVolume(curr);
    const prevVol = prev ? computeExerciseVolume(prev) : null;
    const weightDeltaKg =
      curr.weightKg !== null && prev?.weightKg !== null && prev?.weightKg !== undefined
        ? Math.round((curr.weightKg - prev.weightKg) * 100) / 100
        : null;
    const volumeDeltaKg =
      currVol !== null && prevVol !== null ? Math.round((currVol - prevVol) * 100) / 100 : null;

    return {
      name: curr.name,
      currentSets: curr.sets,
      currentReps: curr.reps,
      currentWeightKg: curr.weightKg,
      currentVolumeKg: currVol,
      previousSets: prev?.sets ?? null,
      previousReps: prev?.reps ?? null,
      previousWeightKg: prev?.weightKg ?? null,
      previousVolumeKg: prevVol,
      weightDeltaKg,
      volumeDeltaKg,
    };
  });

  return {
    previousWorkout,
    durationDelta: workout.durationMinutes - previousWorkout.durationMinutes,
    volumeCurrent,
    volumePrevious,
    volumeDelta: volumeCurrent - volumePrevious,
    ratingDelta: workout.performanceRating - previousWorkout.performanceRating,
    completedCurrent: workout.exercises.filter((e) => e.completed).length,
    completedPrevious: previousWorkout.exercises.filter((e) => e.completed).length,
    exercises,
  };
}

export function getPreviousExerciseReference(
  exerciseName: string,
  beforeDate: string,
  allWorkouts: Workout[],
  excludeWorkoutId?: number,
): ExerciseHistoryEntry | null {
  const key = normalizeExerciseName(exerciseName);
  if (!key) return null;
  const candidates = getExerciseHistory(allWorkouts, key).filter(
    (e) => e.workoutId !== excludeWorkoutId && e.date <= beforeDate,
  );
  return candidates[0] ?? null;
}

export interface MonthlyWorkoutStats {
  monthKey: string;
  gymSessions: number;
  restDays: number;
  completedSessions: number;
  partialSessions: number;
  totalMinutes: number;
  avgDurationMinutes: number;
  totalVolumeKg: number;
  splitBreakdown: Array<{ split: string; count: number; minutes: number }>;
}

export function computeMonthlyWorkoutStats(
  workouts: Workout[],
  monthKey: string,
): MonthlyWorkoutStats {
  const { start, end } = getMonthBounds(monthKey);
  const inMonth = workouts.filter((w) => w.date >= start && w.date <= end);
  const gym = inMonth.filter((w) => w.wentToGym);
  const restDays = inMonth.filter((w) => !w.wentToGym).length;
  const totalMinutes = gym.reduce((sum, w) => sum + (w.durationMinutes || 0), 0);
  const totalVolumeKg = gym.reduce((sum, w) => sum + computeWorkoutVolume(w), 0);

  const bySplit = new Map<string, { count: number; minutes: number }>();
  for (const w of gym) {
    const entry = bySplit.get(w.splitType) ?? { count: 0, minutes: 0 };
    entry.count += 1;
    entry.minutes += w.durationMinutes || 0;
    bySplit.set(w.splitType, entry);
  }
  const splitBreakdown = Array.from(bySplit.entries())
    .map(([split, val]) => ({ split, ...val }))
    .sort((a, b) => b.count - a.count || a.split.localeCompare(b.split));

  return {
    monthKey,
    gymSessions: gym.length,
    restDays,
    completedSessions: gym.filter((w) => w.completionStatus === 'completed').length,
    partialSessions: gym.filter((w) => w.completionStatus === 'partial').length,
    totalMinutes,
    avgDurationMinutes: gym.length > 0 ? Math.round(totalMinutes / gym.length) : 0,
    totalVolumeKg,
    splitBreakdown,
  };
}

export function computeWeeklyConsistencyData(
  workouts: Workout[],
  today: string,
  weekStartDay: number,
  weeksCount = 6,
) {
  return Array.from({ length: weeksCount }, (_, idx) => {
    const ref = addDays(today, (idx - (weeksCount - 1)) * 7);
    const wb = getWeekBounds(ref, weekStartDay);
    const daySet = new Set(wb.days);
    const weekGym = workouts.filter((w) => daySet.has(w.date) && w.wentToGym);
    const weekRest = workouts.filter((w) => daySet.has(w.date) && !w.wentToGym).length;
    return {
      start: wb.start,
      sessions: weekGym.length,
      restDays: weekRest,
      minutes: weekGym.reduce((s, w) => s + (w.durationMinutes || 0), 0),
    };
  });
}
