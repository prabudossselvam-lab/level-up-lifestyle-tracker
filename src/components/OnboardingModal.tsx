import React from 'react';
import { ArrowRight, Bell, Check, Sparkles, X } from 'lucide-react';
import type { Goal, Habit, Task, ThemeMode, UserSettings } from '../shared/types.ts';
import { getTodayInTz } from '../shared/date.ts';

interface OnboardingModalProps {
  open: boolean;
  settings: UserSettings;
  categories: string[];
  onSaveSettings: (data: Partial<UserSettings>) => Promise<void>;
  onCreateGoal: (data: Partial<Goal> & { title: string }) => Promise<void>;
  onCreateHabit: (data: Partial<Habit> & { title: string }) => Promise<void>;
  onCreateTask: (data: Partial<Task> & { title: string; plannedDate: string }) => Promise<void>;
  onComplete: () => void;
}

const COMMON_TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
];

export function OnboardingModal({
  open,
  settings,
  categories,
  onSaveSettings,
  onCreateGoal,
  onCreateHabit,
  onCreateTask,
  onComplete,
}: OnboardingModalProps) {
  const detectedTz = React.useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    } catch {
      return '';
    }
  }, []);

  const tzOptions = React.useMemo(() => {
    const set = new Set<string>(COMMON_TIMEZONES);
    if (settings.timezone) set.add(settings.timezone);
    if (detectedTz) set.add(detectedTz);
    return Array.from(set).sort();
  }, [settings.timezone, detectedTz]);

  const [step, setStep] = React.useState<1 | 2 | 3>(1);
  const [displayName, setDisplayName] = React.useState(settings.displayName);
  const [timezone, setTimezone] = React.useState(settings.timezone || detectedTz || 'UTC');
  const [weekStartDay, setWeekStartDay] = React.useState<number>(settings.weekStartDay);
  const [timeFormat, setTimeFormat] = React.useState<'12h' | '24h'>(settings.timeFormat);
  const [theme, setTheme] = React.useState<ThemeMode>(settings.theme);
  const [dailyReminderTime, setDailyReminderTime] = React.useState(settings.dailyReminderTime);

  // Optional starter entries (strictly user-typed, never auto-seeded demo data)
  const [goalTitle, setGoalTitle] = React.useState('');
  const [habitTitle, setHabitTitle] = React.useState('');
  const [taskTitle, setTaskTitle] = React.useState('');
  const [createdItems, setCreatedItems] = React.useState<string[]>([]);

  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notifStatus, setNotifStatus] = React.useState<string>(
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported',
  );

  React.useEffect(() => {
    if (!open) return;
    setStep(1);
    setDisplayName(settings.displayName);
    setTimezone(settings.timezone || detectedTz || 'UTC');
    setWeekStartDay(settings.weekStartDay);
    setTimeFormat(settings.timeFormat);
    setTheme(settings.theme);
    setDailyReminderTime(settings.dailyReminderTime);
    setGoalTitle('');
    setHabitTitle('');
    setTaskTitle('');
    setCreatedItems([]);
    setError(null);
  }, [open, settings, detectedTz]);

  if (!open) return null;

  const handleSaveStep1 = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSaveSettings({
        displayName: displayName.trim(),
        timezone,
        weekStartDay,
        timeFormat,
        theme,
        dailyReminderTime,
      });
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save preferences.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveStep2 = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const added: string[] = [];
    try {
      const cat = categories[0] ?? 'Personal';
      if (goalTitle.trim()) {
        await onCreateGoal({
          title: goalTitle.trim(),
          horizon: 'yearly',
          targetDate: '2027-12-31',
          priority: 'high',
          category: cat,
        });
        added.push('1 goal');
      }
      if (habitTitle.trim()) {
        await onCreateHabit({
          title: habitTitle.trim(),
          frequencyType: 'daily',
          targetDaysPerWeek: 7,
          category: cat,
        });
        added.push('1 habit');
      }
      if (taskTitle.trim()) {
        await onCreateTask({
          title: taskTitle.trim(),
          plannedDate: getTodayInTz(timezone),
          priority: 'high',
          category: cat,
        });
        added.push('1 task');
      }
      setCreatedItems(added);
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create starter items.');
    } finally {
      setBusy(false);
    }
  };

  const handleEnableNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifStatus('unsupported');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      setNotifStatus(perm);
      if (perm === 'granted') {
        await onSaveSettings({ notificationsEnabled: true });
      }
    } catch {
      setNotifStatus('denied');
    }
  };

  return (
    <div
      className="animate-modal-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <div className="animate-modal-surface w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-t-2xl sm:lifeos-card shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Welcome · Step {step} of 3</span>
            </div>
            <h2
              id="onboarding-title"
              className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100"
            >
              {step === 1 && 'Personalize your 2027 workspace'}
              {step === 2 && 'Add your first real focus (optional)'}
              {step === 3 && 'You are ready to begin'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onComplete}
            aria-label="Skip setup"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Step progress bar */}
        <div className="flex gap-1.5 px-6 pt-4">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className={`h-1 flex-1 rounded-full transition-colors ${
                n <= step ? 'bg-indigo-600 dark:bg-indigo-500' : 'bg-slate-200 dark:bg-slate-800'
              }`}
            />
          ))}
        </div>

        <div className="p-6">
          {error && (
            <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              {error}
            </div>
          )}

          {step === 1 && (
            <form onSubmit={handleSaveStep1} className="space-y-4">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Confirm your name, timezone, and display preferences so daily dates and reminders match your schedule accurately.
              </p>

              <div>
                <label
                  htmlFor="ob-name"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Display name
                </label>
                <input
                  id="ob-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="How should we greet you?"
                  maxLength={80}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="ob-tz"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Timezone
                  </label>
                  {detectedTz && detectedTz !== timezone && (
                    <button
                      type="button"
                      onClick={() => setTimezone(detectedTz)}
                      className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      Use device ({detectedTz})
                    </button>
                  )}
                </div>
                <select
                  id="ob-tz"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {tzOptions.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="ob-week"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Week starts
                  </label>
                  <select
                    id="ob-week"
                    value={weekStartDay}
                    onChange={(e) => setWeekStartDay(Number(e.target.value))}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value={1}>Monday</option>
                    <option value={0}>Sunday</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="ob-timefmt"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Clock format
                  </label>
                  <select
                    id="ob-timefmt"
                    value={timeFormat}
                    onChange={(e) => setTimeFormat(e.target.value as '12h' | '24h')}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="12h">12-hour</option>
                    <option value="24h">24-hour</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="ob-theme"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Theme
                  </label>
                  <select
                    id="ob-theme"
                    value={theme}
                    onChange={(e) => setTheme(e.target.value as ThemeMode)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="light">Light</option>
                    <option value="dark">Dark</option>
                    <option value="system">System</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="ob-review-time"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Preferred evening review time
                </label>
                <input
                  id="ob-review-time"
                  type="time"
                  value={dailyReminderTime}
                  onChange={(e) => setDailyReminderTime(e.target.value)}
                  className="mt-1.5 w-full max-w-[160px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onComplete}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                >
                  Skip for now
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg lifeos-btn-primary px-4 py-2 text-sm font-medium disabled:opacity-50"
                >
                  <span>{busy ? 'Saving...' : 'Continue'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          )}

          {step === 2 && (
            <form onSubmit={handleSaveStep2} className="space-y-4">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No fake sample data is added to your account. Leave any field blank or add real items to kick off your tracker right away.
              </p>

              <div>
                <label
                  htmlFor="ob-goal"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  One main 2027 goal (optional)
                </label>
                <input
                  id="ob-goal"
                  type="text"
                  value={goalTitle}
                  onChange={(e) => setGoalTitle(e.target.value)}
                  placeholder="e.g., Run a half marathon"
                  maxLength={160}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="ob-habit"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  One daily habit to track (optional)
                </label>
                <input
                  id="ob-habit"
                  type="text"
                  value={habitTitle}
                  onChange={(e) => setHabitTitle(e.target.value)}
                  placeholder="e.g., Read 20 pages"
                  maxLength={120}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="ob-task"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  One task for today (optional)
                </label>
                <input
                  id="ob-task"
                  type="text"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="e.g., Plan this week's top 3 priorities"
                  maxLength={160}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg lifeos-btn-primary px-4 py-2 text-sm font-medium disabled:opacity-50"
                >
                  <span>{busy ? 'Creating...' : 'Next'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/30">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                  <Check className="h-4 w-4" />
                </div>
                <div className="text-sm">
                  <div className="font-semibold text-emerald-900 dark:text-emerald-200">
                    Your workspace is saved and ready
                  </div>
                  <p className="mt-0.5 text-xs text-emerald-800/80 dark:text-emerald-300/80">
                    {createdItems.length > 0
                      ? `Added ${createdItems.join(', ')} to your database.`
                      : 'Start clean and add tasks, habits, workouts, and goals whenever you are ready.'}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/50">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <Bell className="h-4 w-4 mt-0.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <div>
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        Browser reminder alerts
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Alerts fire while the app tab is open. You can change this anytime in Settings.
                      </p>
                    </div>
                  </div>
                  {notifStatus === 'granted' ? (
                    <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 shrink-0">
                      Enabled
                    </span>
                  ) : notifStatus === 'unsupported' ? (
                    <span className="text-xs text-slate-400 shrink-0">In-app only</span>
                  ) : notifStatus === 'denied' ? (
                    <span className="text-xs text-amber-600 dark:text-amber-400 shrink-0">Blocked</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleEnableNotifications()}
                      className="whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      Enable
                    </button>
                  )}
                </div>
              </div>

              <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1">
                <p>
                  Tip: Press <kbd className="font-mono rounded border border-slate-200 px-1.5 py-0.5 text-[10px] dark:border-slate-700">N</kbd> anywhere to quick-add a task.
                </p>
                <p>
                  You can export or restore full JSON backups anytime from Settings.
                </p>
              </div>

              <div className="flex justify-end pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onComplete}
                  className="inline-flex items-center gap-1.5 rounded-lg lifeos-btn-primary px-5 py-2 text-sm font-medium"
                >
                  <span>Open my dashboard</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
