import { authFetch } from './firebase.ts';
import type {
  BootstrapPayload,
  DailyPlan,
  DailyReflection,
  Exercise,
  ExerciseLibraryItem,
  Goal,
  Habit,
  HabitLog,
  MonthlyReview,
  Reminder,
  Task,
  UserSettings,
  WeeklyReview,
  Workout,
  WorkoutSplitRecord,
} from '../shared/types.ts';

async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let message = 'Request failed. Please try again.';
    try {
      const body = (await res.json()) as { error?: string };
      if (body?.error) message = body.error;
    } catch {
      // ignore json parse failure
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export const api = {
  async bootstrap(): Promise<BootstrapPayload> {
    return handleJson<BootstrapPayload>(await authFetch('/api/bootstrap'));
  },

  async updateSettings(data: Partial<UserSettings>): Promise<{ settings: UserSettings }> {
    return handleJson(
      await authFetch('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    );
  },

  async createTask(data: Partial<Task> & { title: string; plannedDate: string }): Promise<{ task: Task }> {
    return handleJson(
      await authFetch('/api/tasks', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    );
  },

  async updateTask(
    id: number,
    data: Partial<Task> & { rescheduleTo?: string },
  ): Promise<{ task: Task }> {
    return handleJson(
      await authFetch(`/api/tasks/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    );
  },

  async deleteTask(id: number): Promise<{ deletedId: number }> {
    return handleJson(
      await authFetch(`/api/tasks/${id}`, { method: 'DELETE' }),
    );
  },

  async createHabit(data: Partial<Habit> & { title: string }): Promise<{ habit: Habit }> {
    return handleJson(
      await authFetch('/api/habits', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    );
  },

  async updateHabit(id: number, data: Partial<Habit>): Promise<{ habit: Habit }> {
    return handleJson(
      await authFetch(`/api/habits/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    );
  },

  async deleteHabit(id: number): Promise<{ deletedId: number }> {
    return handleJson(
      await authFetch(`/api/habits/${id}`, { method: 'DELETE' }),
    );
  },

  async toggleHabitLog(
    habitId: number,
    date: string,
    completed: boolean,
    note?: string,
  ): Promise<{ habitLog: HabitLog }> {
    return handleJson(
      await authFetch('/api/habit-logs/toggle', {
        method: 'POST',
        body: JSON.stringify({ habitId, date, completed, note }),
      }),
    );
  },

  async createReminder(
    data: Partial<Reminder> & { title: string; remindTime: string },
  ): Promise<{ reminder: Reminder }> {
    return handleJson(
      await authFetch('/api/reminders', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    );
  },

  async updateReminder(id: number, data: Partial<Reminder>): Promise<{ reminder: Reminder }> {
    return handleJson(
      await authFetch(`/api/reminders/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    );
  },

  async deleteReminder(id: number): Promise<{ deletedId: number }> {
    return handleJson(
      await authFetch(`/api/reminders/${id}`, { method: 'DELETE' }),
    );
  },

  async createGoal(data: Partial<Goal> & { title: string }): Promise<{ goal: Goal }> {
    return handleJson(
      await authFetch('/api/goals', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    );
  },

  async updateGoal(id: number, data: Partial<Goal>): Promise<{ goal: Goal }> {
    return handleJson(
      await authFetch(`/api/goals/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    );
  },

  async deleteGoal(id: number): Promise<{ deletedId: number }> {
    return handleJson(
      await authFetch(`/api/goals/${id}`, { method: 'DELETE' }),
    );
  },

  async createWorkout(
    data: Omit<Workout, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'exercises'> & {
      exercises: Array<Omit<Exercise, 'id' | 'userId' | 'workoutId' | 'createdAt' | 'orderIndex'>>;
    },
  ): Promise<{ workout: Workout }> {
    return handleJson(
      await authFetch('/api/workouts', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    );
  },

  async updateWorkout(
    id: number,
    data: Partial<Omit<Workout, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'exercises'>> & {
      exercises?: Array<
        Omit<Exercise, 'id' | 'userId' | 'workoutId' | 'createdAt' | 'orderIndex'> & {
          id?: number;
        }
      >;
    },
  ): Promise<{ workout: Workout }> {
    return handleJson(
      await authFetch(`/api/workouts/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    );
  },

  async deleteWorkout(id: number): Promise<{ deletedId: number }> {
    return handleJson(
      await authFetch(`/api/workouts/${id}`, { method: 'DELETE' }),
    );
  },

  async toggleExercise(id: number, completed: boolean): Promise<{ exercise: Exercise }> {
    return handleJson(
      await authFetch(`/api/exercises/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ completed }),
      }),
    );
  },

  async createWorkoutSplit(
    data: Omit<WorkoutSplitRecord, 'id' | 'userId' | 'createdAt'>,
  ): Promise<{ workoutSplit: WorkoutSplitRecord }> {
    return handleJson(
      await authFetch('/api/workout-splits', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    );
  },

  async updateWorkoutSplit(
    id: number,
    data: Partial<Omit<WorkoutSplitRecord, 'id' | 'userId' | 'createdAt'>>,
  ): Promise<{ workoutSplit: WorkoutSplitRecord }> {
    return handleJson(
      await authFetch(`/api/workout-splits/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    );
  },

  async deleteWorkoutSplit(id: number): Promise<{ deletedId: number }> {
    return handleJson(
      await authFetch(`/api/workout-splits/${id}`, { method: 'DELETE' }),
    );
  },

  async createExerciseLibraryItem(
    data: Omit<ExerciseLibraryItem, 'id' | 'userId' | 'createdAt'>,
  ): Promise<{ item: ExerciseLibraryItem }> {
    return handleJson(
      await authFetch('/api/exercise-library', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    );
  },

  async updateExerciseLibraryItem(
    id: number,
    data: Partial<Omit<ExerciseLibraryItem, 'id' | 'userId' | 'createdAt'>>,
  ): Promise<{ item: ExerciseLibraryItem }> {
    return handleJson(
      await authFetch(`/api/exercise-library/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    );
  },

  async deleteExerciseLibraryItem(id: number): Promise<{ deletedId: number }> {
    return handleJson(
      await authFetch(`/api/exercise-library/${id}`, { method: 'DELETE' }),
    );
  },

  async saveReflection(
    data: Omit<DailyReflection, 'id' | 'userId' | 'updatedAt'>,
  ): Promise<{ reflection: DailyReflection }> {
    return handleJson(
      await authFetch('/api/reflections', {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    );
  },

  async saveDailyPlan(
    data: Omit<DailyPlan, 'id' | 'userId' | 'updatedAt'>,
  ): Promise<{ dailyPlan: DailyPlan }> {
    return handleJson(
      await authFetch('/api/daily-plans', {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    );
  },

  async saveWeeklyReview(
    data: Omit<WeeklyReview, 'id' | 'userId' | 'updatedAt'>,
  ): Promise<{ weeklyReview: WeeklyReview }> {
    return handleJson(
      await authFetch('/api/weekly-reviews', {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    );
  },

  async saveMonthlyReview(
    data: Omit<MonthlyReview, 'id' | 'userId' | 'updatedAt'>,
  ): Promise<{ monthlyReview: MonthlyReview }> {
    return handleJson(
      await authFetch('/api/monthly-reviews', {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    );
  },

  async exportBackup(): Promise<void> {
    const res = await authFetch('/api/export');
    if (!res.ok) throw new Error('Failed to export backup.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `2027-my-year-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  async importBackup(
    data: Record<string, unknown>,
    mode: 'replace' | 'merge',
  ): Promise<{ ok: boolean; counts: Record<string, number> }> {
    return handleJson(
      await authFetch('/api/import', {
        method: 'POST',
        body: JSON.stringify({ mode, data }),
      }),
    );
  },

  async resetAllData(confirmText: string): Promise<{ ok: boolean }> {
    return handleJson(
      await authFetch('/api/reset-data', {
        method: 'POST',
        body: JSON.stringify({ confirmText }),
      }),
    );
  },
};
