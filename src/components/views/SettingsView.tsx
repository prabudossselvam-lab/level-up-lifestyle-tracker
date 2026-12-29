import React from 'react';
import { Download, LogOut, Plus, RotateCcw, Save, Sparkles, Upload, X } from 'lucide-react';
import type { Reminder, Task, ThemeMode, UserSettings } from '../../shared/types.ts';
import { RemindersPanel } from '../RemindersPanel.tsx';
import { ConfirmModal } from '../ConfirmModal.tsx';
import { PageHeader } from '../ui/Surface.tsx';
import { PWAInstallButton } from '../PWAInstallButton.tsx';

interface SettingsViewProps {
  email: string;
  today: string;
  settings: UserSettings;
  reminders: Reminder[];
  tasks: Task[];
  onSaveSettings: (data: Partial<UserSettings>) => Promise<void>;
  onCreateReminder: (data: Partial<Reminder> & { title: string; remindTime: string }) => Promise<void>;
  onUpdateReminder: (id: number, data: Partial<Reminder>) => Promise<void>;
  onDeleteReminder: (id: number) => Promise<void>;
  onExportBackup: () => Promise<void>;
  onImportBackup: (
    data: Record<string, unknown>,
    mode: 'replace' | 'merge',
  ) => Promise<{ ok: boolean; counts: Record<string, number> }>;
  onResetAllData: (confirmText: string) => Promise<void>;
  onOpenOnboarding: () => void;
  onSignOut: () => Promise<void>;
}

const TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Singapore',
  'Asia/Dubai',
  'Asia/Tokyo',
  'Australia/Sydney',
];

