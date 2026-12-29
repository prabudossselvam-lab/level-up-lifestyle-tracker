import { and, asc, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  dailyPlans,
  dailyReflections,
  exerciseLibrary,
  exercises,
  goals,
  habitLogs,
  habits,
  monthlyReviews,
  reminders,
  tasks,
  userSettings,
  users,
  weeklyReviews,
  workoutSplits,
  workouts,
} from './schema.ts';

function wrapDbError(action: string, error: unknown): Error {
  console.error(`Database error during ${action}:`, error);
  return new Error('Database operation failed. Please try again.', { cause: error });
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName = '',
  photoUrl = '',
) {
  try {
    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    let userRow = existing[0];
    if (!userRow) {
      const inserted = await db
        .insert(users)
        .values({ uid, email, displayName, photoUrl })
        .onConflictDoUpdate({
          target: users.uid,
          set: { email, updatedAt: new Date() },
        })
        .returning();
      userRow = inserted[0];
    } else if (userRow.email !== email) {
      const updated = await db
        .update(users)
        .set({ email, updatedAt: new Date() })
        .where(eq(users.id, userRow.id))
        .returning();
      userRow = updated[0];
    }

    const existingSettings = await db
      .select()
      .from(userSettings)
      .where(eq(userSettings.userId, userRow.id))
      .limit(1);
    let settingsRow = existingSettings[0];
    if (!settingsRow) {
      const insertedSettings = await db
        .insert(userSettings)
        .values({
          userId: userRow.id,
          displayName: displayName || email.split('@')[0] || 'Achiever',
          theme: 'light',
          weekStartDay: 1,
          timeFormat: '12h',
          timezone: 'Asia/Kolkata',
          notificationsEnabled: false,
          dailyReminderTime: '20:00',
        })
        .onConflictDoNothing()
        .returning();
      settingsRow =
        insertedSettings[0] ??
        (
          await db
            .select()
            .from(userSettings)
            .where(eq(userSettings.userId, userRow.id))
            .limit(1)
        )[0];
    }
    return { user: userRow, settings: settingsRow };
  } catch (error) {
    throw wrapDbError('getOrCreateUser', error);
  }
}

