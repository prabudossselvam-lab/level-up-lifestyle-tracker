import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './src/db/index.ts';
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
  type RescheduleEntry,
} from './src/db/schema.ts';
import {
  assertGoalOwnership,
  assertHabitOwnership,
  assertTaskOwnership,
  getBootstrapData,
  getOrCreateUser,
  resetAllUserData,
} from './src/db/queries.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  isValidDateString,
  isValidMonthString,
  isValidTimezone,
} from './src/shared/date.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env['PORT'] ?? 3000);
const isProduction = process.env['NODE_ENV'] === 'production';

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
const dateStringSchema = z.string().refine(isValidDateString, {
  message: 'Must be a valid YYYY-MM-DD calendar date.',
});
const monthStringSchema = z.string().refine(isValidMonthString, {
  message: 'Must be a valid YYYY-MM month.',
});
const timezoneSchema = z.string().trim().min(1).max(64).refine(isValidTimezone, {
  message: 'Must be a valid IANA timezone.',
});

function normalizeDays(days: number[]): number[] {
  return Array.from(new Set(days)).sort((a, b) => a - b);
}

function parseId(raw: string | string[]): number | null {
  const s = (Array.isArray(raw) ? raw[0] : raw).trim();
  if (!/^\d+$/.test(s)) return null;
  const n = Number.parseInt(s, 10);
  return Number.isSafeInteger(n) && n > 0 && n <= 2147483647 ? n : null;
}

async function resolveUser(req: AuthRequest) {
  const uid = req.user!.uid;
  const email = req.user!.email ?? '';
  const name = typeof req.user!.name === 'string' ? req.user!.name : '';
  const picture = typeof req.user!.picture === 'string' ? req.user!.picture : '';
  return getOrCreateUser(uid, email, name, picture);
}

function handleError(res: Response, label: string, error: unknown) {
  console.error(`API error (${label}):`, error);
  res.status(500).json({ error: 'Unable to complete request. Please try again.' });
}

const app = express();
app.disable('x-powered-by');
app.use('/api/import', express.json({ limit: '5mb' }));
app.use(express.json({ limit: '2mb' }));

// Baseline security headers (omits X-Frame-Options because preview runs in an iframe)
app.use((req: Request, res: Response, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store');
  }
  next();
});

app.get('/api/health', async (_req: Request, res: Response) => {
  try {
    await db.execute(sql`SELECT 1`);
    res.json({ ok: true, db: 'ok' });
  } catch (error) {
    console.error('Health check DB error:', error);
    res.status(503).json({ ok: false, db: 'unavailable' });
  }
});

// Bootstrap entire user workspace
app.get('/api/bootstrap', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const name = typeof req.user!.name === 'string' ? req.user!.name : '';
    const picture = typeof req.user!.picture === 'string' ? req.user!.picture : '';
    const payload = await getBootstrapData(uid, email, name, picture);
    res.json(payload);
  } catch (error) {
    handleError(res, 'bootstrap', error);
  }
});

// Settings & Profile
const settingsSchema = z.object({
  displayName: z.string().trim().max(80).optional(),
  theme: z.enum(['light', 'dark', 'system']).optional(),
  weekStartDay: z.union([z.literal(0), z.literal(1)]).optional(),
  timeFormat: z.enum(['12h', '24h']).optional(),
  timezone: timezoneSchema.optional(),
  notificationsEnabled: z.boolean().optional(),
  dailyReminderTime: z.string().regex(timeRegex).optional(),
  defaultCategories: z.array(z.string().trim().min(1).max(40)).min(1).max(20).optional(),
});

app.patch('/api/settings', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = settingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid settings input.' });
      return;
    }
    const { user } = await resolveUser(req);
    const data = { ...parsed.data };
    if (data.defaultCategories) {
      data.defaultCategories = Array.from(new Set(data.defaultCategories));
      if (data.defaultCategories.length === 0) {
        res.status(400).json({ error: 'At least one category is required.' });
        return;
      }
    }
    const updatedRow = await db.transaction(async (tx) => {
      const updated = await tx
        .update(userSettings)
        .set({ ...data, updatedAt: new Date() })
        .where(eq(userSettings.userId, user.id))
        .returning();
      if (updated.length === 0) return null;
      if (data.displayName !== undefined) {
        await tx
          .update(users)
          .set({ displayName: data.displayName, updatedAt: new Date() })
          .where(eq(users.id, user.id));
      }
      return updated[0];
    });
    if (!updatedRow) {
      res.status(404).json({ error: 'Settings record not found.' });
      return;
    }
    res.json({ settings: updatedRow });
  } catch (error) {
    handleError(res, 'patch settings', error);
  }
});

// Tasks
const taskCreateSchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(2000).default(''),
  whyImportant: z.string().trim().max(1000).default(''),
  expectedOutcome: z.string().trim().max(1000).default(''),
  priority: z.enum(['high', 'medium', 'low']).default('medium'),
  category: z.string().trim().min(1).max(50).default('Personal'),
  plannedDate: dateStringSchema,
  plannedTime: z.string().regex(timeRegex).nullable().optional(),
  deadlineTime: z.string().regex(timeRegex).nullable().optional(),
  estimatedMinutes: z.number().int().min(1).max(1440).nullable().optional(),
  actualMinutes: z.number().int().min(1).max(1440).nullable().optional(),
  status: z.enum(['pending', 'completed', 'skipped', 'missed']).default('pending'),
  recurrence: z.enum(['none', 'daily', 'weekdays', 'weekly', 'custom']).default('none'),
  recurrenceDays: z.array(z.number().int().min(0).max(6)).default([]),
  goalId: z.number().int().positive().nullable().optional(),
});

const taskUpdateSchema = taskCreateSchema.partial().extend({
  rescheduleTo: dateStringSchema.optional(),
});

app.post('/api/tasks', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = taskCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid task title and date.' });
      return;
    }
    const normalizedRecurrenceDays =
      parsed.data.recurrence === 'custom' ? normalizeDays(parsed.data.recurrenceDays) : [];
    if (parsed.data.recurrence === 'custom' && normalizedRecurrenceDays.length === 0) {
      res.status(400).json({ error: 'Select at least one day for custom recurrence.' });
      return;
    }
    const { user } = await resolveUser(req);
    const goalId = parsed.data.goalId ?? null;
    if (!(await assertGoalOwnership(user.id, goalId))) {
      res.status(400).json({ error: 'Referenced goal not found.' });
      return;
    }
    const inserted = await db
      .insert(tasks)
      .values({
        userId: user.id,
        goalId,
        title: parsed.data.title,
        description: parsed.data.description,
        whyImportant: parsed.data.whyImportant,
        expectedOutcome: parsed.data.expectedOutcome,
        priority: parsed.data.priority,
        category: parsed.data.category,
        plannedDate: parsed.data.plannedDate,
        plannedTime: parsed.data.plannedTime ?? null,
        deadlineTime: parsed.data.deadlineTime ?? null,
        estimatedMinutes: parsed.data.estimatedMinutes ?? null,
        actualMinutes: parsed.data.actualMinutes ?? null,
        status: parsed.data.status,
        recurrence: parsed.data.recurrence,
        recurrenceDays: normalizedRecurrenceDays,
        originalDate: parsed.data.plannedDate,
        completedAt: parsed.data.status === 'completed' ? new Date() : null,
      })
      .returning();
    res.status(201).json({ task: inserted[0] });
  } catch (error) {
    handleError(res, 'create task', error);
  }
});

