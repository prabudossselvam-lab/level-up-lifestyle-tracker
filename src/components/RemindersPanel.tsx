import React from 'react';
import { Bell, Check, Clock, Plus, Trash2 } from 'lucide-react';
import type { Reminder, Task } from '../shared/types.ts';
import { formatTimeDisplay } from '../shared/date.ts';

interface RemindersPanelProps {
  reminders: Reminder[];
  tasks: Task[];
  today: string;
  timeFormat: '12h' | '24h';
  notificationsEnabled: boolean;
  onToggleNotifications: (enabled: boolean) => Promise<void>;
  onCreate: (data: Partial<Reminder> & { title: string; remindTime: string }) => Promise<void>;
  onUpdate: (id: number, data: Partial<Reminder>) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}

export function RemindersPanel({
  reminders,
  tasks,
  today,
  timeFormat,
  notificationsEnabled,
  onToggleNotifications,
  onCreate,
  onUpdate,
  onDelete,
}: RemindersPanelProps) {
  const [title, setTitle] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [remindTime, setRemindTime] = React.useState('07:00');
  const [recurrence, setRecurrence] = React.useState<'none' | 'daily' | 'weekdays' | 'weekly'>('daily');
  const [recurrenceDays, setRecurrenceDays] = React.useState<number[]>([1, 3, 5]);
  const [remindDate, setRemindDate] = React.useState(today);
  const [taskId, setTaskId] = React.useState('');
  const [showForm, setShowForm] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [testNotice, setTestNotice] = React.useState<string | null>(null);
  const [notifPermission, setNotifPermission] = React.useState<string>(
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported',
  );

  const toggleWeekday = (d: number) => {
    setRecurrenceDays((prev) =>
      prev.includes(d)
        ? prev.length > 1
          ? prev.filter((x) => x !== d)
          : prev
        : [...prev, d].sort((a, b) => a - b),
    );
  };

  const requestPermission = async () => {
    setTestNotice(null);
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifPermission('unsupported');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      setNotifPermission(perm);
      if (perm === 'granted') {
        await onToggleNotifications(true);
      }
    } catch {
      setNotifPermission('denied');
    }
  };

  const sendTestAlert = () => {
    setTestNotice(null);
    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted' &&
      notificationsEnabled
    ) {
      try {
        new Notification('LEVEL UP — Test Reminder', {
          body: 'Browser notifications are active for your workspace.',
        });
        setTestNotice('Test browser notification sent.');
        return;
      } catch {
        // fall through to inline confirmation
      }
    }
    setTestNotice('In-app reminder alert verified. Enable browser notifications to receive system popups.');
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (recurrence === 'none' && !remindDate) return;
    if (recurrence === 'weekly' && recurrenceDays.length === 0) return;
    setSaving(true);
    try {
      await onCreate({
        title: title.trim(),
        message: message.trim(),
        remindTime,
        recurrence,
        recurrenceDays: recurrence === 'weekly' ? recurrenceDays : [0, 1, 2, 3, 4, 5, 6],
        remindDate: recurrence === 'none' ? remindDate : null,
        taskId: taskId ? Number.parseInt(taskId, 10) : null,
      });
      setTitle('');
      setMessage('');
      setTaskId('');
      setShowForm(false);
    } finally {
      setSaving(false);
    }
  };

  const handleSnooze = async (rem: Reminder, minutes: number) => {
    const until = new Date(Date.now() + minutes * 60000).toISOString();
    await onUpdate(rem.id, { status: 'snoozed', snoozedUntil: until });
  };

  const handleCompleteToday = async (rem: Reminder) => {
    await onUpdate(rem.id, {
      status: rem.recurrence === 'none' ? 'completed' : 'active',
      lastCompletedDate: today,
      snoozedUntil: null,
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Daily reminders
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Browser notifications work while this tab is open. In-app banners act as fallback.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {notifPermission === 'granted' && (
            <>
              <button
                type="button"
                onClick={() => void onToggleNotifications(!notificationsEnabled)}
                className={`whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  notificationsEnabled
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {notificationsEnabled ? 'Alerts enabled' : 'Alerts paused'}
              </button>
              <button
                type="button"
                onClick={sendTestAlert}
                className="whitespace-nowrap rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Test alert
              </button>
            </>
          )}
          {notifPermission !== 'granted' && notifPermission !== 'unsupported' && (
            <button
              type="button"
              onClick={() => void requestPermission()}
              className="whitespace-nowrap rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Enable notifications
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowForm((s) => !s)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg lifeos-btn-primary px-3 py-1.5 text-xs font-medium"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add reminder</span>
          </button>
        </div>
      </div>

      {testNotice && (
        <div className="rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs text-indigo-800 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-indigo-300">
          {testNotice}
        </div>
      )}

      {notifPermission === 'denied' && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
          Browser notifications are blocked in your browser settings. In-app reminder banners will still appear while the app is open.
        </div>
      )}
      {notifPermission === 'unsupported' && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          This browser does not support system notifications. In-app alerts will be used instead while this page is open.
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3 dark:border-slate-800 dark:bg-slate-950/50"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Gym workout"
              required
              className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <input
              type="time"
              value={remindTime}
              onChange={(e) => setRemindTime(e.target.value)}
              required
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select
              value={recurrence}
              onChange={(e) =>
                setRecurrence(e.target.value as 'none' | 'daily' | 'weekdays' | 'weekly')
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="daily">Daily</option>
              <option value="weekdays">Weekdays</option>
              <option value="weekly">Weekly</option>
              <option value="none">One-time date</option>
            </select>
            {recurrence === 'none' ? (
              <input
                type="date"
                value={remindDate}
                onChange={(e) => setRemindDate(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            ) : (
              <select
                value={taskId}
                onChange={(e) => setTaskId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="">Link task (optional)</option>
                {tasks.filter((t) => t.status === 'pending').map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            )}
            <input
              type="text"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Short note (optional)"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
          {recurrence === 'weekly' && (
            <div className="flex flex-wrap items-center gap-1.5">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((lbl, idx) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => toggleWeekday(idx)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                    recurrenceDays.includes(idx)
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg lifeos-btn-primary px-3.5 py-1.5 text-xs font-medium disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save reminder'}
            </button>
          </div>
        </form>
      )}

      {reminders.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 py-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
          No reminders configured yet. Add daily anchors like wake up, gym, or evening review.
        </div>
      ) : (
        <div className="divide-y divide-slate-200 border-y border-slate-200 dark:divide-slate-800 dark:border-slate-800">
          {reminders.map((rem) => {
            const doneToday = rem.lastCompletedDate === today || rem.status === 'completed';
            return (
              <div
                key={rem.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <Bell
                    className={`h-4 w-4 mt-0.5 shrink-0 ${
                      doneToday
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  />
                  <div className="min-w-0">
                    <div
                      className={`text-sm font-medium ${
                        doneToday
                          ? 'line-through text-slate-400 dark:text-slate-500'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {rem.title}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono tabular-nums">
                        {formatTimeDisplay(rem.remindTime, timeFormat)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{rem.recurrence === 'none' ? rem.remindDate ?? 'One-time' : rem.recurrence}</span>
                      {rem.message && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate max-w-[240px]">{rem.message}</span>
                        </>
                      )}
                      {rem.status === 'snoozed' && rem.snoozedUntil && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-600 dark:text-amber-400">Snoozed</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {!doneToday && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleSnooze(rem, 15)}
                        title="Snooze 15 minutes"
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <Clock className="h-3 w-3" />
                        <span>15m</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCompleteToday(rem)}
                        title="Mark completed"
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs text-emerald-700 hover:bg-emerald-50 dark:border-slate-700 dark:text-emerald-400 dark:hover:bg-emerald-950/30"
                      >
                        <Check className="h-3 w-3" />
                        <span>Done</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => onDelete(rem.id)}
                    aria-label={`Delete ${rem.title}`}
                    className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
