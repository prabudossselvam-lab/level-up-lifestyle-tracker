-- =============================================================================
-- 2027 — MY YEAR | Complete PostgreSQL & Supabase-Compatible Schema + RLS
-- Note: The live AI Studio app runs on Cloud SQL (PostgreSQL) via Drizzle ORM
-- (see /src/db/schema.ts) with Firebase Auth server-side user isolation.
-- This SQL file mirrors all 12 tables with foreign keys, indexes, and
-- Supabase-ready Row Level Security (RLS) policies for standalone portability.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.users (
  id SERIAL PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT '',
  photo_url TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.user_settings (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL DEFAULT '',
  theme TEXT NOT NULL DEFAULT 'light' CHECK (theme IN ('light', 'dark', 'system')),
  week_start_day INTEGER NOT NULL DEFAULT 1 CHECK (week_start_day IN (0, 1)),
  time_format TEXT NOT NULL DEFAULT '12h' CHECK (time_format IN ('12h', '24h')),
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  notifications_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  daily_reminder_time TEXT NOT NULL DEFAULT '20:00',
  default_categories JSONB NOT NULL DEFAULT '["Personal","College / Studies","Work","Fitness","Health","Learning","Other"]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.goals (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  parent_goal_id INTEGER REFERENCES public.goals(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  why_important TEXT NOT NULL DEFAULT '',
  horizon TEXT NOT NULL DEFAULT 'yearly' CHECK (horizon IN ('daily', 'weekly', 'monthly', 'yearly')),
  target_date TEXT,
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('high', 'medium', 'low')),
  progress_pct INTEGER NOT NULL DEFAULT 0 CHECK (progress_pct BETWEEN 0 AND 100),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'paused')),
  category TEXT NOT NULL DEFAULT 'Personal',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS goals_user_horizon_idx ON public.goals (user_id, horizon);

CREATE TABLE IF NOT EXISTS public.tasks (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  goal_id INTEGER REFERENCES public.goals(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  why_important TEXT NOT NULL DEFAULT '',
  expected_outcome TEXT NOT NULL DEFAULT '',
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('high', 'medium', 'low')),
  category TEXT NOT NULL DEFAULT 'Personal',
  planned_date TEXT NOT NULL,
  planned_time TEXT,
  deadline_time TEXT,
  estimated_minutes INTEGER,
  actual_minutes INTEGER,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'skipped', 'missed')),
  recurrence TEXT NOT NULL DEFAULT 'none' CHECK (recurrence IN ('none', 'daily', 'weekdays', 'weekly', 'custom')),
  recurrence_days JSONB NOT NULL DEFAULT '[]'::jsonb,
  reschedule_count INTEGER NOT NULL DEFAULT 0,
  original_date TEXT,
  reschedule_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS tasks_user_date_idx ON public.tasks (user_id, planned_date);
CREATE INDEX IF NOT EXISTS tasks_user_status_idx ON public.tasks (user_id, status);

