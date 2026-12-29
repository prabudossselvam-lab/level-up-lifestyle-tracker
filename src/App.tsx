import React from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, logOut } from './lib/firebase.ts';
import { api } from './lib/api.ts';
import type {
  BootstrapPayload,
  DailyPlan,
  NavSection,
  Reminder,
  Task,
  TaskStatus,
  ThemeMode,
} from './shared/types.ts';
import {
  computeHabitStats,
  getNowTimeInTz,
  getTodayInTz,
  isHabitScheduledOnDate,
  isReminderDueOnDate,
} from './shared/date.ts';
import { SignInView } from './components/SignInView.tsx';
import { AppShell } from './components/AppShell.tsx';
import { TaskModal } from './components/TaskModal.tsx';
import { OnboardingModal } from './components/OnboardingModal.tsx';
import { ToastViewport, type ToastItem } from './components/Toast.tsx';
import { DashboardView } from './components/views/DashboardView.tsx';

const PlannerView = React.lazy(() =>
  import('./components/views/PlannerView.tsx').then((m) => ({ default: m.PlannerView })),
);
const TasksView = React.lazy(() =>
  import('./components/views/TasksView.tsx').then((m) => ({ default: m.TasksView })),
);
const HabitsView = React.lazy(() =>
  import('./components/views/HabitsView.tsx').then((m) => ({ default: m.HabitsView })),
);
const CalendarView = React.lazy(() =>
  import('./components/views/CalendarView.tsx').then((m) => ({ default: m.CalendarView })),
);
const FitnessView = React.lazy(() =>
  import('./components/views/FitnessView.tsx').then((m) => ({ default: m.FitnessView })),
);
const GoalsView = React.lazy(() =>
  import('./components/views/GoalsView.tsx').then((m) => ({ default: m.GoalsView })),
);
const WeeklyView = React.lazy(() =>
  import('./components/views/WeeklyView.tsx').then((m) => ({ default: m.WeeklyView })),
);
const MonthlyView = React.lazy(() =>
  import('./components/views/MonthlyView.tsx').then((m) => ({ default: m.MonthlyView })),
);
const YearInReviewView = React.lazy(() =>
  import('./components/views/YearInReviewView.tsx').then((m) => ({ default: m.YearInReviewView })),
);
const JournalView = React.lazy(() =>
  import('./components/views/JournalView.tsx').then((m) => ({ default: m.JournalView })),
);
const SettingsView = React.lazy(() =>
  import('./components/views/SettingsView.tsx').then((m) => ({ default: m.SettingsView })),
);

function ViewFallback() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-14 w-64 rounded-xl bg-slate-200/70 dark:bg-slate-800/70" />
      <div className="h-64 rounded-2xl border border-slate-200/70 bg-white dark:border-slate-800/70 dark:bg-slate-900" />
    </div>
  );
}

function safeGetStorage(key: string): string | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeSetStorage(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined') window.localStorage.setItem(key, value);
  } catch {
    // ignore storage errors in private/restricted browsers
  }
}

function applyThemeClass(mode: ThemeMode): boolean {
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = mode === 'dark' || (mode === 'system' && prefersDark);
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', isDark);
  }
  return isDark;
}

