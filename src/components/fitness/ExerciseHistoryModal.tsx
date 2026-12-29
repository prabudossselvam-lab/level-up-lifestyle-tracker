import React from 'react';
import { CheckCircle2, Circle, History, X } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Workout } from '../../shared/types.ts';
import { formatShortDate } from '../../shared/date.ts';
import { getExerciseHistory } from '../../lib/fitness.ts';
import { getChartTheme } from '../ui/Surface.tsx';

interface ExerciseHistoryModalProps {
  exerciseName: string | null;
  workouts: Workout[];
  isDark: boolean;
  onClose: () => void;
}

export function ExerciseHistoryModal({
  exerciseName,
  workouts,
  isDark,
  onClose,
}: ExerciseHistoryModalProps) {
  const chartTheme = getChartTheme(isDark);

  React.useEffect(() => {
    if (!exerciseName) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [exerciseName, onClose]);

  if (!exerciseName) return null;

  const history = getExerciseHistory(workouts, exerciseName);
  const weightedSeries = [...history]
    .reverse()
    .filter((e) => e.weightKg !== null && e.weightKg > 0)
    .map((e) => ({
      date: formatShortDate(e.date),
      weightKg: e.weightKg,
      volumeKg: e.volumeKg ?? 0,
    }));

  const maxWeight = history.reduce<number | null>(
    (best, e) =>
      e.weightKg !== null && e.weightKg > 0 && (best === null || e.weightKg > best)
        ? e.weightKg
        : best,
    null,
  );
  const bestVolume = history.reduce<number | null>(
    (best, e) =>
      e.volumeKg !== null && e.volumeKg > 0 && (best === null || e.volumeKg > best)
        ? e.volumeKg
        : best,
    null,
  );

  return (
    <div
      className="animate-modal-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-surface w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-t-2xl sm:rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 min-w-0">
            <History className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
              {exerciseName} — History
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close history"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-3 gap-3 rounded-xl bg-slate-50 p-3.5 text-center dark:bg-slate-950/70">
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Logged sessions</div>
              <div className="mt-0.5 font-mono text-lg font-semibold text-slate-900 dark:text-slate-100">
                {history.length}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Best weight</div>
              <div className="mt-0.5 font-mono text-lg font-semibold text-slate-900 dark:text-slate-100">
                {maxWeight !== null ? `${maxWeight} kg` : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Best volume</div>
              <div className="mt-0.5 font-mono text-lg font-semibold text-slate-900 dark:text-slate-100">
                {bestVolume !== null ? `${Math.round(bestVolume)} kg` : '—'}
              </div>
            </div>
          </div>

          {weightedSeries.length >= 2 && (
            <div>
              <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
                Logged weight progression (kg)
              </h3>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={weightedSeries}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={chartTheme.grid}
                      strokeOpacity={0.35}
                      vertical={false}
                    />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 11, fill: chartTheme.tick }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: chartTheme.tick }}
                      axisLine={false}
                      tickLine={false}
                      domain={['dataMin - 2', 'dataMax + 2']}
                    />
                    <Tooltip contentStyle={chartTheme.tooltip} />
                    <Line
                      type="monotone"
                      dataKey="weightKg"
                      name="Weight (kg)"
                      stroke="#4f46e5"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {history.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
              No logged history for this exercise yet. Once you include it in a gym session, entries appear here automatically.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 border-y border-slate-100 dark:divide-slate-800/80 dark:border-slate-800/80">
              {history.map((entry, idx) => (
                <li
                  key={`${entry.workoutId}-${idx}`}
                  className="py-3 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-slate-100">
                      {entry.completed ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : (
                        <Circle className="h-3.5 w-3.5 text-slate-300 dark:text-slate-600 shrink-0" />
                      )}
                      <span className="truncate">{entry.workoutTitle}</span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {formatShortDate(entry.date)} · {entry.splitType}
                      {entry.notes ? ` · ${entry.notes}` : ''}
                    </div>
                  </div>
                  <div className="font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300 shrink-0">
                    {entry.sets} × {entry.reps}
                    {entry.weightKg !== null ? ` · ${entry.weightKg} kg` : ''}
                    {entry.volumeKg !== null ? ` (${Math.round(entry.volumeKg)} kg vol)` : ''}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
