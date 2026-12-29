import type { Priority, Task } from '../shared/types.ts';

export const DEFAULT_TASK_DURATION_MIN = 30;
export const SCHEDULE_BUFFER_MIN = 10;

export function timeToMinutes(hhmm: string): number | null {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(':').map((n) => Number.parseInt(n, 10));
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatMinutesLabel(minutes: number): string {
  const abs = Math.abs(Math.round(minutes));
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function getTaskDurationMinutes(task: Pick<Task, 'estimatedMinutes'>): {
  minutes: number;
  isDefault: boolean;
} {
  if (typeof task.estimatedMinutes === 'number' && task.estimatedMinutes > 0) {
    return { minutes: task.estimatedMinutes, isDefault: false };
  }
  return { minutes: DEFAULT_TASK_DURATION_MIN, isDefault: true };
}

export interface ScheduleOverlap {
  taskA: Task;
  taskB: Task;
  overlapMinutes: number;
  windowStart: string;
  windowEnd: string;
}

export function detectScheduleOverlaps(tasks: Task[]): {
  overlaps: ScheduleOverlap[];
  conflictingTaskIds: Set<number>;
} {
  const scheduled = tasks
    .filter((t) => t.status !== 'skipped' && t.status !== 'missed' && Boolean(t.plannedTime))
    .map((task) => {
      const start = timeToMinutes(task.plannedTime!);
      if (start === null) return null;
      const dur = getTaskDurationMinutes(task).minutes;
      return { task, start, end: start + dur };
    })
    .filter((item): item is { task: Task; start: number; end: number } => item !== null)
    .sort((a, b) => a.start - b.start || a.task.id - b.task.id);

  const overlaps: ScheduleOverlap[] = [];
  const conflictingTaskIds = new Set<number>();

  for (let i = 0; i < scheduled.length; i++) {
    for (let j = i + 1; j < scheduled.length; j++) {
      const a = scheduled[i];
      const b = scheduled[j];
      if (b.start >= a.end) break;
      const overlapStart = Math.max(a.start, b.start);
      const overlapEnd = Math.min(a.end, b.end);
      const overlapMinutes = overlapEnd - overlapStart;
      if (overlapMinutes > 0) {
        overlaps.push({
          taskA: a.task,
          taskB: b.task,
          overlapMinutes,
          windowStart: minutesToTime(overlapStart),
          windowEnd: minutesToTime(overlapEnd),
        });
        conflictingTaskIds.add(a.task.id);
        conflictingTaskIds.add(b.task.id);
      }
    }
  }

  return { overlaps, conflictingTaskIds };
}

export interface ScheduleSuggestion {
  task: Task;
  currentTime: string | null;
  suggestedTime: string;
  endTime: string;
  durationMinutes: number;
  changed: boolean;
  fitsInWindow: boolean;
  isFocus: boolean;
  reason: string;
}

const PRIORITY_RANK: Record<Priority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

function roundUpToFive(min: number): number {
  return Math.ceil(min / 5) * 5;
}

/**
 * Generates a balanced, non-overlapping schedule proposal without modifying any task.
 * Orders by Today's Focus first, then High -> Medium -> Low priority, then earlier deadline,
 * placing short breathing buffers between blocks so the day stays realistic.
 */
export function suggestBalancedSchedule(params: {
  tasks: Task[];
  availableStart: string;
  availableEnd: string;
  focusTaskIds: number[];
  bufferMinutes?: number;
}): {
  suggestions: ScheduleSuggestion[];
  totalPlannedMinutes: number;
  availableMinutes: number;
  overflowMinutes: number;
  overflowCount: number;
  changesCount: number;
} {
  const {
    tasks,
    availableStart,
    availableEnd,
    focusTaskIds,
    bufferMinutes = SCHEDULE_BUFFER_MIN,
  } = params;

  const startMin = timeToMinutes(availableStart) ?? 8 * 60;
  const endMin = Math.max(startMin + 30, timeToMinutes(availableEnd) ?? 20 * 60);
  const availableMinutes = endMin - startMin;
  const focusSet = new Set(focusTaskIds);

  const pendingTasks = tasks.filter((t) => t.status === 'pending');

  const sorted = [...pendingTasks].sort((a, b) => {
    const af = focusSet.has(a.id) ? 0 : 1;
    const bf = focusSet.has(b.id) ? 0 : 1;
    if (af !== bf) return af - bf;
    if (af === 0 && bf === 0) {
      return focusTaskIds.indexOf(a.id) - focusTaskIds.indexOf(b.id);
    }
    const pr = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (pr !== 0) return pr;
    const da = a.deadlineTime ? (timeToMinutes(a.deadlineTime) ?? 9999) : 9999;
    const db = b.deadlineTime ? (timeToMinutes(b.deadlineTime) ?? 9999) : 9999;
    if (da !== db) return da - db;
    const ta = a.plannedTime ? (timeToMinutes(a.plannedTime) ?? 9999) : 9999;
    const tb = b.plannedTime ? (timeToMinutes(b.plannedTime) ?? 9999) : 9999;
    if (ta !== tb) return ta - tb;
    return a.id - b.id;
  });

  // Also account for time already spent on completed tasks scheduled inside this window
  let cursor = startMin;
  let totalPlannedMinutes = 0;
  let overflowCount = 0;
  const suggestions: ScheduleSuggestion[] = [];

  for (const task of sorted) {
    const { minutes: duration } = getTaskDurationMinutes(task);
    totalPlannedMinutes += duration;

    const slotStart = roundUpToFive(cursor);
    const slotEnd = slotStart + duration;
    const fitsInWindow = slotEnd <= endMin;
    if (!fitsInWindow) overflowCount += 1;

    const isFocus = focusSet.has(task.id);
    const suggestedTime = minutesToTime(Math.min(slotStart, 23 * 60 + 55));
    const endTime = minutesToTime(Math.min(slotEnd, 23 * 60 + 59));
    const changed = task.plannedTime !== suggestedTime;

    let reason = 'Fits balanced priority flow';
    if (isFocus) {
      reason = `Top ${focusTaskIds.indexOf(task.id) + 1} Focus priority — placed early for peak energy`;
    } else if (task.priority === 'high') {
      reason = 'High priority — scheduled ahead of lower-impact work';
    } else if (task.deadlineTime) {
      reason = `Scheduled before ${task.deadlineTime} deadline`;
    } else if (!task.plannedTime) {
      reason = 'Unscheduled task placed into open slot';
    } else if (changed) {
      reason = 'Adjusted to remove overlap and add breathing room';
    } else {
      reason = 'Already well positioned';
    }

    if (!fitsInWindow) {
      reason = 'Exceeds available window — consider moving to tomorrow';
    }

    suggestions.push({
      task,
      currentTime: task.plannedTime,
      suggestedTime,
      endTime,
      durationMinutes: duration,
      changed,
      fitsInWindow,
      isFocus,
      reason,
    });

    cursor = slotEnd + (isFocus || task.priority === 'high' ? Math.max(bufferMinutes, 10) : bufferMinutes);
  }

  const overflowMinutes = Math.max(0, totalPlannedMinutes - availableMinutes);
  const changesCount = suggestions.filter((s) => s.changed && s.fitsInWindow).length;

  return {
    suggestions,
    totalPlannedMinutes,
    availableMinutes,
    overflowMinutes,
    overflowCount,
    changesCount,
  };
}

export interface TimeComparisonRow {
  task: Task;
  estimatedMinutes: number;
  actualMinutes: number;
  deltaMinutes: number; // actual - estimated (+ over, - under)
}

export interface TimeComparisonSummary {
  rows: TimeComparisonRow[];
  totalEstimated: number;
  totalActual: number;
  totalDelta: number;
  avgAccuracyPct: number | null;
  unloggedCompletedCount: number;
}

export function compareEstimatedVsActual(tasks: Task[]): TimeComparisonSummary {
  const rows: TimeComparisonRow[] = [];
  let totalEstimated = 0;
  let totalActual = 0;
  let unloggedCompletedCount = 0;

  for (const task of tasks) {
    if (
      typeof task.estimatedMinutes === 'number' &&
      task.estimatedMinutes > 0 &&
      typeof task.actualMinutes === 'number' &&
      task.actualMinutes > 0
    ) {
      const deltaMinutes = task.actualMinutes - task.estimatedMinutes;
      rows.push({
        task,
        estimatedMinutes: task.estimatedMinutes,
        actualMinutes: task.actualMinutes,
        deltaMinutes,
      });
      totalEstimated += task.estimatedMinutes;
      totalActual += task.actualMinutes;
    } else if (task.status === 'completed' && !task.actualMinutes) {
      unloggedCompletedCount += 1;
    }
  }

  const totalDelta = totalActual - totalEstimated;
  let avgAccuracyPct: number | null = null;
  if (rows.length > 0) {
    const scores = rows.map((r) => {
      const ratio = Math.abs(r.actualMinutes - r.estimatedMinutes) / Math.max(1, r.estimatedMinutes);
      return Math.max(0, Math.round((1 - ratio) * 100));
    });
    avgAccuracyPct = Math.round(scores.reduce((s, v) => s + v, 0) / scores.length);
  }

  return {
    rows,
    totalEstimated,
    totalActual,
    totalDelta,
    avgAccuracyPct,
    unloggedCompletedCount,
  };
}

export interface FocusEvaluation {
  selectedTasks: Task[];
  completedCount: number;
  pendingCount: number;
  missedOrSkippedCount: number;
  totalSelected: number;
  completionPct: number;
  verdict: string;
  tone: 'positive' | 'neutral' | 'attention';
}

export function evaluateFocusTasks(focusTaskIds: number[], allTasks: Task[]): FocusEvaluation {
  const taskMap = new Map<number, Task>(allTasks.map((t) => [t.id, t]));
  const selectedTasks: Task[] = [];
  for (const id of focusTaskIds) {
    const found = taskMap.get(id);
    if (found && !selectedTasks.some((t) => t.id === found.id)) {
      selectedTasks.push(found);
    }
  }

  const completedCount = selectedTasks.filter((t) => t.status === 'completed').length;
  const pendingCount = selectedTasks.filter((t) => t.status === 'pending').length;
  const missedOrSkippedCount = selectedTasks.filter(
    (t) => t.status === 'missed' || t.status === 'skipped',
  ).length;
  const totalSelected = selectedTasks.length;
  const completionPct =
    totalSelected > 0 ? Math.round((completedCount / totalSelected) * 100) : 0;

  let verdict = 'Select up to 3 top priorities to track your day clearly.';
  let tone: FocusEvaluation['tone'] = 'neutral';

  if (totalSelected > 0) {
    if (completedCount === totalSelected) {
      verdict =
        totalSelected === 3
          ? 'All 3 Today\'s Focus priorities completed. Strong execution.'
          : `All ${totalSelected} selected focus priorities completed.`;
      tone = 'positive';
    } else if (completedCount >= 2) {
      verdict = `${completedCount} of ${totalSelected} focus priorities done — solid progress. Decide whether to finish or consciously move the rest.`;
      tone = 'positive';
    } else if (completedCount === 1) {
      verdict = `1 of ${totalSelected} focus priorities completed. Review what blocked the remaining ${totalSelected - 1}.`;
      tone = 'attention';
    } else if (missedOrSkippedCount > 0 && pendingCount === 0) {
      verdict = `None of your ${totalSelected} focus priorities were completed today. Adjust tomorrow's load to match your time.`;
      tone = 'attention';
    } else {
      verdict = `0 of ${totalSelected} focus priorities completed so far. Start with your highest-impact task first.`;
      tone = 'neutral';
    }
  }

  return {
    selectedTasks,
    completedCount,
    pendingCount,
    missedOrSkippedCount,
    totalSelected,
    completionPct,
    verdict,
    tone,
  };
}
