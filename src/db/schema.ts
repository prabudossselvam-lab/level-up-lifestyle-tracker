import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export interface RescheduleEntry {
  from: string;
  to: string;
  at: string;
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default(''),
  photoUrl: text('photo_url').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const userSettings = pgTable('user_settings', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  displayName: text('display_name').notNull().default(''),
  theme: text('theme').notNull().default('light'),
  weekStartDay: integer('week_start_day').notNull().default(1), // 1 = Monday, 0 = Sunday
  timeFormat: text('time_format').notNull().default('12h'),
  timezone: text('timezone').notNull().default('Asia/Kolkata'),
  notificationsEnabled: boolean('notifications_enabled').notNull().default(false),
  dailyReminderTime: text('daily_reminder_time').notNull().default('20:00'),
  defaultCategories: jsonb('default_categories')
    .$type<string[]>()
    .notNull()
    .default([
      'Personal',
      'College / Studies',
      'Work',
      'Fitness',
      'Health',
      'Learning',
      'Other',
    ]),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => [
  check('user_settings_week_start_check', sql`${table.weekStartDay} IN (0, 1)`),
]);

export const goals = pgTable(
  'goals',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    parentGoalId: integer('parent_goal_id'),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    whyImportant: text('why_important').notNull().default(''),
    horizon: text('horizon').notNull().default('yearly'), // daily | weekly | monthly | yearly
    targetDate: text('target_date'),
    priority: text('priority').notNull().default('medium'), // high | medium | low
    progressPct: integer('progress_pct').notNull().default(0),
    status: text('status').notNull().default('active'), // active | completed | paused
    category: text('category').notNull().default('Personal'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('goals_user_horizon_idx').on(table.userId, table.horizon),
    foreignKey({
      columns: [table.parentGoalId],
      foreignColumns: [table.id],
      name: 'goals_parent_goal_id_fk',
    }).onDelete('set null'),
    check('goals_progress_pct_check', sql`${table.progressPct} BETWEEN 0 AND 100`),
  ],
);

export const tasks = pgTable(
  'tasks',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    goalId: integer('goal_id').references(() => goals.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    whyImportant: text('why_important').notNull().default(''),
    expectedOutcome: text('expected_outcome').notNull().default(''),
    priority: text('priority').notNull().default('medium'), // high | medium | low
    category: text('category').notNull().default('Personal'),
    plannedDate: text('planned_date').notNull(), // YYYY-MM-DD
    plannedTime: text('planned_time'), // HH:mm
    deadlineTime: text('deadline_time'), // HH:mm
    estimatedMinutes: integer('estimated_minutes'),
    actualMinutes: integer('actual_minutes'),
    status: text('status').notNull().default('pending'), // pending | completed | skipped | missed
    recurrence: text('recurrence').notNull().default('none'), // none | daily | weekdays | weekly | custom
    recurrenceDays: jsonb('recurrence_days').$type<number[]>().notNull().default([]),
    rescheduleCount: integer('reschedule_count').notNull().default(0),
    originalDate: text('original_date'),
    rescheduleHistory: jsonb('reschedule_history')
      .$type<RescheduleEntry[]>()
      .notNull()
      .default([]),
    completedAt: timestamp('completed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('tasks_user_date_idx').on(table.userId, table.plannedDate),
    index('tasks_user_status_idx').on(table.userId, table.status),
  ],
);

export const habits = pgTable(
  'habits',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    goalId: integer('goal_id').references(() => goals.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    whyImportant: text('why_important').notNull().default(''),
    category: text('category').notNull().default('Personal'),
    frequencyType: text('frequency_type').notNull().default('daily'), // daily | weekly | custom
    targetDaysPerWeek: integer('target_days_per_week').notNull().default(7),
    scheduledDays: jsonb('scheduled_days')
      .$type<number[]>()
      .notNull()
      .default([0, 1, 2, 3, 4, 5, 6]),
    reminderTime: text('reminder_time'),
    color: text('color').notNull().default('slate'),
    archived: boolean('archived').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('habits_user_idx').on(table.userId),
    check('habits_target_days_check', sql`${table.targetDaysPerWeek} BETWEEN 1 AND 7`),
  ],
);

export const habitLogs = pgTable(
  'habit_logs',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    habitId: integer('habit_id')
      .references(() => habits.id, { onDelete: 'cascade' })
      .notNull(),
    date: text('date').notNull(), // YYYY-MM-DD
    completed: boolean('completed').notNull().default(true),
    note: text('note').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('habit_logs_habit_date_unique').on(table.habitId, table.date),
    index('habit_logs_user_date_idx').on(table.userId, table.date),
  ],
);

export const reminders = pgTable(
  'reminders',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    taskId: integer('task_id').references(() => tasks.id, { onDelete: 'set null' }),
    habitId: integer('habit_id').references(() => habits.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    message: text('message').notNull().default(''),
    remindDate: text('remind_date'), // YYYY-MM-DD for one-time
    remindTime: text('remind_time').notNull(), // HH:mm
    recurrence: text('recurrence').notNull().default('daily'), // none | daily | weekdays | weekly
    recurrenceDays: jsonb('recurrence_days')
      .$type<number[]>()
      .notNull()
      .default([0, 1, 2, 3, 4, 5, 6]),
    status: text('status').notNull().default('active'), // active | snoozed | completed | dismissed
    snoozedUntil: timestamp('snoozed_until'),
    lastCompletedDate: text('last_completed_date'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('reminders_user_idx').on(table.userId)],
);

export const workouts = pgTable(
  'workouts',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    date: text('date').notNull(), // YYYY-MM-DD
    title: text('title').notNull(),
    splitType: text('split_type').notNull().default('Push'),
    wentToGym: boolean('went_to_gym').notNull().default(true),
    durationMinutes: integer('duration_minutes').notNull().default(0),
    performanceRating: integer('performance_rating').notNull().default(4), // 1..5
    completionStatus: text('completion_status').notNull().default('completed'), // planned | partial | completed
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('workouts_user_date_idx').on(table.userId, table.date),
    check('workouts_rating_check', sql`${table.performanceRating} BETWEEN 1 AND 5`),
    check('workouts_duration_check', sql`${table.durationMinutes} >= 0`),
  ],
);

export const exercises = pgTable(
  'exercises',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    workoutId: integer('workout_id')
      .references(() => workouts.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    sets: integer('sets').notNull().default(3),
    reps: text('reps').notNull().default('12'),
    weightKg: real('weight_kg'),
    completed: boolean('completed').notNull().default(false),
    notes: text('notes').notNull().default(''),
    orderIndex: integer('order_index').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('exercises_workout_idx').on(table.workoutId),
    index('exercises_user_idx').on(table.userId),
    check('exercises_sets_check', sql`${table.sets} >= 1`),
  ],
);

export const dailyReflections = pgTable(
  'daily_reflections',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    date: text('date').notNull(), // YYYY-MM-DD
    accomplished: text('accomplished').notNull().default(''),
    wentWrong: text('went_wrong').notNull().default(''),
    learned: text('learned').notNull().default(''),
    gratefulFor: text('grateful_for').notNull().default(''),
    improveTomorrow: text('improve_tomorrow').notNull().default(''),
    mood: text('mood').notNull().default('good'), // excellent | good | normal | low | bad
    energyLevel: integer('energy_level').notNull().default(3), // 1..5
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('daily_reflections_user_date_unique').on(table.userId, table.date),
    check('daily_reflections_energy_check', sql`${table.energyLevel} BETWEEN 1 AND 5`),
  ],
);