app.patch('/api/tasks/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid task ID.' });
      return;
    }
    const parsed = taskUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid task update data.' });
      return;
    }
    const { user } = await resolveUser(req);
    const existingRows = await db
      .select()
      .from(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.userId, user.id)))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }

    const { rescheduleTo, ...rest } = parsed.data;
    if (rest.goalId !== undefined && !(await assertGoalOwnership(user.id, rest.goalId))) {
      res.status(400).json({ error: 'Referenced goal not found.' });
      return;
    }

    let plannedDate = rest.plannedDate ?? existing.plannedDate;
    let rescheduleCount = existing.rescheduleCount;
    let rescheduleHistory: RescheduleEntry[] = Array.isArray(existing.rescheduleHistory)
      ? existing.rescheduleHistory
      : [];
    const originalDate = existing.originalDate ?? existing.plannedDate;

    const targetDate = rescheduleTo ?? (rest.plannedDate && rest.plannedDate !== existing.plannedDate ? rest.plannedDate : undefined);
    if (targetDate && targetDate !== existing.plannedDate) {
      plannedDate = targetDate;
      rescheduleCount += 1;
      rescheduleHistory = [
        ...rescheduleHistory,
        { from: existing.plannedDate, to: targetDate, at: new Date().toISOString() },
      ];
    }

    const nextStatus = rest.status ?? existing.status;
    const completedAt =
      nextStatus === 'completed'
        ? existing.status === 'completed'
          ? existing.completedAt
          : new Date()
        : null;

    const nextRecurrence = rest.recurrence ?? existing.recurrence;
    const nextRecurrenceDays =
      nextRecurrence === 'custom'
        ? normalizeDays(
            rest.recurrenceDays ??
              (Array.isArray(existing.recurrenceDays) ? existing.recurrenceDays : []),
          )
        : [];
    if (nextRecurrence === 'custom' && nextRecurrenceDays.length === 0) {
      res.status(400).json({ error: 'Select at least one day for custom recurrence.' });
      return;
    }

    const updated = await db
      .update(tasks)
      .set({
        ...rest,
        recurrence: nextRecurrence,
        recurrenceDays: nextRecurrenceDays,
        plannedDate,
        originalDate,
        rescheduleCount,
        rescheduleHistory,
        status: nextStatus,
        completedAt,
        updatedAt: new Date(),
      })
      .where(and(eq(tasks.id, id), eq(tasks.userId, user.id)))
      .returning();

    res.json({ task: updated[0] });
  } catch (error) {
    handleError(res, 'update task', error);
  }
});

app.delete('/api/tasks/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid task ID.' });
      return;
    }
    const { user } = await resolveUser(req);
    const deleted = await db
      .delete(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.userId, user.id)))
      .returning({ id: tasks.id });
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    res.json({ deletedId: id });
  } catch (error) {
    handleError(res, 'delete task', error);
  }
});

// Habits
const habitCreateSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000).default(''),
  whyImportant: z.string().trim().max(1000).default(''),
  category: z.string().trim().min(1).max(50).default('Personal'),
  frequencyType: z.enum(['daily', 'weekly', 'custom']).default('daily'),
  targetDaysPerWeek: z.number().int().min(1).max(7).default(7),
  scheduledDays: z.array(z.number().int().min(0).max(6)).default([0, 1, 2, 3, 4, 5, 6]),
  reminderTime: z.string().regex(timeRegex).nullable().optional(),
  color: z.string().trim().max(24).default('slate'),
  goalId: z.number().int().positive().nullable().optional(),
  archived: z.boolean().optional(),
});

app.post('/api/habits', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = habitCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid habit details.' });
      return;
    }
    const normalizedScheduledDays =
      parsed.data.frequencyType === 'custom'
        ? normalizeDays(parsed.data.scheduledDays)
        : [0, 1, 2, 3, 4, 5, 6];
    if (parsed.data.frequencyType === 'custom' && normalizedScheduledDays.length === 0) {
      res.status(400).json({ error: 'Select at least one weekday for a custom habit.' });
      return;
    }
    const { user } = await resolveUser(req);
    const goalId = parsed.data.goalId ?? null;
    if (!(await assertGoalOwnership(user.id, goalId))) {
      res.status(400).json({ error: 'Referenced goal not found.' });
      return;
    }
    const inserted = await db
      .insert(habits)
      .values({
        userId: user.id,
        goalId,
        title: parsed.data.title,
        description: parsed.data.description,
        whyImportant: parsed.data.whyImportant,
        category: parsed.data.category,
        frequencyType: parsed.data.frequencyType,
        targetDaysPerWeek:
          parsed.data.frequencyType === 'daily'
            ? 7
            : parsed.data.frequencyType === 'custom'
              ? normalizedScheduledDays.length
              : parsed.data.targetDaysPerWeek,
        scheduledDays: normalizedScheduledDays,
        reminderTime: parsed.data.reminderTime ?? null,
        color: parsed.data.color,
        archived: false,
      })
      .returning();
    res.status(201).json({ habit: inserted[0] });
  } catch (error) {
    handleError(res, 'create habit', error);
  }
});

app.patch('/api/habits/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid habit ID.' });
      return;
    }
    const parsed = habitCreateSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid habit update.' });
      return;
    }
    const { user } = await resolveUser(req);
    const existingRows = await db
      .select()
      .from(habits)
      .where(and(eq(habits.id, id), eq(habits.userId, user.id)))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) {
      res.status(404).json({ error: 'Habit not found.' });
      return;
    }
    if (
      parsed.data.goalId !== undefined &&
      !(await assertGoalOwnership(user.id, parsed.data.goalId))
    ) {
      res.status(400).json({ error: 'Referenced goal not found.' });
      return;
    }

    const nextFreq = parsed.data.frequencyType ?? existing.frequencyType;
    const rawDays =
      parsed.data.scheduledDays ??
      (Array.isArray(existing.scheduledDays) ? existing.scheduledDays : [0, 1, 2, 3, 4, 5, 6]);
    const normalizedDays =
      nextFreq === 'custom' ? normalizeDays(rawDays) : [0, 1, 2, 3, 4, 5, 6];
    if (nextFreq === 'custom' && normalizedDays.length === 0) {
      res.status(400).json({ error: 'Select at least one weekday for a custom habit.' });
      return;
    }
    const nextTargetDays =
      nextFreq === 'daily'
        ? 7
        : nextFreq === 'custom'
          ? normalizedDays.length
          : (parsed.data.targetDaysPerWeek ?? existing.targetDaysPerWeek);

    const updated = await db
      .update(habits)
      .set({
        ...parsed.data,
        frequencyType: nextFreq,
        scheduledDays: normalizedDays,
        targetDaysPerWeek: nextTargetDays,
        updatedAt: new Date(),
      })
      .where(and(eq(habits.id, id), eq(habits.userId, user.id)))
      .returning();
    res.json({ habit: updated[0] });
  } catch (error) {
    handleError(res, 'update habit', error);
  }
});