CREATE TABLE IF NOT EXISTS public.habits (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  goal_id INTEGER REFERENCES public.goals(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  why_important TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Personal',
  frequency_type TEXT NOT NULL DEFAULT 'daily' CHECK (frequency_type IN ('daily', 'weekly', 'custom')),
  target_days_per_week INTEGER NOT NULL DEFAULT 7 CHECK (target_days_per_week BETWEEN 1 AND 7),
  scheduled_days JSONB NOT NULL DEFAULT '[0,1,2,3,4,5,6]'::jsonb,
  reminder_time TEXT,
  color TEXT NOT NULL DEFAULT 'slate',
  archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS habits_user_idx ON public.habits (user_id);

CREATE TABLE IF NOT EXISTS public.habit_logs (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  habit_id INTEGER NOT NULL REFERENCES public.habits(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  completed BOOLEAN NOT NULL DEFAULT TRUE,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT habit_logs_habit_date_unique UNIQUE (habit_id, date)
);
CREATE INDEX IF NOT EXISTS habit_logs_user_date_idx ON public.habit_logs (user_id, date);

CREATE TABLE IF NOT EXISTS public.reminders (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  task_id INTEGER REFERENCES public.tasks(id) ON DELETE SET NULL,
  habit_id INTEGER REFERENCES public.habits(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  remind_date TEXT,
  remind_time TEXT NOT NULL,
  recurrence TEXT NOT NULL DEFAULT 'daily' CHECK (recurrence IN ('none', 'daily', 'weekdays', 'weekly')),
  recurrence_days JSONB NOT NULL DEFAULT '[0,1,2,3,4,5,6]'::jsonb,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'snoozed', 'completed', 'dismissed')),
  snoozed_until TIMESTAMPTZ,
  last_completed_date TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS reminders_user_idx ON public.reminders (user_id);

CREATE TABLE IF NOT EXISTS public.workouts (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  title TEXT NOT NULL,
  split_type TEXT NOT NULL DEFAULT 'Push',
  went_to_gym BOOLEAN NOT NULL DEFAULT TRUE,
  duration_minutes INTEGER NOT NULL DEFAULT 0 CHECK (duration_minutes >= 0),
  performance_rating INTEGER NOT NULL DEFAULT 4 CHECK (performance_rating BETWEEN 1 AND 5),
  completion_status TEXT NOT NULL DEFAULT 'completed' CHECK (completion_status IN ('planned', 'partial', 'completed')),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS workouts_user_date_idx ON public.workouts (user_id, date);

CREATE TABLE IF NOT EXISTS public.exercises (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  workout_id INTEGER NOT NULL REFERENCES public.workouts(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  sets INTEGER NOT NULL DEFAULT 3 CHECK (sets >= 1),
  reps TEXT NOT NULL DEFAULT '12',
  weight_kg REAL,
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT NOT NULL DEFAULT '',
  order_index INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS exercises_workout_idx ON public.exercises (workout_id);
CREATE INDEX IF NOT EXISTS exercises_user_idx ON public.exercises (user_id);

CREATE TABLE IF NOT EXISTS public.daily_reflections (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  accomplished TEXT NOT NULL DEFAULT '',
  went_wrong TEXT NOT NULL DEFAULT '',
  learned TEXT NOT NULL DEFAULT '',
  grateful_for TEXT NOT NULL DEFAULT '',
  improve_tomorrow TEXT NOT NULL DEFAULT '',
  mood TEXT NOT NULL DEFAULT 'good' CHECK (mood IN ('excellent', 'good', 'normal', 'low', 'bad')),
  energy_level INTEGER NOT NULL DEFAULT 3 CHECK (energy_level BETWEEN 1 AND 5),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT daily_reflections_user_date_unique UNIQUE (user_id, date)
);

CREATE TABLE IF NOT EXISTS public.weekly_reviews (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  week_start_date TEXT NOT NULL,
  week_end_date TEXT NOT NULL,
  accomplished TEXT NOT NULL DEFAULT '',
  failed_to_complete TEXT NOT NULL DEFAULT '',
  consistent_habits TEXT NOT NULL DEFAULT '',
  needs_improvement TEXT NOT NULL DEFAULT '',
  next_week_focus TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT weekly_reviews_user_week_unique UNIQUE (user_id, week_start_date)
);

CREATE TABLE IF NOT EXISTS public.monthly_reviews (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  month_key TEXT NOT NULL,
  biggest_achievements TEXT NOT NULL DEFAULT '',
  improved TEXT NOT NULL DEFAULT '',
  struggled_with TEXT NOT NULL DEFAULT '',
  maintained_habits TEXT NOT NULL DEFAULT '',
  change_next_month TEXT NOT NULL DEFAULT '',
  top_priorities TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT monthly_reviews_user_month_unique UNIQUE (user_id, month_key)
);

CREATE TABLE IF NOT EXISTS public.daily_plans (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  focus_task_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  available_start TEXT NOT NULL DEFAULT '08:00',
  available_end TEXT NOT NULL DEFAULT '20:00',
  morning_intention TEXT NOT NULL DEFAULT '',
  evening_summary TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT daily_plans_user_date_unique UNIQUE (user_id, date)
);

CREATE TABLE IF NOT EXISTS public.workout_splits (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  target_days_per_week INTEGER NOT NULL DEFAULT 1 CHECK (target_days_per_week BETWEEN 1 AND 7),
  template_exercises JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT workout_splits_user_name_unique UNIQUE (user_id, name)
);

CREATE TABLE IF NOT EXISTS public.exercise_library (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  muscle_group TEXT NOT NULL DEFAULT 'Full Body',
  equipment TEXT NOT NULL DEFAULT 'Barbell',
  default_sets INTEGER NOT NULL DEFAULT 3 CHECK (default_sets BETWEEN 1 AND 50),
  default_reps TEXT NOT NULL DEFAULT '10',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT exercise_library_user_name_unique UNIQUE (user_id, name)
);

-- =============================================================================
-- Row Level Security (RLS) Policies (Supabase auth.uid() mapping)
-- =============================================================================

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.habits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.habit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_reflections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.weekly_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monthly_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_splits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exercise_library ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users_self_access" ON public.users
  FOR ALL USING (uid = auth.uid()::text) WITH CHECK (uid = auth.uid()::text);

CREATE POLICY "user_settings_owner_access" ON public.user_settings
  FOR ALL
  USING (user_id IN (SELECT id FROM public.users WHERE uid = auth.uid()::text))
  WITH CHECK (user_id IN (SELECT id FROM public.users WHERE uid = auth.uid()::text));

CREATE POLICY "goals_owner_access" ON public.goals
  FOR ALL
  USING (user_id IN (SELECT id FROM public.users WHERE uid = auth.uid()::text))
  WITH CHECK (user_id IN (SELECT id FROM public.users WHERE uid = auth.uid()::text));

CREATE POLICY "tasks_owner_access" ON public.tasks
  FOR ALL
  USING (user_id IN (SELECT id FROM public.users WHERE uid = auth.uid()::text))
  WITH CHECK (user_id IN (SELECT id FROM public.users WHERE uid = auth.uid()::text));

CREATE POLICY "habits_owner_access" ON public.habits
  FOR ALL
  USING (user_id IN (SELECT id FROM public.users WHERE uid = auth.uid()::text))
  WITH CHECK (user_id IN (SELECT id FROM public.users WHERE uid = auth.uid()::text));

CREATE POLICY "habit_logs_owner_access" ON public.habit_logs
  FOR ALL
  USING (user_id IN (SELECT id FROM public.users WHERE uid = auth.uid()::text))
  WITH CHECK (user_id IN (SELECT id FROM public.users WHERE uid = auth.uid()::text));

CREATE POLICY "reminders_owner_access" ON public.reminders
  FOR ALL
  USING (user_id IN (SELECT id FROM public.users WHERE uid = auth.uid()::text))
  WITH CHECK (user_id IN (SELECT id FROM public.users WHERE uid = auth.uid()::text));

CREATE POLICY "workouts_owner_access" ON public.workouts
  FOR ALL
  USING (user_id IN (SELECT id FROM public.users WHERE uid = auth.uid()::text))
  WITH CHECK (user_id IN (SELECT id FROM public.users WHERE uid = auth.uid()::text));

CREATE POLICY "exercises_owner_access" ON public.exercises
  FOR ALL
  USING (user_id IN (SELECT id FROM public.users WHERE uid = auth.uid()::text))
  WITH CHECK (user_id IN (SELECT id FROM public.users WHERE uid = auth.uid()::text));

CREATE POLICY "daily_reflections_owner_access" ON public.daily_reflections
  FOR ALL
  USING (user_id IN (SELECT id FROM public.users WHERE uid = auth.uid()::text))
  WITH CHECK (user_id IN (SELECT id FROM public.users WHERE uid = auth.uid()::text));

CREATE POLICY "weekly_reviews_owner_access" ON public.weekly_reviews
  FOR ALL
  USING (user_id IN (SELECT id FROM public.users WHERE uid = auth.uid()::text))
  WITH CHECK (user_id IN (SELECT id FROM public.users WHERE uid = auth.uid()::text));

CREATE POLICY "monthly_reviews_owner_access" ON public.monthly_reviews
  FOR ALL
  USING (user_id IN (SELECT id FROM public.users WHERE uid = auth.uid()::text))
  WITH CHECK (user_id IN (SELECT id FROM public.users WHERE uid = auth.uid()::text));

CREATE POLICY "daily_plans_owner_access" ON public.daily_plans
  FOR ALL
  USING (user_id IN (SELECT id FROM public.users WHERE uid = auth.uid()::text))
  WITH CHECK (user_id IN (SELECT id FROM public.users WHERE uid = auth.uid()::text));

CREATE POLICY "workout_splits_owner_access" ON public.workout_splits
  FOR ALL
  USING (user_id IN (SELECT id FROM public.users WHERE uid = auth.uid()::text))
  WITH CHECK (user_id IN (SELECT id FROM public.users WHERE uid = auth.uid()::text));

CREATE POLICY "exercise_library_owner_access" ON public.exercise_library
  FOR ALL
  USING (user_id IN (SELECT id FROM public.users WHERE uid = auth.uid()::text))
  WITH CHECK (user_id IN (SELECT id FROM public.users WHERE uid = auth.uid()::text));