export default function App() {
  const [authReady, setAuthReady] = React.useState(false);
  const [fbUser, setFbUser] = React.useState<FirebaseUser | null>(null);
  const [data, setData] = React.useState<BootstrapPayload | null>(null);
  const [loadingData, setLoadingData] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);
  const toastIdRef = React.useRef(1);

  const [section, setSection] = React.useState<NavSection>('dashboard');
  const [plannerInitialDate, setPlannerInitialDate] = React.useState<string | undefined>(undefined);
  const [onboardingOpen, setOnboardingOpen] = React.useState(false);
  const [isDark, setIsDark] = React.useState(() => {
    const saved = safeGetStorage('theme-pref') as ThemeMode | null;
    return applyThemeClass(saved ?? 'dark');
  });

  // Task modal state
  const [taskModalOpen, setTaskModalOpen] = React.useState(false);
  const [editingTask, setEditingTask] = React.useState<Task | null>(null);
  const [taskModalDate, setTaskModalDate] = React.useState(() =>
    getTodayInTz('Asia/Kolkata'),
  );
  const [savingTask, setSavingTask] = React.useState(false);

  // Reminder alert tracking
  const [activeBanner, setActiveBanner] = React.useState<Reminder | null>(null);
  const notifiedKeysRef = React.useRef<Set<string>>(new Set());

  const pushToast = React.useCallback((tone: ToastItem['tone'], message: string) => {
    const id = toastIdRef.current++;
    setToasts((prev) => [...prev.slice(-2), { id, tone, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2800);
  }, []);

  const dismissToast = React.useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const loadWorkspace = React.useCallback(async () => {
    setLoadingData(true);
    setLoadError(null);
    try {
      const payload = await api.bootstrap();
      setData(payload);
      const mode = payload.settings.theme as ThemeMode;
      safeSetStorage('theme-pref', mode);
      setIsDark(applyThemeClass(mode));
      const isEmptyWorkspace =
        payload.tasks.length === 0 &&
        payload.habits.length === 0 &&
        payload.goals.length === 0 &&
        payload.workouts.length === 0 &&
        payload.dailyReflections.length === 0 &&
        payload.workoutSplits.length === 0;
      const alreadyOnboarded = safeGetStorage(`onboarding-done:${payload.user.uid}`) === '1';
      if (isEmptyWorkspace && !alreadyOnboarded) {
        setOnboardingOpen(true);
      }
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load your workspace.',
      );
    } finally {
      setLoadingData(false);
    }
  }, []);

  React.useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFbUser(user);
      setAuthReady(true);
      if (user) {
        void loadWorkspace();
      } else {
        setData(null);
        setActiveBanner(null);
        notifiedKeysRef.current.clear();
      }
    });
    return () => unsub();
  }, [loadWorkspace]);

  // Listen for OS theme changes when set to 'system'
  React.useEffect(() => {
    if (!data || data.settings.theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setIsDark(applyThemeClass('system'));
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [data]);

  const timezone = data?.settings.timezone || 'Asia/Kolkata';
  const today = getTodayInTz(timezone);

  // Global keyboard shortcut: 'N' to open quick-add task modal
  React.useEffect(() => {
    if (!fbUser || !data) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (taskModalOpen || onboardingOpen) return;
      if (document.querySelector('[role="dialog"]')) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        setEditingTask(null);
        setTaskModalDate(today);
        setTaskModalOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fbUser, data, today, taskModalOpen, onboardingOpen]);

  // Check active and expired-snooze reminders every 20 seconds while app is open
  React.useEffect(() => {
    if (!data) return;
    const canNotify = data.settings.notificationsEnabled;
    const checkReminders = () => {
      const nowMs = Date.now();
      const curDate = getTodayInTz(timezone);
      const curTime = getNowTimeInTz(timezone);
      for (const rem of data.reminders) {
        if (rem.status === 'completed' || rem.status === 'dismissed') continue;
        if (rem.lastCompletedDate === curDate) continue;

        if (rem.status === 'snoozed' && rem.snoozedUntil) {
          const snoozeMs = new Date(rem.snoozedUntil).getTime();
          if (snoozeMs > nowMs) continue;
          const snoozeKey = `${rem.id}:snooze:${rem.snoozedUntil}`;
          if (!notifiedKeysRef.current.has(snoozeKey)) {
            notifiedKeysRef.current.add(snoozeKey);
            setActiveBanner(rem);
            if (
              canNotify &&
              typeof window !== 'undefined' &&
              'Notification' in window &&
              Notification.permission === 'granted'
            ) {
              try {
                new Notification(`LEVEL UP — ${rem.title}`, {
                  body: rem.message || 'Snoozed reminder from LEVEL UP.',
                });
              } catch {
                // ignore notification constructor failures
              }
            }
          }
          continue;
        }

        if (!isReminderDueOnDate(rem, curDate)) continue;
        const key = `${rem.id}:${curDate}:${curTime}`;
        if (rem.remindTime === curTime && !notifiedKeysRef.current.has(key)) {
          notifiedKeysRef.current.add(key);
          setActiveBanner(rem);
          if (
            canNotify &&
            typeof window !== 'undefined' &&
            'Notification' in window &&
            Notification.permission === 'granted'
          ) {
            try {
              new Notification(`LEVEL UP — ${rem.title}`, {
                body: rem.message || 'Scheduled reminder from LEVEL UP.',
              });
            } catch {
              // ignore notification constructor failures
            }
          }
        }
      }
    };
    checkReminders();
    const timer = window.setInterval(checkReminders, 20000);
    return () => window.clearInterval(timer);
  }, [data, timezone]);

  const runAction = async <T,>(fn: () => Promise<T>, successMsg?: string): Promise<T> => {
    try {
      const result = await fn();
      if (successMsg) pushToast('success', successMsg);
      return result;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Operation failed. Please try again.';
      pushToast('error', message);
      throw err;
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen lifeos-canvas flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="font-display text-sm font-extrabold tracking-tight lifeos-text-gradient">
            LEVEL UP
          </div>
          <div className="h-1 w-32 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div className="h-full w-1/2 animate-pulse rounded-full lifeos-bar-cyan" />
          </div>
        </div>
      </div>
    );
  }

  if (!fbUser) {
    return <SignInView />;
  }

  if (loadingData && !data) {
    return (
      <div className="min-h-screen lifeos-canvas flex">
        <aside className="hidden lg:flex lg:w-64 lg:flex-col border-r lifeos-chrome p-5 space-y-5">
          <div className="h-5 w-32 rounded bg-slate-200/80 dark:bg-cyan-500/15 animate-pulse" />
          <div className="space-y-2.5 pt-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-8 rounded-xl bg-slate-200/60 dark:bg-white/[0.04] animate-pulse" />
            ))}
          </div>
        </aside>
        <div className="flex-1 flex flex-col">
          <div className="h-16 border-b lifeos-chrome px-6 flex items-center justify-between">
            <div className="h-4 w-28 rounded bg-slate-200/80 dark:bg-cyan-500/15 animate-pulse" />
            <div className="h-8 w-24 rounded-xl bg-slate-200/80 dark:bg-pink-500/20 animate-pulse" />
          </div>
          <div className="p-6 lg:p-8 mx-auto w-full max-w-7xl space-y-6">
            <div className="h-28 rounded-2xl lifeos-card animate-pulse" />
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="h-72 rounded-2xl lifeos-card-cyan animate-pulse" />
              <div className="h-72 rounded-2xl lifeos-card-violet animate-pulse" />
              <div className="h-72 rounded-2xl lifeos-card-pink animate-pulse" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-slate-50 p-6 text-center dark:bg-slate-950">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 max-w-md w-full dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Could not load your workspace
          </h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            {loadError ?? 'Please check your connection and try again.'}
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => void loadWorkspace()}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => void logOut()}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const { settings } = data;
  const displayName = settings.displayName || data.user.displayName || fbUser.displayName || '';
  const categories =
    settings.defaultCategories.length > 0
      ? settings.defaultCategories
      : ['Personal', 'College / Studies', 'Work', 'Fitness', 'Health', 'Learning', 'Other'];

  const pendingTodayCount = data.tasks.filter(
    (t) => t.plannedDate === today && t.status === 'pending',
  ).length;
  const habitsRemainingToday = data.habits
    .filter((h) => !h.archived && isHabitScheduledOnDate(h, today))
    .filter(
      (h) => !computeHabitStats(h, data.habitLogs, today, settings.weekStartDay).completedToday,
    ).length;

  const handleToggleTheme = async () => {
    const nextMode: ThemeMode = isDark ? 'light' : 'dark';
    safeSetStorage('theme-pref', nextMode);
    setIsDark(applyThemeClass(nextMode));
    try {
      const res = await api.updateSettings({ theme: nextMode });
      setData((prev) => (prev ? { ...prev, settings: res.settings } : prev));
    } catch {
      // keep local toggle responsive
    }
  };

  const openNewTask = (date?: string) => {
    setEditingTask(null);
    setTaskModalDate(date ?? today);
    setTaskModalOpen(true);
  };

  const openEditTask = (task: Task) => {
    setEditingTask(task);
    setTaskModalDate(task.plannedDate);
    setTaskModalOpen(true);
  };

  const sortTasks = (list: Task[]) =>
    [...list].sort((a, b) => {
      if (a.plannedDate !== b.plannedDate) return a.plannedDate.localeCompare(b.plannedDate);
      const ta = a.plannedTime ?? '99:99';
      const tb = b.plannedTime ?? '99:99';
      if (ta !== tb) return ta.localeCompare(tb);
      return b.id - a.id;
    });

  const handleQuickCreateInline = async (title: string, date: string) => {
    const res = await runAction(
      () =>
        api.createTask({
          title,
          plannedDate: date,
          category: categories[0] ?? 'Personal',
          priority: 'medium',
        }),
      'Task added',
    );
    setData((prev) =>
      prev ? { ...prev, tasks: sortTasks([res.task, ...prev.tasks]) } : prev,
    );
  };

  const handleSaveTask = async (
    payload: Partial<Task> & { title: string; plannedDate: string; rescheduleTo?: string },
    existingId?: number,
  ) => {
    setSavingTask(true);
    try {
      if (existingId) {
        const res = await runAction(
          () => api.updateTask(existingId, payload),
          'Task updated',
        );
        setData((prev) =>
          prev
            ? {
                ...prev,
                tasks: sortTasks(prev.tasks.map((t) => (t.id === existingId ? res.task : t))),
              }
            : prev,
        );
      } else {
        const res = await runAction(() => api.createTask(payload), 'Task created');
        setData((prev) =>
          prev ? { ...prev, tasks: sortTasks([res.task, ...prev.tasks]) } : prev,
        );
      }
    } finally {
      setSavingTask(false);
    }
  };

  const handleUpdateTaskStatus = async (task: Task, status: TaskStatus) => {
    const label =
      status === 'completed'
        ? 'Task completed'
        : status === 'skipped'
          ? 'Marked as skipped'
          : status === 'missed'
            ? 'Marked as missed'
            : 'Task reopened';
    const res = await runAction(() => api.updateTask(task.id, { status }), label);
    setData((prev) =>
      prev
        ? { ...prev, tasks: prev.tasks.map((t) => (t.id === task.id ? res.task : t)) }
        : prev,
    );
  };

  const handleRescheduleTask = async (task: Task, newDate: string) => {
    const res = await runAction(
      () => api.updateTask(task.id, { plannedDate: newDate, rescheduleTo: newDate }),
      'Task rescheduled',
    );
    setData((prev) =>
      prev
        ? {
            ...prev,
            tasks: sortTasks(prev.tasks.map((t) => (t.id === task.id ? res.task : t))),
          }
        : prev,
    );
  };

  const handleDeleteTask = async (id: number) => {
    await runAction(() => api.deleteTask(id), 'Task deleted');
    setData((prev) =>
      prev
        ? {
            ...prev,
            tasks: prev.tasks.filter((t) => t.id !== id),
            reminders: prev.reminders.map((r) =>
              r.taskId === id ? { ...r, taskId: null } : r,
            ),
            dailyPlans: prev.dailyPlans.map((p) =>
              p.focusTaskIds.includes(id)
                ? { ...p, focusTaskIds: p.focusTaskIds.filter((fid) => fid !== id) }
                : p,
            ),
          }
        : prev,
    );
  };

  const handleSaveDailyPlan = async (
    payload: Omit<DailyPlan, 'id' | 'userId' | 'updatedAt'>,
    silent = false,
  ) => {
    const res = await runAction(
      () => api.saveDailyPlan(payload),
      silent ? undefined : 'Daily plan saved',
    );
    setData((prev) => {
      if (!prev) return prev;
      const others = prev.dailyPlans.filter((p) => p.date !== res.dailyPlan.date);
      return {
        ...prev,
        dailyPlans: [res.dailyPlan, ...others].sort((a, b) =>
          b.date.localeCompare(a.date),
        ),
      };
    });
  };

  const openPlanner = (date?: string) => {
    setPlannerInitialDate(date ?? today);
    setSection('planner');
  };

  const handleToggleHabitLog = async (habitId: number, date: string, completed: boolean) => {
    const res = await runAction(() => api.toggleHabitLog(habitId, date, completed));
    setData((prev) => {
      if (!prev) return prev;
      const filtered = prev.habitLogs.filter(
        (l) => !(l.habitId === habitId && l.date === date),
      );
      return { ...prev, habitLogs: [res.habitLog, ...filtered] };
    });
  };

  return (
    <AppShell
      active={section}
      onNavigate={setSection}
      onQuickAddTask={() => openNewTask(today)}
      onSignOut={() => void logOut()}
      isDark={isDark}
      onToggleTheme={() => void handleToggleTheme()}
      displayName={displayName}
      email={data.user.email}
      pendingTodayCount={pendingTodayCount}
      habitsRemainingToday={habitsRemainingToday}
      dueReminderBanner={
        activeBanner
          ? { id: activeBanner.id, title: activeBanner.title, message: activeBanner.message }
          : null
      }
      onDismissBanner={() => setActiveBanner(null)}
      onSnoozeBanner={async () => {
        if (!activeBanner) return;
        const until = new Date(Date.now() + 15 * 60000).toISOString();
        const res = await runAction(
          () => api.updateReminder(activeBanner.id, { status: 'snoozed', snoozedUntil: until }),
          'Reminder snoozed for 15 minutes',
        );
        setData((prev) =>
          prev
            ? {
                ...prev,
                reminders: prev.reminders.map((r) =>
                  r.id === res.reminder.id ? res.reminder : r,
                ),
              }
            : prev,
        );
        setActiveBanner(null);
      }}
      onDoneBanner={async () => {
        if (!activeBanner) return;
        const res = await runAction(
          () =>
            api.updateReminder(activeBanner.id, {
              status: activeBanner.recurrence === 'none' ? 'completed' : 'active',
              lastCompletedDate: today,
              snoozedUntil: null,
            }),
          'Reminder completed',
        );
        setData((prev) =>
          prev
            ? {
                ...prev,
                reminders: prev.reminders.map((r) =>
                  r.id === res.reminder.id ? res.reminder : r,
                ),
              }
            : prev,
        );
        setActiveBanner(null);
      }}
    >
      {section === 'dashboard' && (
        <DashboardView
          displayName={displayName}
          today={today}
          timezone={timezone}
          weekStartDay={settings.weekStartDay}
          timeFormat={settings.timeFormat}
          isDark={isDark}
          tasks={data.tasks}
          habits={data.habits}
          habitLogs={data.habitLogs}
          reminders={data.reminders}
          workouts={data.workouts}
          goals={data.goals}
          dailyPlans={data.dailyPlans}
          dailyReflections={data.dailyReflections}
          onNavigate={setSection}
          onOpenPlanner={openPlanner}
          onQuickAddTask={() => openNewTask(today)}
          onQuickCreateInline={handleQuickCreateInline}
          onEditTask={openEditTask}
          onToggleTaskComplete={(t) =>
            handleUpdateTaskStatus(t, t.status === 'completed' ? 'pending' : 'completed')
          }
          onToggleHabitToday={(h, c) => handleToggleHabitLog(h.id, today, c)}
        />
      )}

      <React.Suspense fallback={<ViewFallback />}>
      {section === 'planner' && (
        <PlannerView
          today={today}
          timezone={timezone}
          timeFormat={settings.timeFormat}
          categories={categories}
          tasks={data.tasks}
          dailyPlans={data.dailyPlans}
          initialDate={plannerInitialDate}
          onNavigate={setSection}
          onCreateTaskQuick={async (payload) => {
            const res = await runAction(() => api.createTask(payload), 'Task added');
            setData((prev) =>
              prev ? { ...prev, tasks: sortTasks([res.task, ...prev.tasks]) } : prev,
            );
          }}
          onOpenNewTaskModal={(d) => openNewTask(d)}
          onEditTask={openEditTask}
          onUpdateTask={async (task, patch, successMsg) => {
            const res = await runAction(
              () => api.updateTask(task.id, patch),
              successMsg,
            );
            setData((prev) =>
              prev
                ? {
                    ...prev,
                    tasks: sortTasks(
                      prev.tasks.map((t) => (t.id === task.id ? res.task : t)),
                    ),
                  }
                : prev,
            );
          }}
          onSaveDailyPlan={handleSaveDailyPlan}
        />
      )}

      {section === 'tasks' && (
        <TasksView
          today={today}
          timeFormat={settings.timeFormat}
          categories={categories}
          goals={data.goals}
          tasks={data.tasks}
          onCreateTask={(d) => openNewTask(d)}
          onQuickCreateInline={handleQuickCreateInline}
          onEditTask={openEditTask}
          onUpdateStatus={handleUpdateTaskStatus}
          onReschedule={handleRescheduleTask}
          onDeleteTask={handleDeleteTask}
        />
      )}

      {section === 'habits' && (
        <HabitsView
          today={today}
          weekStartDay={settings.weekStartDay}
          categories={categories}
          goals={data.goals}
          habits={data.habits}
          habitLogs={data.habitLogs}
          onCreateHabit={async (payload) => {
            const res = await runAction(() => api.createHabit(payload), 'Habit created');
            setData((prev) =>
              prev ? { ...prev, habits: [...prev.habits, res.habit] } : prev,
            );
          }}
          onUpdateHabit={async (id, payload) => {
            const res = await runAction(() => api.updateHabit(id, payload), 'Habit updated');
            setData((prev) =>
              prev
                ? {
                    ...prev,
                    habits: prev.habits.map((h) => (h.id === id ? res.habit : h)),
                  }
                : prev,
            );
          }}
          onDeleteHabit={async (id) => {
            await runAction(() => api.deleteHabit(id), 'Habit deleted');
            setData((prev) =>
              prev
                ? {
                    ...prev,
                    habits: prev.habits.filter((h) => h.id !== id),
                    habitLogs: prev.habitLogs.filter((l) => l.habitId !== id),
                    reminders: prev.reminders.map((r) =>
                      r.habitId === id ? { ...r, habitId: null } : r,
                    ),
                  }
                : prev,
            );
          }}
          onToggleLog={handleToggleHabitLog}
        />
      )}

      {section === 'calendar' && (
        <CalendarView
          today={today}
          weekStartDay={settings.weekStartDay}
          timeFormat={settings.timeFormat}
          tasks={data.tasks}
          habits={data.habits}
          habitLogs={data.habitLogs}
          workouts={data.workouts}
          reflections={data.dailyReflections}
          onCreateTaskOnDate={(d) => openNewTask(d)}
          onEditTask={openEditTask}
        />
      )}

      {section === 'fitness' && (
        <FitnessView
          today={today}
          weekStartDay={settings.weekStartDay}
          isDark={isDark}
          workouts={data.workouts}
          workoutSplits={data.workoutSplits}
          exerciseLibrary={data.exerciseLibrary}
          onCreateWorkout={async (payload) => {
            const res = await runAction(() => api.createWorkout(payload), 'Workout logged');
            setData((prev) =>
              prev
                ? {
                    ...prev,
                    workouts: [res.workout, ...prev.workouts].sort((a, b) =>
                      a.date !== b.date ? b.date.localeCompare(a.date) : b.id - a.id,
                    ),
                  }
                : prev,
            );
          }}
          onUpdateWorkout={async (id, payload) => {
            const res = await runAction(() => api.updateWorkout(id, payload), 'Workout updated');
            setData((prev) =>
              prev
                ? {
                    ...prev,
                    workouts: prev.workouts
                      .map((w) => (w.id === id ? res.workout : w))
                      .sort((a, b) =>
                        a.date !== b.date ? b.date.localeCompare(a.date) : b.id - a.id,
                      ),
                  }
                : prev,
            );
          }}
          onDeleteWorkout={async (id) => {
            await runAction(() => api.deleteWorkout(id), 'Workout deleted');
            setData((prev) =>
              prev ? { ...prev, workouts: prev.workouts.filter((w) => w.id !== id) } : prev,
            );
          }}
          onToggleExercise={async (exerciseId, completed) => {
            const res = await runAction(() => api.toggleExercise(exerciseId, completed));
            setData((prev) =>
              prev
                ? {
                    ...prev,
                    workouts: prev.workouts.map((w) => ({
                      ...w,
                      exercises: w.exercises.map((e) =>
                        e.id === exerciseId ? res.exercise : e,
                      ),
                    })),
                  }
                : prev,
            );
          }}
          onCreateSplit={async (payload) => {
            const res = await runAction(() => api.createWorkoutSplit(payload), 'Split created');
            setData((prev) =>
              prev
                ? {
                    ...prev,
                    workoutSplits: [...prev.workoutSplits, res.workoutSplit].sort((a, b) =>
                      a.name.localeCompare(b.name),
                    ),
                  }
                : prev,
            );
          }}
          onUpdateSplit={async (id, payload) => {
            const res = await runAction(() => api.updateWorkoutSplit(id, payload), 'Split updated');
            setData((prev) =>
              prev
                ? {
                    ...prev,
                    workoutSplits: prev.workoutSplits
                      .map((s) => (s.id === id ? res.workoutSplit : s))
                      .sort((a, b) => a.name.localeCompare(b.name)),
                  }
                : prev,
            );
          }}
          onDeleteSplit={async (id) => {
            await runAction(() => api.deleteWorkoutSplit(id), 'Split deleted');
            setData((prev) =>
              prev
                ? { ...prev, workoutSplits: prev.workoutSplits.filter((s) => s.id !== id) }
                : prev,
            );
          }}
          onCreateLibraryItem={async (payload) => {
            const res = await runAction(
              () => api.createExerciseLibraryItem(payload),
              'Exercise added to library',
            );
            setData((prev) =>
              prev
                ? {
                    ...prev,
                    exerciseLibrary: [...prev.exerciseLibrary, res.item].sort((a, b) =>
                      a.name.localeCompare(b.name),
                    ),
                  }
                : prev,
            );
          }}
          onUpdateLibraryItem={async (id, payload) => {
            const res = await runAction(
              () => api.updateExerciseLibraryItem(id, payload),
              'Exercise updated',
            );
            setData((prev) =>
              prev
                ? {
                    ...prev,
                    exerciseLibrary: prev.exerciseLibrary
                      .map((i) => (i.id === id ? res.item : i))
                      .sort((a, b) => a.name.localeCompare(b.name)),
                  }
                : prev,
            );
          }}
          onDeleteLibraryItem={async (id) => {
            await runAction(() => api.deleteExerciseLibraryItem(id), 'Exercise removed');
            setData((prev) =>
              prev
                ? {
                    ...prev,
                    exerciseLibrary: prev.exerciseLibrary.filter((i) => i.id !== id),
                  }
                : prev,
            );
          }}
        />
      )}

      {section === 'goals' && (
        <GoalsView
          today={today}
          categories={categories}
          goals={data.goals}
          tasks={data.tasks}
          habits={data.habits}
          onCreateGoal={async (payload) => {
            const res = await runAction(() => api.createGoal(payload), 'Goal created');
            setData((prev) =>
              prev ? { ...prev, goals: [res.goal, ...prev.goals] } : prev,
            );
          }}
          onUpdateGoal={async (id, payload) => {
            const res = await runAction(() => api.updateGoal(id, payload), 'Goal updated');
            setData((prev) =>
              prev
                ? { ...prev, goals: prev.goals.map((g) => (g.id === id ? res.goal : g)) }
                : prev,
            );
          }}
          onDeleteGoal={async (id) => {
            await runAction(() => api.deleteGoal(id), 'Goal deleted');
            setData((prev) =>
              prev
                ? {
                    ...prev,
                    goals: prev.goals.filter((g) => g.id !== id),
                    tasks: prev.tasks.map((t) => (t.goalId === id ? { ...t, goalId: null } : t)),
                    habits: prev.habits.map((h) => (h.goalId === id ? { ...h, goalId: null } : h)),
                  }
                : prev,
            );
          }}
        />
      )}

      {section === 'weekly' && (
        <WeeklyView
          today={today}
          weekStartDay={settings.weekStartDay}
          isDark={isDark}
          tasks={data.tasks}
          habits={data.habits}
          habitLogs={data.habitLogs}
          workouts={data.workouts}
          weeklyReviews={data.weeklyReviews}
          onSaveReview={async (payload) => {
            const res = await runAction(() => api.saveWeeklyReview(payload), 'Weekly review saved');
            setData((prev) => {
              if (!prev) return prev;
              const others = prev.weeklyReviews.filter(
                (r) => r.weekStartDate !== res.weeklyReview.weekStartDate,
              );
              return { ...prev, weeklyReviews: [res.weeklyReview, ...others] };
            });
          }}
        />
      )}

      {section === 'monthly' && (
        <MonthlyView
          today={today}
          weekStartDay={settings.weekStartDay}
          isDark={isDark}
          tasks={data.tasks}
          habits={data.habits}
          habitLogs={data.habitLogs}
          goals={data.goals}
          workouts={data.workouts}
          monthlyReviews={data.monthlyReviews}
          onSaveReview={async (payload) => {
            const res = await runAction(
              () => api.saveMonthlyReview(payload),
              'Monthly review saved',
            );
            setData((prev) => {
              if (!prev) return prev;
              const others = prev.monthlyReviews.filter(
                (r) => r.monthKey !== res.monthlyReview.monthKey,
              );
              return { ...prev, monthlyReviews: [res.monthlyReview, ...others] };
            });
          }}
        />
      )}

      {section === 'year-review' && (
        <YearInReviewView
          displayName={displayName}
          today={today}
          weekStartDay={settings.weekStartDay}
          isDark={isDark}
          tasks={data.tasks}
          habits={data.habits}
          habitLogs={data.habitLogs}
          workouts={data.workouts}
          goals={data.goals}
          dailyReflections={data.dailyReflections}
          weeklyReviews={data.weeklyReviews}
          monthlyReviews={data.monthlyReviews}
        />
      )}

      {section === 'journal' && (
        <JournalView
          today={today}
          reflections={data.dailyReflections}
          onSaveReflection={async (payload) => {
            const res = await runAction(() => api.saveReflection(payload), 'Reflection saved');
            setData((prev) => {
              if (!prev) return prev;
              const others = prev.dailyReflections.filter(
                (r) => r.date !== res.reflection.date,
              );
              return {
                ...prev,
                dailyReflections: [res.reflection, ...others].sort((a, b) =>
                  b.date.localeCompare(a.date),
                ),
              };
            });
          }}
        />
      )}

      {section === 'settings' && (
        <SettingsView
          email={data.user.email}
          today={today}
          settings={settings}
          reminders={data.reminders}
          tasks={data.tasks}
          onSaveSettings={async (payload) => {
            const res = await runAction(() => api.updateSettings(payload), 'Preferences saved');
            setData((prev) => (prev ? { ...prev, settings: res.settings } : prev));
            const mode = res.settings.theme as ThemeMode;
            safeSetStorage('theme-pref', mode);
            setIsDark(applyThemeClass(mode));
          }}
          onCreateReminder={async (payload) => {
            const res = await runAction(() => api.createReminder(payload), 'Reminder added');
            setData((prev) =>
              prev
                ? {
                    ...prev,
                    reminders: [...prev.reminders, res.reminder].sort((a, b) =>
                      a.remindTime.localeCompare(b.remindTime),
                    ),
                  }
                : prev,
            );
          }}
          onUpdateReminder={async (id, payload) => {
            const res = await runAction(() => api.updateReminder(id, payload));
            setData((prev) =>
              prev
                ? {
                    ...prev,
                    reminders: prev.reminders
                      .map((r) => (r.id === id ? res.reminder : r))
                      .sort((a, b) => a.remindTime.localeCompare(b.remindTime)),
                  }
                : prev,
            );
          }}
          onDeleteReminder={async (id) => {
            await runAction(() => api.deleteReminder(id), 'Reminder removed');
            setData((prev) =>
              prev
                ? { ...prev, reminders: prev.reminders.filter((r) => r.id !== id) }
                : prev,
            );
          }}
          onExportBackup={() => runAction(() => api.exportBackup(), 'Backup downloaded')}
          onImportBackup={async (backupData, mode) => {
            const res = await runAction(
              () => api.importBackup(backupData, mode),
              mode === 'replace' ? 'Backup restored' : 'Backup merged',
            );
            await loadWorkspace();
            return res;
          }}
          onResetAllData={async (confirmText) => {
            await runAction(() => api.resetAllData(confirmText), 'All data reset');
            await loadWorkspace();
          }}
          onOpenOnboarding={() => setOnboardingOpen(true)}
          onSignOut={() => logOut()}
        />
      )}
      </React.Suspense>

      <OnboardingModal
        open={onboardingOpen}
        settings={settings}
        categories={categories}
        onSaveSettings={async (payload) => {
          const res = await runAction(() => api.updateSettings(payload));
          setData((prev) => (prev ? { ...prev, settings: res.settings } : prev));
          const mode = res.settings.theme as ThemeMode;
          safeSetStorage('theme-pref', mode);
          setIsDark(applyThemeClass(mode));
        }}
        onCreateGoal={async (payload) => {
          const res = await runAction(() => api.createGoal(payload));
          setData((prev) =>
            prev ? { ...prev, goals: [res.goal, ...prev.goals] } : prev,
          );
        }}
        onCreateHabit={async (payload) => {
          const res = await runAction(() => api.createHabit(payload));
          setData((prev) =>
            prev ? { ...prev, habits: [...prev.habits, res.habit] } : prev,
          );
        }}
        onCreateTask={async (payload) => {
          const res = await runAction(() => api.createTask(payload));
          setData((prev) =>
            prev ? { ...prev, tasks: sortTasks([res.task, ...prev.tasks]) } : prev,
          );
        }}
        onComplete={() => {
          safeSetStorage(`onboarding-done:${data.user.uid}`, '1');
          setOnboardingOpen(false);
        }}
      />

      <TaskModal
        open={taskModalOpen}
        initialDate={taskModalDate}
        task={editingTask}
        categories={categories}
        goals={data.goals}
        saving={savingTask}
        onClose={() => setTaskModalOpen(false)}
        onSave={handleSaveTask}
      />

      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </AppShell>
  );
}