app.delete('/api/habits/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid habit ID.' });
      return;
    }
    const { user } = await resolveUser(req);
    const deleted = await db
      .delete(habits)
      .where(and(eq(habits.id, id), eq(habits.userId, user.id)))
      .returning({ id: habits.id });
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Habit not found.' });
      return;
    }
    res.json({ deletedId: id });
  } catch (error) {
    handleError(res, 'delete habit', error);
  }
});

// Habit log upsert (unique per habit_id + date prevents duplicates!)
const habitToggleSchema = z.object({
  habitId: z.number().int().positive(),
  date: dateStringSchema,
  completed: z.boolean(),
  note: z.string().trim().max(500).optional(),
});

app.post('/api/habit-logs/toggle', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = habitToggleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid habit log entry.' });
      return;
    }
    const { user } = await resolveUser(req);
    if (!(await assertHabitOwnership(user.id, parsed.data.habitId))) {
      res.status(404).json({ error: 'Habit not found.' });
      return;
    }
    const upserted = await db
      .insert(habitLogs)
      .values({
        userId: user.id,
        habitId: parsed.data.habitId,
        date: parsed.data.date,
        completed: parsed.data.completed,
        note: parsed.data.note ?? '',
      })
      .onConflictDoUpdate({
        target: [habitLogs.habitId, habitLogs.date],
        set: {
          completed: parsed.data.completed,
          ...(parsed.data.note !== undefined ? { note: parsed.data.note } : {}),
        },
        setWhere: eq(habitLogs.userId, user.id),
      })
      .returning();
    if (upserted.length === 0) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    res.json({ habitLog: upserted[0] });
  } catch (error) {
    handleError(res, 'toggle habit log', error);
  }
});

// Reminders
const reminderCreateSchema = z.object({
  title: z.string().trim().min(1).max(140),
  message: z.string().trim().max(500).default(''),
  remindDate: dateStringSchema.nullable().optional(),
  remindTime: z.string().regex(timeRegex),
  recurrence: z.enum(['none', 'daily', 'weekdays', 'weekly']).default('daily'),
  recurrenceDays: z.array(z.number().int().min(0).max(6)).default([0, 1, 2, 3, 4, 5, 6]),
  taskId: z.number().int().positive().nullable().optional(),
  habitId: z.number().int().positive().nullable().optional(),
  status: z.enum(['active', 'snoozed', 'completed', 'dismissed']).optional(),
  snoozedUntil: z.string().datetime().nullable().optional(),
  lastCompletedDate: dateStringSchema.nullable().optional(),
});

app.post('/api/reminders', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = reminderCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid reminder details.' });
      return;
    }
    if (parsed.data.recurrence === 'none' && !parsed.data.remindDate) {
      res.status(400).json({ error: 'One-time reminders require a valid date.' });
      return;
    }
    const normalizedDays =
      parsed.data.recurrence === 'weekly'
        ? normalizeDays(parsed.data.recurrenceDays)
        : [0, 1, 2, 3, 4, 5, 6];
    if (parsed.data.recurrence === 'weekly' && normalizedDays.length === 0) {
      res.status(400).json({ error: 'Select at least one weekday for weekly reminders.' });
      return;
    }
    const { user } = await resolveUser(req);
    if (!(await assertTaskOwnership(user.id, parsed.data.taskId ?? null))) {
      res.status(400).json({ error: 'Referenced task not found.' });
      return;
    }
    if (!(await assertHabitOwnership(user.id, parsed.data.habitId ?? null))) {
      res.status(400).json({ error: 'Referenced habit not found.' });
      return;
    }
    const inserted = await db
      .insert(reminders)
      .values({
        userId: user.id,
        taskId: parsed.data.taskId ?? null,
        habitId: parsed.data.habitId ?? null,
        title: parsed.data.title,
        message: parsed.data.message,
        remindDate: parsed.data.recurrence === 'none' ? parsed.data.remindDate ?? null : null,
        remindTime: parsed.data.remindTime,
        recurrence: parsed.data.recurrence,
        recurrenceDays: normalizedDays,
        status: parsed.data.status ?? 'active',
        snoozedUntil: parsed.data.snoozedUntil ? new Date(parsed.data.snoozedUntil) : null,
        lastCompletedDate: parsed.data.lastCompletedDate ?? null,
      })
      .returning();
    res.status(201).json({ reminder: inserted[0] });
  } catch (error) {
    handleError(res, 'create reminder', error);
  }
});

app.patch('/api/reminders/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid reminder ID.' });
      return;
    }
    const parsed = reminderCreateSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid reminder update.' });
      return;
    }
    const { user } = await resolveUser(req);
    const existingRows = await db
      .select()
      .from(reminders)
      .where(and(eq(reminders.id, id), eq(reminders.userId, user.id)))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) {
      res.status(404).json({ error: 'Reminder not found.' });
      return;
    }
    if (
      parsed.data.taskId !== undefined &&
      !(await assertTaskOwnership(user.id, parsed.data.taskId))
    ) {
      res.status(400).json({ error: 'Referenced task not found.' });
      return;
    }
    if (
      parsed.data.habitId !== undefined &&
      !(await assertHabitOwnership(user.id, parsed.data.habitId))
    ) {
      res.status(400).json({ error: 'Referenced habit not found.' });
      return;
    }
    const nextRecurrence = parsed.data.recurrence ?? existing.recurrence;
    const nextRemindDate =
      nextRecurrence === 'none'
        ? parsed.data.remindDate !== undefined
          ? parsed.data.remindDate
          : existing.remindDate
        : null;
    if (nextRecurrence === 'none' && !nextRemindDate) {
      res.status(400).json({ error: 'One-time reminders require a valid date.' });
      return;
    }
    const rawDays =
      parsed.data.recurrenceDays ??
      (Array.isArray(existing.recurrenceDays) ? existing.recurrenceDays : [0, 1, 2, 3, 4, 5, 6]);
    const normalizedDays =
      nextRecurrence === 'weekly' ? normalizeDays(rawDays) : [0, 1, 2, 3, 4, 5, 6];
    if (nextRecurrence === 'weekly' && normalizedDays.length === 0) {
      res.status(400).json({ error: 'Select at least one weekday for weekly reminders.' });
      return;
    }

    const { snoozedUntil, ...rest } = parsed.data;
    const updated = await db
      .update(reminders)
      .set({
        ...rest,
        recurrence: nextRecurrence,
        remindDate: nextRemindDate,
        recurrenceDays: normalizedDays,
        ...(snoozedUntil !== undefined
          ? { snoozedUntil: snoozedUntil ? new Date(snoozedUntil) : null }
          : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(reminders.id, id), eq(reminders.userId, user.id)))
      .returning();
    res.json({ reminder: updated[0] });
  } catch (error) {
    handleError(res, 'update reminder', error);
  }
});