export function SettingsView({
  email,
  today,
  settings,
  reminders,
  tasks,
  onSaveSettings,
  onCreateReminder,
  onUpdateReminder,
  onDeleteReminder,
  onExportBackup,
  onImportBackup,
  onResetAllData,
  onOpenOnboarding,
  onSignOut,
}: SettingsViewProps) {
  const [displayName, setDisplayName] = React.useState(settings.displayName);
  const [theme, setTheme] = React.useState<ThemeMode>(settings.theme);
  const [weekStartDay, setWeekStartDay] = React.useState<number>(settings.weekStartDay);
  const [timeFormat, setTimeFormat] = React.useState<'12h' | '24h'>(settings.timeFormat);
  const [timezone, setTimezone] = React.useState(settings.timezone);
  const [dailyReminderTime, setDailyReminderTime] = React.useState(settings.dailyReminderTime);
  const [categories, setCategories] = React.useState<string[]>(settings.defaultCategories);
  const [newCategory, setNewCategory] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [savedMsg, setSavedMsg] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);
  const [resetOpen, setResetOpen] = React.useState(false);
  const [resetting, setResetting] = React.useState(false);
  const [importCandidate, setImportCandidate] = React.useState<{
    fileName: string;
    data: Record<string, unknown>;
    summary: string;
  } | null>(null);
  const [importMode, setImportMode] = React.useState<'replace' | 'merge'>('replace');
  const [importing, setImporting] = React.useState(false);
  const [importError, setImportError] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const timezoneOptions = React.useMemo(() => {
    const set = new Set<string>(TIMEZONES);
    if (settings.timezone) set.add(settings.timezone);
    if (timezone) set.add(timezone);
    try {
      const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (browserTz) set.add(browserTz);
    } catch {
      // ignore Intl failure
    }
    return Array.from(set).sort();
  }, [settings.timezone, timezone]);

  React.useEffect(() => {
    setDisplayName(settings.displayName);
    setTheme(settings.theme);
    setWeekStartDay(settings.weekStartDay);
    setTimeFormat(settings.timeFormat);
    setTimezone(settings.timezone);
    setDailyReminderTime(settings.dailyReminderTime);
    setCategories(settings.defaultCategories);
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(false);
    try {
      await onSaveSettings({
        displayName: displayName.trim(),
        theme,
        weekStartDay,
        timeFormat,
        timezone,
        dailyReminderTime,
        defaultCategories: categories,
      });
      setSavedMsg(true);
    } finally {
      setSaving(false);
    }
  };

  const addCategory = () => {
    const trimmed = newCategory.trim();
    if (!trimmed || categories.includes(trimmed)) return;
    setCategories((prev) => [...prev, trimmed]);
    setNewCategory('');
  };

  const removeCategory = (cat: string) => {
    if (categories.length <= 1) return;
    setCategories((prev) => prev.filter((c) => c !== cat));
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      await onExportBackup();
    } finally {
      setExporting(false);
    }
  };

  const handleBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setImportError(null);
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setImportError('Backup file must be under 5 MB.');
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        setImportError('Invalid JSON backup structure.');
        return;
      }
      const arrLen = (key: string) => (Array.isArray(parsed[key]) ? (parsed[key] as unknown[]).length : 0);
      const summary = `${arrLen('tasks')} tasks, ${arrLen('habits')} habits, ${arrLen('goals')} goals, ${arrLen('workouts')} workouts, ${arrLen('dailyReflections')} reflections`;
      setImportCandidate({ fileName: file.name, data: parsed, summary });
    } catch {
      setImportError('Could not read file. Make sure it is a valid JSON backup.');
    }
  };

  const handleConfirmImport = async () => {
    if (!importCandidate) return;
    setImporting(true);
    setImportError(null);
    try {
      await onImportBackup(importCandidate.data, importMode);
      setImportCandidate(null);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Restore failed. No data was changed.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings & reminders"
        subtitle="Personalize your 2027 workspace, notifications, categories, and backups."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenOnboarding}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Setup wizard</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        }
      />

      {/* Reminders manager */}
      <section className="lifeos-card p-6">
        <RemindersPanel
          reminders={reminders}
          tasks={tasks}
          today={today}
          timeFormat={timeFormat}
          notificationsEnabled={settings.notificationsEnabled}
          onToggleNotifications={(enabled) => onSaveSettings({ notificationsEnabled: enabled })}
          onCreate={onCreateReminder}
          onUpdate={onUpdateReminder}
          onDelete={onDeleteReminder}
        />
      </section>

      {/* Profile & Preferences */}
      <form
        onSubmit={handleSave}
        className="lifeos-card p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Profile &amp; preferences
          </h2>
          <div className="flex items-center gap-3">
            {savedMsg && (
              <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                Preferences saved
              </span>
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg lifeos-btn-primary px-4 py-2 text-xs font-medium disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? 'Saving...' : 'Save settings'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="settings-display-name"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Display name
            </label>
            <input
              id="settings-display-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label
              htmlFor="settings-email"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Account email
            </label>
            <input
              id="settings-email"
              type="email"
              value={email}
              disabled
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <div>
            <label
              htmlFor="settings-theme"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Theme
            </label>
            <select
              id="settings-theme"
              value={theme}
              onChange={(e) => setTheme(e.target.value as ThemeMode)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="light">Light</option>
              <option value="dark">Dark</option>
              <option value="system">System</option>
            </select>
          </div>
          <div>
            <label
              htmlFor="settings-week-start"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Week starts on
            </label>
            <select
              id="settings-week-start"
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
              htmlFor="settings-time-format"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Time format
            </label>
            <select
              id="settings-time-format"
              value={timeFormat}
              onChange={(e) => setTimeFormat(e.target.value as '12h' | '24h')}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="12h">12-hour (AM/PM)</option>
              <option value="24h">24-hour</option>
            </select>
          </div>
          <div>
            <label
              htmlFor="settings-review-time"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Evening review time
            </label>
            <input
              id="settings-review-time"
              type="time"
              value={dailyReminderTime}
              onChange={(e) => setDailyReminderTime(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="settings-timezone"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Timezone
          </label>
          <select
            id="settings-timezone"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            className="mt-1.5 w-full max-w-xs rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            {timezoneOptions.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </select>
        </div>

        <div className="border-t border-slate-200 pt-5 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
            Task &amp; goal categories
          </div>
          <div className="flex flex-wrap gap-2 mb-3">
            {categories.map((cat) => (
              <div
                key={cat}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
              >
                <span>{cat}</span>
                {categories.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeCategory(cat)}
                    aria-label={`Remove ${cat}`}
                    className="text-slate-400 hover:text-rose-600"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="flex gap-2 max-w-sm">
            <input
              type="text"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              placeholder="Add custom category"
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={addCategory}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
            </button>
          </div>
        </div>
      </form>

      {/* Install App (PWA) */}
      <section className="lifeos-card p-6 space-y-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Install as app
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Add LEVEL UP to your home screen or desktop for faster launch and full-screen focus.
          </p>
        </div>
        <PWAInstallButton />
      </section>

      {/* Data Backup, Restore & Reset */}
      <section className="lifeos-card p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Data backup, restore &amp; reset
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Export a complete JSON snapshot anytime, or restore a previous backup into your account.
          </p>
        </div>
        {importError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
            {importError}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download className="h-4 w-4" />
            <span>{exporting ? 'Preparing backup...' : 'Export JSON backup'}</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleBackupFile(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Upload className="h-4 w-4" />
            <span>Restore from JSON</span>
          </button>
          <button
            type="button"
            onClick={() => setResetOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-rose-200 bg-white px-4 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-900/60 dark:bg-slate-950 dark:text-rose-400 dark:hover:bg-rose-950/30"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Reset all data</span>
          </button>
        </div>

        {importCandidate && (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-3 dark:border-indigo-900/60 dark:bg-indigo-950/25">
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Ready to restore: <span className="font-mono text-xs">{importCandidate.fileName}</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Contains {importCandidate.summary}. All IDs are safely remapped to your account inside one atomic transaction.
            </p>
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="radio"
                  name="import-mode"
                  checked={importMode === 'replace'}
                  onChange={() => setImportMode('replace')}
                />
                <span>Replace existing data (clean restore)</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="radio"
                  name="import-mode"
                  checked={importMode === 'merge'}
                  onChange={() => setImportMode('merge')}
                />
                <span>Merge with existing data</span>
              </label>
            </div>
            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={importing}
                onClick={() => void handleConfirmImport()}
                className="rounded-lg lifeos-btn-primary px-4 py-1.5 text-xs font-medium disabled:opacity-50"
              >
                {importing ? 'Restoring...' : 'Confirm restore'}
              </button>
              <button
                type="button"
                disabled={importing}
                onClick={() => setImportCandidate(null)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>

      <ConfirmModal
        open={resetOpen}
        title="Reset all 2027 tracking data"
        description="This permanently deletes all tasks, habits, logs, reminders, goals, workouts, reflections, and reviews for your account. Export a backup first if you want to keep a copy."
        confirmLabel="Permanently reset"
        destructive
        requireTypedText="RESET 2027"
        loading={resetting}
        onConfirm={async () => {
          setResetting(true);
          try {
            await onResetAllData('RESET 2027');
            setResetOpen(false);
          } finally {
            setResetting(false);
          }
        }}
        onCancel={() => setResetOpen(false)}
      />
    </div>
  );
}
