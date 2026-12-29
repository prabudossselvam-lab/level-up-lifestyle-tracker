import React from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, Dumbbell, Plus } from 'lucide-react';
import type {
  DailyReflection,
  Habit,
  HabitLog,
  Task,
  Workout,
} from '../../shared/types.ts';
import {
  addMonths,
  formatLongDate,
  formatMonthLabel,
  formatTimeDisplay,
  getCalendarGrid,
  getMonthKey,
} from '../../shared/date.ts';
import { PageHeader } from '../ui/Surface.tsx';

interface CalendarViewProps {
  today: string;
  weekStartDay: number;
  timeFormat: '12h' | '24h';
  tasks: Task[];
  habits: Habit[];
  habitLogs: HabitLog[];
  workouts: Workout[];
  reflections: DailyReflection[];
  onCreateTaskOnDate: (date: string) => void;
  onEditTask: (task: Task) => void;
}

export function CalendarView({
  today,
  weekStartDay,
  timeFormat,
  tasks,
  habits,
  habitLogs,
  workouts,
  reflections,
  onCreateTaskOnDate,
  onEditTask,
}: CalendarViewProps) {
  const [monthKey, setMonthKey] = React.useState(getMonthKey(today));
  const [selectedDate, setSelectedDate] = React.useState(today);

  const cells = React.useMemo(
    () => getCalendarGrid(monthKey, weekStartDay),
    [monthKey, weekStartDay],
  );

  const dayHeaders =
    weekStartDay === 1
      ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
      : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const tasksByDate = React.useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of tasks) {
      const list = map.get(t.plannedDate) ?? [];
      list.push(t);
      map.set(t.plannedDate, list);
    }
    return map;
  }, [tasks]);

  const habitCountByDate = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const l of habitLogs) {
      if (l.completed) map.set(l.date, (map.get(l.date) ?? 0) + 1);
    }
    return map;
  }, [habitLogs]);

  const workoutByDate = React.useMemo(() => {
    const map = new Map<string, Workout>();
    for (const w of workouts) map.set(w.date, w);
    return map;
  }, [workouts]);

  const reflectionByDate = React.useMemo(() => {
    const map = new Map<string, DailyReflection>();
    for (const r of reflections) map.set(r.date, r);
    return map;
  }, [reflections]);

  const selectedTasks = tasksByDate.get(selectedDate) ?? [];
  const selectedWorkout = workoutByDate.get(selectedDate);
  const selectedReflection = reflectionByDate.get(selectedDate);
  const selectedHabitLogs = habitLogs.filter((l) => l.date === selectedDate && l.completed);
  const habitById = React.useMemo(() => {
    const m = new Map<number, Habit>();
    for (const h of habits) m.set(h.id, h);
    return m;
  }, [habits]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Calendar"
        subtitle="Inspect any day across 2027, history, and future planning."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMonthKey((m) => addMonths(m, -1))}
              aria-label="Previous month"
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[152px] text-center text-sm font-semibold text-slate-900 dark:text-slate-100">
              {formatMonthLabel(monthKey)}
            </span>
            <button
              type="button"
              onClick={() => setMonthKey((m) => addMonths(m, 1))}
              aria-label="Next month"
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setMonthKey('2027-01');
                setSelectedDate('2027-01-01');
              }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              Jan 2027
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <section className="lg:col-span-8 lifeos-card p-4 sm:p-5">
          <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
            {dayHeaders.map((h) => (
              <div key={h} className="py-1">
                {h}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {cells.map(({ date, inMonth }) => {
              const dayTasks = tasksByDate.get(date) ?? [];
              const completedCount = dayTasks.filter((t) => t.status === 'completed').length;
              const missedCount = dayTasks.filter((t) => t.status === 'missed').length;
              const habitCount = habitCountByDate.get(date) ?? 0;
              const hasWorkout = workoutByDate.has(date);
              const isSelected = date === selectedDate;
              const isToday = date === today;
              const dayNum = Number.parseInt(date.slice(8, 10), 10);
              return (
                <button
                  key={date}
                  type="button"
                  onClick={() => setSelectedDate(date)}
                  className={`flex min-h-[68px] sm:min-h-[82px] flex-col rounded-lg border p-1.5 sm:p-2 text-left transition-colors ${
                    isSelected
                      ? 'border-indigo-600 bg-indigo-50/70 dark:border-indigo-500 dark:bg-indigo-950/35'
                      : 'border-slate-100 hover:border-slate-300 dark:border-slate-800/70 dark:hover:border-slate-700'
                  } ${!inMonth ? 'opacity-40' : ''}`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        isToday
                          ? 'font-bold text-indigo-600 dark:text-indigo-400'
                          : 'font-medium text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {dayNum}
                    </span>
                    {hasWorkout && (
                      <Dumbbell className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                    )}
                  </div>
                  <div className="mt-auto space-y-0.5 text-[10px] font-mono tabular-nums">
                    {dayTasks.length > 0 && (
                      <div className="text-slate-600 dark:text-slate-400">
                        {completedCount}/{dayTasks.length}t
                      </div>
                    )}
                    {missedCount > 0 && (
                      <div className="text-rose-600 dark:text-rose-400">{missedCount} missed</div>
                    )}
                    {habitCount > 0 && (
                      <div className="text-emerald-600 dark:text-emerald-400">{habitCount}h</div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span>t = completed / planned tasks</span>
            <span>h = habits completed</span>
            <span className="inline-flex items-center gap-1">
              <Dumbbell className="h-3 w-3 text-emerald-600 dark:text-emerald-400" /> workout logged
            </span>
          </div>
        </section>

        {/* Day detail inspector */}
        <section className="lg:col-span-4 lifeos-card p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {formatLongDate(selectedDate)}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {selectedTasks.length} tasks · {selectedHabitLogs.length} habits logged
              </p>
            </div>
            <button
              type="button"
              onClick={() => onCreateTaskOnDate(selectedDate)}
              aria-label="Add task on selected date"
              className="rounded-lg lifeos-btn-primary p-2 shrink-0"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
              Tasks
            </h3>
            {selectedTasks.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">No tasks recorded.</p>
            ) : (
              <ul className="space-y-2">
                {selectedTasks.map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => onEditTask(t)}
                      className="w-full text-left flex items-start justify-between gap-2 text-sm hover:text-indigo-600 dark:hover:text-indigo-400"
                    >
                      <span
                        className={
                          t.status === 'completed'
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : 'text-slate-800 dark:text-slate-200'
                        }
                      >
                        {t.title}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
                        {t.plannedTime
                          ? formatTimeDisplay(t.plannedTime, timeFormat)
                          : t.status}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
              Habits completed
            </h3>
            {selectedHabitLogs.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">No habits logged.</p>
            ) : (
              <ul className="space-y-1.5">
                {selectedHabitLogs.map((l) => (
                  <li key={l.id} className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>{habitById.get(l.habitId)?.title ?? 'Habit'}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
              Workout
            </h3>
            {selectedWorkout ? (
              <div className="text-sm">
                <div className="font-medium text-slate-900 dark:text-slate-100">
                  {selectedWorkout.title}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {selectedWorkout.splitType} · {selectedWorkout.durationMinutes} min ·{' '}
                  {selectedWorkout.completionStatus}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">No workout logged.</p>
            )}
          </div>

          {selectedReflection && (
            <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Reflection ({selectedReflection.mood})
              </h3>
              <p className="text-xs text-slate-700 dark:text-slate-300 line-clamp-3">
                {selectedReflection.accomplished || selectedReflection.learned || 'Entry saved.'}
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