app.delete('/api/reminders/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid reminder ID.' });
      return;
    }
    const { user } = await resolveUser(req);
    const deleted = await db
      .delete(reminders)
      .where(and(eq(reminders.id, id), eq(reminders.userId, user.id)))
      .returning({ id: reminders.id });
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Reminder not found.' });
      return;
    }
    res.json({ deletedId: id });
  } catch (error) {
    handleError(res, 'delete reminder', error);
  }
});

// Goals
const goalCreateSchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(2000).default(''),
  whyImportant: z.string().trim().max(1000).default(''),
  horizon: z.enum(['daily', 'weekly', 'monthly', 'yearly']).default('yearly'),
  targetDate: dateStringSchema.nullable().optional(),
  priority: z.enum(['high', 'medium', 'low']).default('medium'),
  progressPct: z.number().int().min(0).max(100).default(0),
  status: z.enum(['active', 'completed', 'paused']).default('active'),
  category: z.string().trim().min(1).max(50).default('Personal'),
  parentGoalId: z.number().int().positive().nullable().optional(),
});

app.post('/api/goals', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = goalCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid goal details.' });
      return;
    }
    const { user } = await resolveUser(req);
    if (!(await assertGoalOwnership(user.id, parsed.data.parentGoalId ?? null))) {
      res.status(400).json({ error: 'Parent goal not found.' });
      return;
    }
    const inserted = await db
      .insert(goals)
      .values({
        userId: user.id,
        parentGoalId: parsed.data.parentGoalId ?? null,
        title: parsed.data.title,
        description: parsed.data.description,
        whyImportant: parsed.data.whyImportant,
        horizon: parsed.data.horizon,
        targetDate: parsed.data.targetDate ?? null,
        priority: parsed.data.priority,
        progressPct: parsed.data.progressPct,
        status: parsed.data.status,
        category: parsed.data.category,
      })
      .returning();
    res.status(201).json({ goal: inserted[0] });
  } catch (error) {
    handleError(res, 'create goal', error);
  }
});

app.patch('/api/goals/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid goal ID.' });
      return;
    }
    const parsed = goalCreateSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid goal update.' });
      return;
    }
    const { user } = await resolveUser(req);
    if (parsed.data.parentGoalId !== undefined && parsed.data.parentGoalId !== null) {
      if (parsed.data.parentGoalId === id) {
        res.status(400).json({ error: 'A goal cannot be its own parent.' });
        return;
      }
      if (!(await assertGoalOwnership(user.id, parsed.data.parentGoalId))) {
        res.status(400).json({ error: 'Parent goal not found.' });
        return;
      }
      // Walk up ancestors to prevent circular parent references
      let cursor: number | null = parsed.data.parentGoalId;
      for (let depth = 0; depth < 20 && cursor !== null; depth++) {
        const [ancestor] = await db
          .select({ parentGoalId: goals.parentGoalId })
          .from(goals)
          .where(and(eq(goals.id, cursor), eq(goals.userId, user.id)))
          .limit(1);
        if (!ancestor) break;
        if (ancestor.parentGoalId === id) {
          res.status(400).json({ error: 'Circular parent goal relationship is not allowed.' });
          return;
        }
        cursor = ancestor.parentGoalId;
      }
    }
    const updated = await db
      .update(goals)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(and(eq(goals.id, id), eq(goals.userId, user.id)))
      .returning();
    if (updated.length === 0) {
      res.status(404).json({ error: 'Goal not found.' });
      return;
    }
    res.json({ goal: updated[0] });
  } catch (error) {
    handleError(res, 'update goal', error);
  }
});

app.delete('/api/goals/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid goal ID.' });
      return;
    }
    const { user } = await resolveUser(req);
    const deleted = await db
      .delete(goals)
      .where(and(eq(goals.id, id), eq(goals.userId, user.id)))
      .returning({ id: goals.id });
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Goal not found.' });
      return;
    }
    res.json({ deletedId: id });
  } catch (error) {
    handleError(res, 'delete goal', error);
  }
});

// Workouts & Exercises
const exerciseInputSchema = z.object({
  id: z.number().int().positive().optional(),
  name: z.string().trim().min(1).max(120),
  sets: z.number().int().min(1).max(50).default(3),
  reps: z.string().trim().min(1).max(40).default('12'),
  weightKg: z.number().finite().min(0).max(1000).nullable().optional(),
  completed: z.boolean().default(false),
  notes: z.string().trim().max(500).default(''),
});

const workoutSchema = z.object({
  date: dateStringSchema,
  title: z.string().trim().min(1).max(120),
  splitType: z.string().trim().min(1).max(40).default('Push'),
  wentToGym: z.boolean().default(true),
  durationMinutes: z.number().int().min(0).max(600).default(45),
  performanceRating: z.number().int().min(1).max(5).default(4),
  completionStatus: z.enum(['planned', 'partial', 'completed']).default('completed'),
  notes: z.string().trim().max(2000).default(''),
  exercises: z.array(exerciseInputSchema).max(50).optional(),
});

app.post('/api/workouts', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = workoutSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid workout details.' });
      return;
    }
    const { user } = await resolveUser(req);
    const { exercises: exList, ...workoutData } = parsed.data;
    const result = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(workouts)
        .values({ userId: user.id, ...workoutData })
        .returning();
      let createdExercises: (typeof exercises.$inferSelect)[] = [];
      if (exList && exList.length > 0) {
        createdExercises = await tx
          .insert(exercises)
          .values(
            exList.map((ex, idx) => ({
              userId: user.id,
              workoutId: created.id,
              name: ex.name,
              sets: ex.sets,
              reps: ex.reps,
              weightKg: ex.weightKg ?? null,
              completed: ex.completed,
              notes: ex.notes,
              orderIndex: idx,
            })),
          )
          .returning();
      }
      return { ...created, exercises: createdExercises };
    });
    res.status(201).json({ workout: result });
  } catch (error) {
    handleError(res, 'create workout', error);
  }
});

