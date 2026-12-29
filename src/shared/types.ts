export type Priority = 'high' | 'medium' | 'low';
export type TaskStatus = 'pending' | 'completed' | 'skipped' | 'missed';
export type Recurrence = 'none' | 'daily' | 'weekdays' | 'weekly' | 'custom';
export type GoalHorizon = 'daily' | 'weekly' | 'monthly' | 'yearly';
export type GoalStatus = 'active' | 'completed' | 'paused';
export type HabitFrequency = 'daily' | 'weekly' | 'custom';
export type BuiltInWorkoutSplit =
  | 'Push'
  | 'Pull'
  | 'Legs'
  | 'Upper Body'
  | 'Lower Body'
  | 'Full Body'
  | 'Custom';
export type WorkoutSplit = string;
export type WorkoutCompletion = 'planned' | 'partial' | 'completed';
export type MoodType = 'excellent' | 'good' | 'normal' | 'low' | 'bad';
export type ThemeMode = 'light' | 'dark' | 'system';

export const DEFAULT_CATEGORIES = [
  'Personal',
  'College / Studies',
  'Work',
  'Fitness',
  'Health',
  'Learning',
  'Other',
];

export const WORKOUT_SPLITS: BuiltInWorkoutSplit[] = [
  'Push',
  'Pull',
  'Legs',
  'Upper Body',
  'Lower Body',
  'Full Body',
  'Custom',
];

export const MUSCLE_GROUPS = [
  'Chest',
  'Back',
  'Shoulders',
  'Legs',
  'Biceps',
  'Triceps',
  'Core',
  'Cardio',
  'Full Body',
] as const;

export const EQUIPMENT_TYPES = [
  'Barbell',
  'Dumbbell',
  'Machine',
  'Cable',
  'Bodyweight',
  'Kettlebell',
  'Resistance Band',
  'Cardio Machine',
  'Other',
] as const;

export interface RescheduleEntry {
  from: string;
  to: string;
  at: string;
}

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  photoUrl: string;
}

export interface UserSettings {
  id: number;
  userId: number;
  displayName: string;
  theme: ThemeMode;
  weekStartDay: number;
  timeFormat: '12h' | '24h';
  timezone: string;
  notificationsEnabled: boolean;
  dailyReminderTime: string;
  defaultCategories: string[];
  updatedAt: string;
}

export interface Goal {
  id: number;
  userId: number;
  parentGoalId: number | null;
  title: string;
  description: string;
  whyImportant: string;
  horizon: GoalHorizon;
  targetDate: string | null;
  priority: Priority;
  progressPct: number;
  status: GoalStatus;
  category: string;
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: number;
  userId: number;
  goalId: number | null;
  title: string;
  description: string;
  whyImportant: string;
  expectedOutcome: string;
  priority: Priority;
  category: string;
  plannedDate: string;
  plannedTime: string | null;
  deadlineTime: string | null;
  estimatedMinutes: number | null;
  actualMinutes: number | null;
  status: TaskStatus;
  recurrence: Recurrence;
  recurrenceDays: number[];
  rescheduleCount: number;
  originalDate: string | null;
  rescheduleHistory: RescheduleEntry[];
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Habit {
  id: number;
  userId: number;
  goalId: number | null;
  title: string;
  description: string;
  whyImportant: string;
  category: string;
  frequencyType: HabitFrequency;
  targetDaysPerWeek: number;
  scheduledDays: number[];
  reminderTime: string | null;
  color: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HabitLog {
  id: number;
  userId: number;
  habitId: number;
  date: string;
  completed: boolean;
  note: string;
  createdAt: string;
}

export interface Reminder {
  id: number;
  userId: number;
  taskId: number | null;
  habitId: number | null;
  title: string;
  message: string;
  remindDate: string | null;
  remindTime: string;
  recurrence: 'none' | 'daily' | 'weekdays' | 'weekly';
  recurrenceDays: number[];
  status: 'active' | 'snoozed' | 'completed' | 'dismissed';
  snoozedUntil: string | null;
  lastCompletedDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Exercise {
  id: number;
  userId: number;
  workoutId: number;
  name: string;
  sets: number;
  reps: string;
  weightKg: number | null;
  completed: boolean;
  notes: string;
  orderIndex: number;
  createdAt: string;
}

export interface Workout {
  id: number;
  userId: number;
  date: string;
  title: string;
  splitType: WorkoutSplit;
  wentToGym: boolean;
  durationMinutes: number;
  performanceRating: number;
  completionStatus: WorkoutCompletion;
  notes: string;
  createdAt: string;
  updatedAt: string;
  exercises: Exercise[];
}

export interface DailyReflection {
  id: number;
  userId: number;
  date: string;
  accomplished: string;
  wentWrong: string;
  learned: string;
  gratefulFor: string;
  improveTomorrow: string;
  mood: MoodType;
  energyLevel: number;
  updatedAt: string;
}

export interface WeeklyReview {
  id: number;
  userId: number;
  weekStartDate: string;
  weekEndDate: string;
  accomplished: string;
  failedToComplete: string;
  consistentHabits: string;
  needsImprovement: string;
  nextWeekFocus: string;
  updatedAt: string;
}

export interface MonthlyReview {
  id: number;
  userId: number;
  monthKey: string;
  biggestAchievements: string;
  improved: string;
  struggledWith: string;
  maintainedHabits: string;
  changeNextMonth: string;
  topPriorities: string;
  updatedAt: string;
}

export interface DailyPlan {
  id: number;
  userId: number;
  date: string;
  focusTaskIds: number[];
  availableStart: string;
  availableEnd: string;
  morningIntention: string;
  eveningSummary: string;
  updatedAt: string;
}

export interface SplitTemplateExercise {
  name: string;
  sets: number;
  reps: string;
}

export interface WorkoutSplitRecord {
  id: number;
  userId: number;
  name: string;
  description: string;
  targetDaysPerWeek: number;
  templateExercises: SplitTemplateExercise[];
  createdAt: string;
}

export interface ExerciseLibraryItem {
  id: number;
  userId: number;
  name: string;
  muscleGroup: string;
  equipment: string;
  defaultSets: number;
  defaultReps: string;
  notes: string;
  createdAt: string;
}

export interface BootstrapPayload {
  user: UserProfile;
  settings: UserSettings;
  tasks: Task[];
  habits: Habit[];
  habitLogs: HabitLog[];
  reminders: Reminder[];
  goals: Goal[];
  workouts: Workout[];
  dailyReflections: DailyReflection[];
  weeklyReviews: WeeklyReview[];
  monthlyReviews: MonthlyReview[];
  dailyPlans: DailyPlan[];
  workoutSplits: WorkoutSplitRecord[];
  exerciseLibrary: ExerciseLibraryItem[];
}

export type NavSection =
  | 'dashboard'
  | 'planner'
  | 'tasks'
  | 'habits'
  | 'calendar'
  | 'fitness'
  | 'goals'
  | 'weekly'
  | 'monthly'
  | 'year-review'
  | 'journal'
  | 'settings';