export const weeklyReviews = pgTable(
  'weekly_reviews',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    weekStartDate: text('week_start_date').notNull(), // YYYY-MM-DD
    weekEndDate: text('week_end_date').notNull(), // YYYY-MM-DD
    accomplished: text('accomplished').notNull().default(''),
    failedToComplete: text('failed_to_complete').notNull().default(''),
    consistentHabits: text('consistent_habits').notNull().default(''),
    needsImprovement: text('needs_improvement').notNull().default(''),
    nextWeekFocus: text('next_week_focus').notNull().default(''),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('weekly_reviews_user_week_unique').on(
      table.userId,
      table.weekStartDate,
    ),
  ],
);

export const monthlyReviews = pgTable(
  'monthly_reviews',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    monthKey: text('month_key').notNull(), // YYYY-MM
    biggestAchievements: text('biggest_achievements').notNull().default(''),
    improved: text('improved').notNull().default(''),
    struggledWith: text('struggled_with').notNull().default(''),
    maintainedHabits: text('maintained_habits').notNull().default(''),
    changeNextMonth: text('change_next_month').notNull().default(''),
    topPriorities: text('top_priorities').notNull().default(''),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('monthly_reviews_user_month_unique').on(
      table.userId,
      table.monthKey,
    ),
  ],
);

export const dailyPlans = pgTable(
  'daily_plans',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    date: text('date').notNull(), // YYYY-MM-DD
    focusTaskIds: jsonb('focus_task_ids').$type<number[]>().notNull().default([]),
    availableStart: text('available_start').notNull().default('08:00'), // HH:mm
    availableEnd: text('available_end').notNull().default('20:00'), // HH:mm
    morningIntention: text('morning_intention').notNull().default(''),
    eveningSummary: text('evening_summary').notNull().default(''),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('daily_plans_user_date_unique').on(table.userId, table.date),
  ],
);

export interface SplitTemplateExercise {
  name: string;
  sets: number;
  reps: string;
}

export const workoutSplits = pgTable(
  'workout_splits',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    targetDaysPerWeek: integer('target_days_per_week').notNull().default(1),
    templateExercises: jsonb('template_exercises')
      .$type<SplitTemplateExercise[]>()
      .notNull()
      .default([]),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('workout_splits_user_name_unique').on(table.userId, table.name),
    check('workout_splits_target_days_check', sql`${table.targetDaysPerWeek} BETWEEN 1 AND 7`),
  ],
);

export const exerciseLibrary = pgTable(
  'exercise_library',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    muscleGroup: text('muscle_group').notNull().default('Full Body'),
    equipment: text('equipment').notNull().default('Barbell'),
    defaultSets: integer('default_sets').notNull().default(3),
    defaultReps: text('default_reps').notNull().default('10'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('exercise_library_user_name_unique').on(table.userId, table.name),
    check('exercise_library_sets_check', sql`${table.defaultSets} BETWEEN 1 AND 50`),
  ],
);