app.patch('/api/workouts/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid workout ID.' });
      return;
    }
    const parsed = workoutSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid workout update.' });
      return;
    }
    const { user } = await resolveUser(req);
    const existingRows = await db
      .select()
      .from(workouts)
      .where(and(eq(workouts.id, id), eq(workouts.userId, user.id)))
      .limit(1);
    if (existingRows.length === 0) {
      res.status(404).json({ error: 'Workout not found.' });
      return;
    }
    const { exercises: exList, ...workoutData } = parsed.data;
    const result = await db.transaction(async (tx) => {
      const [updated] = await tx
        .update(workouts)
        .set({ ...workoutData, updatedAt: new Date() })
        .where(and(eq(workouts.id, id), eq(workouts.userId, user.id)))
        .returning();
      if (exList !== undefined) {
        const existingExercises = await tx
          .select({ id: exercises.id })
          .from(exercises)
          .where(and(eq(exercises.workoutId, id), eq(exercises.userId, user.id)));
        const existingIds = new Set(existingExercises.map((e) => e.id));
        const keptIds = new Set<number>();

        for (let idx = 0; idx < exList.length; idx++) {
          const ex = exList[idx];
          if (ex.id && existingIds.has(ex.id) && !keptIds.has(ex.id)) {
            keptIds.add(ex.id);
            await tx
              .update(exercises)
              .set({
                name: ex.name,
                sets: ex.sets,
                reps: ex.reps,
                weightKg: ex.weightKg ?? null,
                completed: ex.completed,
                notes: ex.notes,
                orderIndex: idx,
              })
              .where(
                and(
                  eq(exercises.id, ex.id),
                  eq(exercises.workoutId, id),
                  eq(exercises.userId, user.id),
                ),
              );
          } else {
            await tx.insert(exercises).values({
              userId: user.id,
              workoutId: id,
              name: ex.name,
              sets: ex.sets,
              reps: ex.reps,
              weightKg: ex.weightKg ?? null,
              completed: ex.completed,
              notes: ex.notes,
              orderIndex: idx,
            });
          }
        }

        const removedIds = existingExercises
          .map((e) => e.id)
          .filter((exId) => !keptIds.has(exId));
        if (removedIds.length > 0) {
          await tx
            .delete(exercises)
            .where(
              and(
                inArray(exercises.id, removedIds),
                eq(exercises.workoutId, id),
                eq(exercises.userId, user.id),
              ),
            );
        }
      }
      const exRows = await tx
        .select()
        .from(exercises)
        .where(and(eq(exercises.workoutId, id), eq(exercises.userId, user.id)))
        .orderBy(asc(exercises.orderIndex), asc(exercises.id));
      return { ...updated, exercises: exRows };
    });
    res.json({ workout: result });
  } catch (error) {
    handleError(res, 'update workout', error);
  }
});

app.delete('/api/workouts/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid workout ID.' });
      return;
    }
    const { user } = await resolveUser(req);
    const deleted = await db
      .delete(workouts)
      .where(and(eq(workouts.id, id), eq(workouts.userId, user.id)))
      .returning({ id: workouts.id });
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Workout not found.' });
      return;
    }
    res.json({ deletedId: id });
  } catch (error) {
    handleError(res, 'delete workout', error);
  }
});

// Toggle single exercise completion
app.patch('/api/exercises/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid exercise ID.' });
      return;
    }
    const schema = z.object({ completed: z.boolean() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid exercise update.' });
      return;
    }
    const { user } = await resolveUser(req);
    const updated = await db
      .update(exercises)
      .set({ completed: parsed.data.completed })
      .where(and(eq(exercises.id, id), eq(exercises.userId, user.id)))
      .returning();
    if (updated.length === 0) {
      res.status(404).json({ error: 'Exercise not found.' });
      return;
    }
    res.json({ exercise: updated[0] });
  } catch (error) {
    handleError(res, 'toggle exercise', error);
  }
});

// Custom Workout Splits CRUD
const splitTemplateExerciseSchema = z.object({
  name: z.string().trim().min(1).max(120),
  sets: z.number().int().min(1).max(50).default(3),
  reps: z.string().trim().min(1).max(40).default('10'),
});

const workoutSplitSchema = z.object({
  name: z.string().trim().min(1).max(40),
  description: z.string().trim().max(300).default(''),
  targetDaysPerWeek: z.number().int().min(1).max(7).default(1),
  templateExercises: z.array(splitTemplateExerciseSchema).max(40).default([]),
});

app.post('/api/workout-splits', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = workoutSplitSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid workout split details.' });
      return;
    }
    const { user } = await resolveUser(req);
    const created = await db
      .insert(workoutSplits)
      .values({ userId: user.id, ...parsed.data })
      .returning();
    res.status(201).json({ workoutSplit: created[0] });
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'cause' in error && error.cause && typeof error.cause === 'object' && 'code' in error.cause
        ? String((error.cause as { code?: unknown }).code)
        : '';
    if (code === '23505') {
      res.status(409).json({ error: 'A workout split with that name already exists.' });
      return;
    }
    handleError(res, 'create workout split', error);
  }
});

app.patch('/api/workout-splits/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid split ID.' });
      return;
    }
    const parsed = workoutSplitSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid workout split update.' });
      return;
    }
    const { user } = await resolveUser(req);
    const updated = await db
      .update(workoutSplits)
      .set(parsed.data)
      .where(and(eq(workoutSplits.id, id), eq(workoutSplits.userId, user.id)))
      .returning();
    if (updated.length === 0) {
      res.status(404).json({ error: 'Workout split not found.' });
      return;
    }
    res.json({ workoutSplit: updated[0] });
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'cause' in error && error.cause && typeof error.cause === 'object' && 'code' in error.cause
        ? String((error.cause as { code?: unknown }).code)
        : '';
    if (code === '23505') {
      res.status(409).json({ error: 'A workout split with that name already exists.' });
      return;
    }
    handleError(res, 'update workout split', error);
  }
});

app.delete('/api/workout-splits/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid split ID.' });
      return;
    }
    const { user } = await resolveUser(req);
    const deleted = await db
      .delete(workoutSplits)
      .where(and(eq(workoutSplits.id, id), eq(workoutSplits.userId, user.id)))
      .returning({ id: workoutSplits.id });
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Workout split not found.' });
      return;
    }
    res.json({ deletedId: id });
  } catch (error) {
    handleError(res, 'delete workout split', error);
  }
});

// Exercise Library CRUD
const exerciseLibrarySchema = z.object({
  name: z.string().trim().min(1).max(120),
  muscleGroup: z.string().trim().min(1).max(40).default('Full Body'),
  equipment: z.string().trim().min(1).max(40).default('Barbell'),
  defaultSets: z.number().int().min(1).max(50).default(3),
  defaultReps: z.string().trim().min(1).max(40).default('10'),
  notes: z.string().trim().max(500).default(''),
});

app.post('/api/exercise-library', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = exerciseLibrarySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid exercise library entry.' });
      return;
    }
    const { user } = await resolveUser(req);
    const created = await db
      .insert(exerciseLibrary)
      .values({ userId: user.id, ...parsed.data })
      .returning();
    res.status(201).json({ item: created[0] });
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'cause' in error && error.cause && typeof error.cause === 'object' && 'code' in error.cause
        ? String((error.cause as { code?: unknown }).code)
        : '';
    if (code === '23505') {
      res.status(409).json({ error: 'That exercise is already in your library.' });
      return;
    }
    handleError(res, 'create exercise library item', error);
  }
});

app.patch('/api/exercise-library/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid exercise library ID.' });
      return;
    }
    const parsed = exerciseLibrarySchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid exercise library update.' });
      return;
    }
    const { user } = await resolveUser(req);
    const updated = await db
      .update(exerciseLibrary)
      .set(parsed.data)
      .where(and(eq(exerciseLibrary.id, id), eq(exerciseLibrary.userId, user.id)))
      .returning();
    if (updated.length === 0) {
      res.status(404).json({ error: 'Exercise not found.' });
      return;
    }
    res.json({ item: updated[0] });
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'cause' in error && error.cause && typeof error.cause === 'object' && 'code' in error.cause
        ? String((error.cause as { code?: unknown }).code)
        : '';
    if (code === '23505') {
      res.status(409).json({ error: 'That exercise name is already in your library.' });
      return;
    }
    handleError(res, 'update exercise library item', error);
  }
});

