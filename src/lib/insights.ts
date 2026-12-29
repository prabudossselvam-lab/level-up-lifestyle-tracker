import type { Habit, HabitLog, Task, Workout } from '../shared/types.ts';
import { formatWeekdayLong, getWeekBounds } from '../shared/date.ts';

export interface InsightItem {
  id: string;
  tone: 'positive' | 'neutral' | 'attention';
  text: string;
}

export function generateInsights(params: {
  tasks: Task[];
  habits: Habit[];
  habitLogs: HabitLog[];
  workouts: Workout[];
  today: string;
  weekStartDay: number;
}): InsightItem[] {
  const { tasks, habits, habitLogs, workouts, today, weekStartDay } = params;
  const insights: InsightItem[] = [];
  const week = getWeekBounds(today, weekStartDay);
  const weekSet = new Set(week.days);

  const weekTasks = tasks.filter((t) => weekSet.has(t.plannedDate));
  if (weekTasks.length > 0) {
    const completed = weekTasks.filter((t) => t.status === 'completed').length;
    const pct = Math.round((completed / weekTasks.length) * 100);
    insights.push({
      id: 'weekly-tasks',
      tone: pct >= 70 ? 'positive' : pct >= 40 ? 'neutral' : 'attention',
      text: `You completed ${completed} of ${weekTasks.length} planned tasks (${pct}%) this week.`,
    });

    // Most productive day this week
    const byDay = new Map<string, { done: number; total: number }>();
    for (const t of weekTasks) {
      const entry = byDay.get(t.plannedDate) ?? { done: 0, total: 0 };
      entry.total += 1;
      if (t.status === 'completed') entry.done += 1;
      byDay.set(t.plannedDate, entry);
    }
    let bestDay: { date: string; pct: number; done: number } | null = null;
    for (const [date, stat] of byDay.entries()) {
      if (stat.done === 0) continue;
      const dPct = Math.round((stat.done / stat.total) * 100);
      if (!bestDay || dPct > bestDay.pct || (dPct === bestDay.pct && stat.done > bestDay.done)) {
        bestDay = { date, pct: dPct, done: stat.done };
      }
    }
    if (bestDay) {
      insights.push({
        id: 'best-day',
        tone: 'positive',
        text: `Your productivity was highest on ${formatWeekdayLong(bestDay.date)} (${bestDay.pct}% completed).`,
      });
    }
  }

  // Unfinished high-priority tasks up to today
  const openHigh = tasks.filter(
    (t) => t.priority === 'high' && t.status === 'pending' && t.plannedDate <= today,
  );
  if (openHigh.length > 0) {
    insights.push({
      id: 'open-high',
      tone: 'attention',
      text: `You have ${openHigh.length} unfinished high-priority ${openHigh.length === 1 ? 'task' : 'tasks'} waiting.`,
    });
  }

  // Workouts this week
  const weekWorkouts = workouts.filter((w) => weekSet.has(w.date) && w.wentToGym);
  if (workouts.length > 0) {
    insights.push({
      id: 'weekly-workouts',
      tone: weekWorkouts.length >= 3 ? 'positive' : 'neutral',
      text: `You logged ${weekWorkouts.length} gym ${weekWorkouts.length === 1 ? 'session' : 'sessions'} this week.`,
    });
  }

  // Top habit consistency this week
  const activeHabits = habits.filter((h) => !h.archived);
  if (activeHabits.length > 0 && habitLogs.length > 0) {
    let topHabit: { title: string; count: number } | null = null;
    for (const habit of activeHabits) {
      const done = habitLogs.filter(
        (l) => l.habitId === habit.id && l.completed && weekSet.has(l.date),
      ).length;
      if (!topHabit || done > topHabit.count) {
        topHabit = { title: habit.title, count: done };
      }
    }
    if (topHabit && topHabit.count > 0) {
      insights.push({
        id: 'top-habit',
        tone: topHabit.count >= 5 ? 'positive' : 'neutral',
        text: `"${topHabit.title}" was completed on ${topHabit.count} out of 7 days this week.`,
      });
    }
  }

  // Overdue pending tasks from past dates
  const pastPending = tasks.filter(
    (t) => t.status === 'pending' && t.plannedDate < today,
  );
  if (pastPending.length > 0) {
    insights.push({
      id: 'overdue',
      tone: 'attention',
      text: `${pastPending.length} past ${pastPending.length === 1 ? 'task is' : 'tasks are'} still marked pending. Reschedule or mark as missed.`,
    });
  }

  return insights;
}