export async function getBootstrapData(
  uid: string,
  email: string,
  displayName = '',
  photoUrl = '',
) {
  try {
    const { user, settings } = await getOrCreateUser(uid, email, displayName, photoUrl);
    const [
      userTasks,
      userHabits,
      userHabitLogs,
      userReminders,
      userGoals,
      userWorkouts,
      userExercises,
      userReflections,
      userWeeklyReviews,
      userMonthlyReviews,
      userDailyPlans,
      userWorkoutSplits,
      userExerciseLibrary,
    ] = await Promise.all([
      db
        .select()
        .from(tasks)
        .where(eq(tasks.userId, user.id))
        .orderBy(asc(tasks.plannedDate), asc(tasks.plannedTime), desc(tasks.id)),
      db.select().from(habits).where(eq(habits.userId, user.id)).orderBy(asc(habits.id)),
      db
        .select()
        .from(habitLogs)
        .where(eq(habitLogs.userId, user.id))
        .orderBy(desc(habitLogs.date)),
      db
        .select()
        .from(reminders)
        .where(eq(reminders.userId, user.id))
        .orderBy(asc(reminders.remindTime)),
      db
        .select()
        .from(goals)
        .where(eq(goals.userId, user.id))
        .orderBy(desc(goals.createdAt)),
      db
        .select()
        .from(workouts)
        .where(eq(workouts.userId, user.id))
        .orderBy(desc(workouts.date), desc(workouts.id)),
      db
        .select()
        .from(exercises)
        .where(eq(exercises.userId, user.id))
        .orderBy(asc(exercises.orderIndex), asc(exercises.id)),
      db
        .select()
        .from(dailyReflections)
        .where(eq(dailyReflections.userId, user.id))
        .orderBy(desc(dailyReflections.date)),
      db
        .select()
        .from(weeklyReviews)
        .where(eq(weeklyReviews.userId, user.id))
        .orderBy(desc(weeklyReviews.weekStartDate)),
      db
        .select()
        .from(monthlyReviews)
        .where(eq(monthlyReviews.userId, user.id))
        .orderBy(desc(monthlyReviews.monthKey)),
      db
        .select()
        .from(dailyPlans)
        .where(eq(dailyPlans.userId, user.id))
        .orderBy(desc(dailyPlans.date)),
      db
        .select()
        .from(workoutSplits)
        .where(eq(workoutSplits.userId, user.id))
        .orderBy(asc(workoutSplits.name)),
      db
        .select()
        .from(exerciseLibrary)
        .where(eq(exerciseLibrary.userId, user.id))
        .orderBy(asc(exerciseLibrary.name)),
    ]);

    const exercisesByWorkout = new Map<number, typeof userExercises>();
    for (const ex of userExercises) {
      const list = exercisesByWorkout.get(ex.workoutId) ?? [];
      list.push(ex);
      exercisesByWorkout.set(ex.workoutId, list);
    }

    const workoutsWithExercises = userWorkouts.map((w) => ({
      ...w,
      exercises: exercisesByWorkout.get(w.id) ?? [],
    }));

    return {
      user,
      settings,
      tasks: userTasks,
      habits: userHabits,
      habitLogs: userHabitLogs,
      reminders: userReminders,
      goals: userGoals,
      workouts: workoutsWithExercises,
      dailyReflections: userReflections,
      weeklyReviews: userWeeklyReviews,
      monthlyReviews: userMonthlyReviews,
      dailyPlans: userDailyPlans,
      workoutSplits: userWorkoutSplits,
      exerciseLibrary: userExerciseLibrary,
    };
  } catch (error) {
    throw wrapDbError('getBootstrapData', error);
  }
}

export async function resetAllUserData(userId: number) {
  try {
    await db.transaction(async (tx) => {
      await tx.delete(exercises).where(eq(exercises.userId, userId));
      await tx.delete(workouts).where(eq(workouts.userId, userId));
      await tx.delete(habitLogs).where(eq(habitLogs.userId, userId));
      await tx.delete(reminders).where(eq(reminders.userId, userId));
      await tx.delete(tasks).where(eq(tasks.userId, userId));
      await tx.delete(habits).where(eq(habits.userId, userId));
      await tx.delete(goals).where(eq(goals.userId, userId));
      await tx.delete(dailyReflections).where(eq(dailyReflections.userId, userId));
      await tx.delete(weeklyReviews).where(eq(weeklyReviews.userId, userId));
      await tx.delete(monthlyReviews).where(eq(monthlyReviews.userId, userId));
      await tx.delete(dailyPlans).where(eq(dailyPlans.userId, userId));
      await tx.delete(workoutSplits).where(eq(workoutSplits.userId, userId));
      await tx.delete(exerciseLibrary).where(eq(exerciseLibrary.userId, userId));
    });
  } catch (error) {
    throw wrapDbError('resetAllUserData', error);
  }
}

export async function assertGoalOwnership(userId: number, goalId: number | null) {
  if (!goalId) return true;
  const rows = await db
    .select({ id: goals.id })
    .from(goals)
    .where(and(eq(goals.id, goalId), eq(goals.userId, userId)))
    .limit(1);
  return rows.length > 0;
}

export async function assertTaskOwnership(userId: number, taskId: number | null) {
  if (!taskId) return true;
  const rows = await db
    .select({ id: tasks.id })
    .from(tasks)
    .where(and(eq(tasks.id, taskId), eq(tasks.userId, userId)))
    .limit(1);
  return rows.length > 0;
}

export async function assertHabitOwnership(userId: number, habitId: number | null) {
  if (!habitId) return true;
  const rows = await db
    .select({ id: habits.id })
    .from(habits)
    .where(and(eq(habits.id, habitId), eq(habits.userId, userId)))
    .limit(1);
  return rows.length > 0;
}