app.delete('/api/exercise-library/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid exercise library ID.' });
      return;
    }
    const { user } = await resolveUser(req);
    const deleted = await db
      .delete(exerciseLibrary)
      .where(and(eq(exerciseLibrary.id, id), eq(exerciseLibrary.userId, user.id)))
      .returning({ id: exerciseLibrary.id });
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Exercise not found.' });
      return;
    }
    res.json({ deletedId: id });
  } catch (error) {
    handleError(res, 'delete exercise library item', error);
  }
});

// Daily Reflection upsert
const reflectionSchema = z.object({
  date: dateStringSchema,
  accomplished: z.string().trim().max(3000).default(''),
  wentWrong: z.string().trim().max(3000).default(''),
  learned: z.string().trim().max(3000).default(''),
  gratefulFor: z.string().trim().max(3000).default(''),
  improveTomorrow: z.string().trim().max(3000).default(''),
  mood: z.enum(['excellent', 'good', 'normal', 'low', 'bad']).default('good'),
  energyLevel: z.number().int().min(1).max(5).default(3),
});

app.put('/api/reflections', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = reflectionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid reflection data.' });
      return;
    }
    const { user } = await resolveUser(req);
    const upserted = await db
      .insert(dailyReflections)
      .values({ userId: user.id, ...parsed.data })
      .onConflictDoUpdate({
        target: [dailyReflections.userId, dailyReflections.date],
        set: { ...parsed.data, updatedAt: new Date() },
      })
      .returning();
    res.json({ reflection: upserted[0] });
  } catch (error) {
    handleError(res, 'save reflection', error);
  }
});

// Daily Plan upsert (Today's Focus, available window, morning/evening notes)
const dailyPlanSchema = z
  .object({
    date: dateStringSchema,
    focusTaskIds: z.array(z.number().int().positive()).max(3).default([]),
    availableStart: z.string().regex(timeRegex).default('08:00'),
    availableEnd: z.string().regex(timeRegex).default('20:00'),
    morningIntention: z.string().trim().max(2000).default(''),
    eveningSummary: z.string().trim().max(2000).default(''),
  })
  .refine((d) => d.availableEnd > d.availableStart, {
    message: 'Available end time must be after start time.',
  });

app.put('/api/daily-plans', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = dailyPlanSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid daily plan data.' });
      return;
    }
    const { user } = await resolveUser(req);
    const uniqueFocusIds = Array.from(new Set(parsed.data.focusTaskIds)).slice(0, 3);
    if (uniqueFocusIds.length > 0) {
      const owned = await db
        .select({ id: tasks.id })
        .from(tasks)
        .where(and(eq(tasks.userId, user.id), inArray(tasks.id, uniqueFocusIds)));
      if (owned.length !== uniqueFocusIds.length) {
        res.status(403).json({ error: 'One or more focus tasks were not found.' });
        return;
      }
    }
    const values = {
      date: parsed.data.date,
      focusTaskIds: uniqueFocusIds,
      availableStart: parsed.data.availableStart,
      availableEnd: parsed.data.availableEnd,
      morningIntention: parsed.data.morningIntention,
      eveningSummary: parsed.data.eveningSummary,
    };
    const upserted = await db
      .insert(dailyPlans)
      .values({ userId: user.id, ...values })
      .onConflictDoUpdate({
        target: [dailyPlans.userId, dailyPlans.date],
        set: { ...values, updatedAt: new Date() },
      })
      .returning();
    res.json({ dailyPlan: upserted[0] });
  } catch (error) {
    handleError(res, 'save daily plan', error);
  }
});

// Weekly Review upsert
const weeklyReviewSchema = z
  .object({
    weekStartDate: dateStringSchema,
    weekEndDate: dateStringSchema,
    accomplished: z.string().trim().max(3000).default(''),
    failedToComplete: z.string().trim().max(3000).default(''),
    consistentHabits: z.string().trim().max(3000).default(''),
    needsImprovement: z.string().trim().max(3000).default(''),
    nextWeekFocus: z.string().trim().max(3000).default(''),
  })
  .refine((d) => d.weekEndDate >= d.weekStartDate, {
    message: 'Week end date must be on or after start date.',
  });

app.put('/api/weekly-reviews', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = weeklyReviewSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid weekly review data.' });
      return;
    }
    const { user } = await resolveUser(req);
    const upserted = await db
      .insert(weeklyReviews)
      .values({ userId: user.id, ...parsed.data })
      .onConflictDoUpdate({
        target: [weeklyReviews.userId, weeklyReviews.weekStartDate],
        set: { ...parsed.data, updatedAt: new Date() },
      })
      .returning();
    res.json({ weeklyReview: upserted[0] });
  } catch (error) {
    handleError(res, 'save weekly review', error);
  }
});

// Monthly Review upsert
const monthlyReviewSchema = z.object({
  monthKey: monthStringSchema,
  biggestAchievements: z.string().trim().max(3000).default(''),
  improved: z.string().trim().max(3000).default(''),
  struggledWith: z.string().trim().max(3000).default(''),
  maintainedHabits: z.string().trim().max(3000).default(''),
  changeNextMonth: z.string().trim().max(3000).default(''),
  topPriorities: z.string().trim().max(3000).default(''),
});

app.put('/api/monthly-reviews', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = monthlyReviewSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid monthly review data.' });
      return;
    }
    const { user } = await resolveUser(req);
    const upserted = await db
      .insert(monthlyReviews)
      .values({ userId: user.id, ...parsed.data })
      .onConflictDoUpdate({
        target: [monthlyReviews.userId, monthlyReviews.monthKey],
        set: { ...parsed.data, updatedAt: new Date() },
      })
      .returning();
    res.json({ monthlyReview: upserted[0] });
  } catch (error) {
    handleError(res, 'save monthly review', error);
  }
});

// Export all data as JSON backup
app.get('/api/export', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const payload = await getBootstrapData(
      req.user!.uid,
      req.user!.email ?? '',
      typeof req.user!.name === 'string' ? req.user!.name : '',
      typeof req.user!.picture === 'string' ? req.user!.picture : '',
    );
    res.setHeader('Content-Type', 'application/json');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="2027-my-year-backup-${new Date().toISOString().slice(0, 10)}.json"`,
    );
    res.send(
      JSON.stringify(
        { schemaVersion: 1, exportedAt: new Date().toISOString(), ...payload },
        null,
        2,
      ),
    );
  } catch (error) {
    handleError(res, 'export data', error);
  }
});

// Atomic validated JSON backup restore (remaps all foreign keys strictly to authenticated user)
const backupImportSchema = z.object({
  mode: z.enum(['replace', 'merge']).default('replace'),
  data: z.object({
    schemaVersion: z.number().int().optional(),
    settings: settingsSchema.optional(),
    goals: z
      .array(goalCreateSchema.extend({ id: z.number().int().positive().optional() }))
      .max(500)
      .default([]),
    tasks: z
      .array(
        taskCreateSchema.extend({
          id: z.number().int().positive().optional(),
          rescheduleCount: z.number().int().min(0).max(1000).optional(),
          originalDate: dateStringSchema.nullable().optional(),
          rescheduleHistory: z
            .array(
              z.object({
                from: dateStringSchema,
                to: dateStringSchema,
                at: z.string().max(40),
              }),
            )
            .max(100)
            .optional(),
        }),
      )
      .max(5000)
      .default([]),
    habits: z
      .array(habitCreateSchema.extend({ id: z.number().int().positive().optional() }))
      .max(300)
      .default([]),
    habitLogs: z
      .array(
        z.object({
          habitId: z.number().int().positive(),
          date: dateStringSchema,
          completed: z.boolean(),
          note: z.string().trim().max(500).default(''),
        }),
      )
      .max(20000)
      .default([]),
    reminders: z.array(reminderCreateSchema).max(500).default([]),
    workouts: z
      .array(
        workoutSchema.extend({
          id: z.number().int().positive().optional(),
        }),
      )
      .max(2000)
      .default([]),
    dailyReflections: z.array(reflectionSchema).max(2000).default([]),
    weeklyReviews: z.array(weeklyReviewSchema).max(300).default([]),
    monthlyReviews: z.array(monthlyReviewSchema).max(120).default([]),
    dailyPlans: z.array(dailyPlanSchema).max(2000).default([]),
    workoutSplits: z.array(workoutSplitSchema).max(100).default([]),
    exerciseLibrary: z.array(exerciseLibrarySchema).max(500).default([]),
  }),
});

app.post('/api/import', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = backupImportSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid backup file format. Please upload an unmodified LEVEL UP JSON export.' });
      return;
    }
    const { user } = await resolveUser(req);
    const { mode, data } = parsed.data;

    const counts = await db.transaction(async (tx) => {
      if (mode === 'replace') {
        await tx.delete(exercises).where(eq(exercises.userId, user.id));
        await tx.delete(workouts).where(eq(workouts.userId, user.id));
        await tx.delete(habitLogs).where(eq(habitLogs.userId, user.id));
        await tx.delete(reminders).where(eq(reminders.userId, user.id));
        await tx.delete(tasks).where(eq(tasks.userId, user.id));
        await tx.delete(habits).where(eq(habits.userId, user.id));
        await tx.delete(goals).where(eq(goals.userId, user.id));
        await tx.delete(dailyReflections).where(eq(dailyReflections.userId, user.id));
        await tx.delete(weeklyReviews).where(eq(weeklyReviews.userId, user.id));
        await tx.delete(monthlyReviews).where(eq(monthlyReviews.userId, user.id));
        await tx.delete(dailyPlans).where(eq(dailyPlans.userId, user.id));
        await tx.delete(workoutSplits).where(eq(workoutSplits.userId, user.id));
        await tx.delete(exerciseLibrary).where(eq(exerciseLibrary.userId, user.id));
      }

      if (data.settings) {
        const nextCats = data.settings.defaultCategories
          ? Array.from(new Set(data.settings.defaultCategories))
          : undefined;
        await tx
          .update(userSettings)
          .set({
            ...(data.settings.displayName !== undefined ? { displayName: data.settings.displayName } : {}),
            ...(data.settings.theme !== undefined ? { theme: data.settings.theme } : {}),
            ...(data.settings.weekStartDay !== undefined ? { weekStartDay: data.settings.weekStartDay } : {}),
            ...(data.settings.timeFormat !== undefined ? { timeFormat: data.settings.timeFormat } : {}),
            ...(data.settings.timezone !== undefined ? { timezone: data.settings.timezone } : {}),
            ...(data.settings.notificationsEnabled !== undefined
              ? { notificationsEnabled: data.settings.notificationsEnabled }
              : {}),
            ...(data.settings.dailyReminderTime !== undefined
              ? { dailyReminderTime: data.settings.dailyReminderTime }
              : {}),
            ...(nextCats && nextCats.length > 0 ? { defaultCategories: nextCats } : {}),
            updatedAt: new Date(),
          })
          .where(eq(userSettings.userId, user.id));
        if (data.settings.displayName !== undefined) {
          await tx
            .update(users)
            .set({ displayName: data.settings.displayName, updatedAt: new Date() })
            .where(eq(users.id, user.id));
        }
      }

      // Goals (two-pass to safely remap parentGoalId within imported set)
      const goalIdMap = new Map<number, number>();
      for (const g of data.goals) {
        const { id: oldId, parentGoalId: _parent, ...rest } = g;
        const [inserted] = await tx
          .insert(goals)
          .values({ userId: user.id, ...rest, parentGoalId: null })
          .returning({ id: goals.id });
        if (oldId) goalIdMap.set(oldId, inserted.id);
      }
      for (const g of data.goals) {
        if (!g.id || !g.parentGoalId) continue;
        const newId = goalIdMap.get(g.id);
        const newParentId = goalIdMap.get(g.parentGoalId);
        if (newId && newParentId && newId !== newParentId) {
          await tx
            .update(goals)
            .set({ parentGoalId: newParentId })
            .where(and(eq(goals.id, newId), eq(goals.userId, user.id)));
        }
      }

      // Habits
      const habitIdMap = new Map<number, number>();
      for (const h of data.habits) {
        const { id: oldId, goalId, frequencyType, scheduledDays, targetDaysPerWeek, archived, ...rest } = h;
        const normDays =
          frequencyType === 'custom' ? normalizeDays(scheduledDays) : [0, 1, 2, 3, 4, 5, 6];
        const [inserted] = await tx
          .insert(habits)
          .values({
            userId: user.id,
            ...rest,
            goalId: goalId ? (goalIdMap.get(goalId) ?? null) : null,
            frequencyType,
            scheduledDays: normDays.length > 0 ? normDays : [0, 1, 2, 3, 4, 5, 6],
            targetDaysPerWeek:
              frequencyType === 'daily'
                ? 7
                : frequencyType === 'custom'
                  ? Math.max(1, normDays.length)
                  : targetDaysPerWeek,
            archived: Boolean(archived),
          })
          .returning({ id: habits.id });
        if (oldId) habitIdMap.set(oldId, inserted.id);
      }

      // Habit logs
      let habitLogsCount = 0;
      for (const l of data.habitLogs) {
        const newHabitId = habitIdMap.get(l.habitId);
        if (!newHabitId) continue;
        await tx
          .insert(habitLogs)
          .values({
            userId: user.id,
            habitId: newHabitId,
            date: l.date,
            completed: l.completed,
            note: l.note,
          })
          .onConflictDoUpdate({
            target: [habitLogs.habitId, habitLogs.date],
            set: { completed: l.completed, note: l.note },
            setWhere: eq(habitLogs.userId, user.id),
          });
        habitLogsCount++;
      }

      // Tasks
      const taskIdMap = new Map<number, number>();
      for (const t of data.tasks) {
        const {
          id: oldId,
          goalId,
          recurrence,
          recurrenceDays,
          rescheduleCount,
          originalDate,
          rescheduleHistory,
          ...rest
        } = t;
        const normRecDays = recurrence === 'custom' ? normalizeDays(recurrenceDays) : [];
        const [inserted] = await tx
          .insert(tasks)
          .values({
            userId: user.id,
            ...rest,
            goalId: goalId ? (goalIdMap.get(goalId) ?? null) : null,
            recurrence: recurrence === 'custom' && normRecDays.length === 0 ? 'none' : recurrence,
            recurrenceDays: normRecDays,
            rescheduleCount: rescheduleCount ?? 0,
            originalDate: originalDate ?? rest.plannedDate,
            rescheduleHistory: rescheduleHistory ?? [],
            completedAt: rest.status === 'completed' ? new Date() : null,
          })
          .returning({ id: tasks.id });
        if (oldId) taskIdMap.set(oldId, inserted.id);
      }

      // Reminders
      let remindersCount = 0;
      for (const r of data.reminders) {
        const { taskId, habitId, snoozedUntil, recurrence, recurrenceDays, remindDate, ...rest } = r;
        if (recurrence === 'none' && !remindDate) continue;
        const normDays = recurrence === 'weekly' ? normalizeDays(recurrenceDays) : [0, 1, 2, 3, 4, 5, 6];
        if (recurrence === 'weekly' && normDays.length === 0) continue;
        await tx.insert(reminders).values({
          userId: user.id,
          ...rest,
          taskId: taskId ? (taskIdMap.get(taskId) ?? null) : null,
          habitId: habitId ? (habitIdMap.get(habitId) ?? null) : null,
          recurrence,
          recurrenceDays: normDays,
          remindDate: recurrence === 'none' ? remindDate ?? null : null,
          snoozedUntil: snoozedUntil ? new Date(snoozedUntil) : null,
        });
        remindersCount++;
      }

      // Workouts & exercises
      for (const w of data.workouts) {
        const { id: _wId, exercises: exList, ...wData } = w;
        const [insertedWorkout] = await tx
          .insert(workouts)
          .values({ userId: user.id, ...wData })
          .returning({ id: workouts.id });
        if (exList && exList.length > 0) {
          await tx.insert(exercises).values(
            exList.map((ex, idx) => ({
              userId: user.id,
              workoutId: insertedWorkout.id,
              name: ex.name,
              sets: ex.sets,
              reps: ex.reps,
              weightKg: ex.weightKg ?? null,
              completed: ex.completed,
              notes: ex.notes,
              orderIndex: idx,
            })),
          );
        }
      }

      // Reflections, weekly/monthly reviews, daily plans
      for (const ref of data.dailyReflections) {
        await tx
          .insert(dailyReflections)
          .values({ userId: user.id, ...ref })
          .onConflictDoUpdate({
            target: [dailyReflections.userId, dailyReflections.date],
            set: { ...ref, updatedAt: new Date() },
          });
      }
      for (const wr of data.weeklyReviews) {
        await tx
          .insert(weeklyReviews)
          .values({ userId: user.id, ...wr })
          .onConflictDoUpdate({
            target: [weeklyReviews.userId, weeklyReviews.weekStartDate],
            set: { ...wr, updatedAt: new Date() },
          });
      }
      for (const mr of data.monthlyReviews) {
        await tx
          .insert(monthlyReviews)
          .values({ userId: user.id, ...mr })
          .onConflictDoUpdate({
            target: [monthlyReviews.userId, monthlyReviews.monthKey],
            set: { ...mr, updatedAt: new Date() },
          });
      }
      for (const dp of data.dailyPlans) {
        const mappedFocus = Array.from(
          new Set(
            dp.focusTaskIds
              .map((fid) => taskIdMap.get(fid))
              .filter((fid): fid is number => Boolean(fid)),
          ),
        ).slice(0, 3);
        const planValues = {
          date: dp.date,
          focusTaskIds: mappedFocus,
          availableStart: dp.availableStart,
          availableEnd: dp.availableEnd,
          morningIntention: dp.morningIntention,
          eveningSummary: dp.eveningSummary,
        };
        await tx
          .insert(dailyPlans)
          .values({ userId: user.id, ...planValues })
          .onConflictDoUpdate({
            target: [dailyPlans.userId, dailyPlans.date],
            set: { ...planValues, updatedAt: new Date() },
          });
      }

      for (const sp of data.workoutSplits) {
        await tx
          .insert(workoutSplits)
          .values({ userId: user.id, ...sp })
          .onConflictDoUpdate({
            target: [workoutSplits.userId, workoutSplits.name],
            set: {
              description: sp.description,
              targetDaysPerWeek: sp.targetDaysPerWeek,
              templateExercises: sp.templateExercises,
            },
          });
      }
      for (const item of data.exerciseLibrary) {
        await tx
          .insert(exerciseLibrary)
          .values({ userId: user.id, ...item })
          .onConflictDoUpdate({
            target: [exerciseLibrary.userId, exerciseLibrary.name],
            set: {
              muscleGroup: item.muscleGroup,
              equipment: item.equipment,
              defaultSets: item.defaultSets,
              defaultReps: item.defaultReps,
              notes: item.notes,
            },
          });
      }

      return {
        goals: data.goals.length,
        tasks: data.tasks.length,
        habits: data.habits.length,
        habitLogs: habitLogsCount,
        reminders: remindersCount,
        workouts: data.workouts.length,
        dailyReflections: data.dailyReflections.length,
        weeklyReviews: data.weeklyReviews.length,
        monthlyReviews: data.monthlyReviews.length,
        dailyPlans: data.dailyPlans.length,
        workoutSplits: data.workoutSplits.length,
        exerciseLibrary: data.exerciseLibrary.length,
      };
    });

    res.json({ ok: true, counts });
  } catch (error) {
    handleError(res, 'import data', error);
  }
});

// Reset all user records (with confirmation from UI)
app.post('/api/reset-data', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const confirmSchema = z.object({ confirmText: z.literal('RESET 2027') });
    const parsed = confirmSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please type "RESET 2027" to confirm.' });
      return;
    }
    const { user } = await resolveUser(req);
    await resetAllUserData(user.id);
    res.json({ ok: true });
  } catch (error) {
    handleError(res, 'reset data', error);
  }
});

// Unknown API route catch-all returns JSON 404 instead of SPA HTML
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API route not found.' });
});

// Clean JSON error handler (handles malformed JSON payloads and unexpected errors)
app.use((err: unknown, _req: Request, res: Response, _next: express.NextFunction) => {
  if (
    err &&
    typeof err === 'object' &&
    (('type' in err && (err as { type?: string }).type === 'entity.parse.failed') ||
      err instanceof SyntaxError)
  ) {
    res.status(400).json({ error: 'Invalid JSON payload.' });
    return;
  }
  if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.too.large') {
    res.status(413).json({ error: 'Request payload too large.' });
    return;
  }
  console.error('Unhandled server error:', err);
  res.status(500).json({ error: 'Unable to complete request. Please try again.' });
});

async function startServer() {
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (
            filePath.endsWith('index.html') ||
            filePath.endsWith('sw.js') ||
            filePath.endsWith('registerSW.js') ||
            filePath.endsWith('manifest.webmanifest')
          ) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LEVEL UP server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
