import React from 'react';
import { ChevronLeft, ChevronRight, Save } from 'lucide-react';
import type { DailyReflection, MoodType } from '../../shared/types.ts';
import { addDays, formatLongDate, formatShortDate } from '../../shared/date.ts';
import { PageHeader } from '../ui/Surface.tsx';

interface JournalViewProps {
  today: string;
  reflections: DailyReflection[];
  onSaveReflection: (data: Omit<DailyReflection, 'id' | 'userId' | 'updatedAt'>) => Promise<void>;
}

const MOODS: Array<{ id: MoodType; label: string }> = [
  { id: 'excellent', label: 'Excellent' },
  { id: 'good', label: 'Good' },
  { id: 'normal', label: 'Normal' },
  { id: 'low', label: 'Low' },
  { id: 'bad', label: 'Bad' },
];

export function JournalView({
  today,
  reflections,
  onSaveReflection,
}: JournalViewProps) {
  const [selectedDate, setSelectedDate] = React.useState(today);
  const existing = reflections.find((r) => r.date === selectedDate);

  const [accomplished, setAccomplished] = React.useState('');
  const [wentWrong, setWentWrong] = React.useState('');
  const [learned, setLearned] = React.useState('');
  const [gratefulFor, setGratefulFor] = React.useState('');
  const [improveTomorrow, setImproveTomorrow] = React.useState('');
  const [mood, setMood] = React.useState<MoodType>('good');
  const [energyLevel, setEnergyLevel] = React.useState(3);
  const [saving, setSaving] = React.useState(false);
  const [savedMsg, setSavedMsg] = React.useState(false);

  React.useEffect(() => {
    setAccomplished(existing?.accomplished ?? '');
    setWentWrong(existing?.wentWrong ?? '');
    setLearned(existing?.learned ?? '');
    setGratefulFor(existing?.gratefulFor ?? '');
    setImproveTomorrow(existing?.improveTomorrow ?? '');
    setMood(existing?.mood ?? 'good');
    setEnergyLevel(existing?.energyLevel ?? 3);
    setSavedMsg(false);
  }, [existing, selectedDate]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveReflection({
        date: selectedDate,
        accomplished,
        wentWrong,
        learned,
        gratefulFor,
        improveTomorrow,
        mood,
        energyLevel,
      });
      setSavedMsg(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Daily journal"
        subtitle={formatLongDate(selectedDate)}
        actions={
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedDate((d) => addDays(d, -1))}
              aria-label="Previous day"
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={() => setSelectedDate((d) => addDays(d, 1))}
              aria-label="Next day"
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <form
          onSubmit={handleSave}
          className="lg:col-span-8 lifeos-card p-6 space-y-5"
        >
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                Mood
              </span>
              <div className="flex flex-wrap gap-1.5">
                {MOODS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMood(m.id)}
                    className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                      mood === m.id
                        ? 'border-indigo-600 bg-indigo-600 text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="flex justify-between text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                <span>Energy level</span>
                <span className="font-mono tabular-nums">{energyLevel} / 5</span>
              </div>
              <div className="flex gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setEnergyLevel(n)}
                    className={`h-8 flex-1 rounded-md border font-mono text-xs font-medium ${
                      n <= energyLevel
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-400'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              1. What did I accomplish today?
            </label>
            <textarea
              value={accomplished}
              onChange={(e) => setAccomplished(e.target.value)}
              rows={3}
              placeholder="Write the wins that mattered, big or small."
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              2. What went wrong?
            </label>
            <textarea
              value={wentWrong}
              onChange={(e) => setWentWrong(e.target.value)}
              rows={2}
              placeholder="Where did you lose focus or run into friction?"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              3. What did I learn?
            </label>
            <textarea
              value={learned}
              onChange={(e) => setLearned(e.target.value)}
              rows={2}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              4. What am I grateful for?
            </label>
            <textarea
              value={gratefulFor}
              onChange={(e) => setGratefulFor(e.target.value)}
              rows={2}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              5. What should I improve tomorrow?
            </label>
            <textarea
              value={improveTomorrow}
              onChange={(e) => setImproveTomorrow(e.target.value)}
              rows={2}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            {savedMsg && (
              <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                Reflection saved
              </span>
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg lifeos-btn-primary px-5 py-2 text-sm font-medium disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'Saving...' : 'Save reflection'}</span>
            </button>
          </div>
        </form>

        {/* Previous entries */}
        <aside className="lg:col-span-4 lifeos-card p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Previous entries
          </h2>
          {reflections.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No saved reflections yet.
            </p>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {reflections.map((entry) => (
                <li key={entry.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedDate(entry.date)}
                    className={`w-full py-2.5 text-left transition-colors ${
                      entry.date === selectedDate
                        ? 'text-indigo-700 dark:text-indigo-400'
                        : 'text-slate-700 hover:text-slate-900 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-medium tabular-nums">
                        {formatShortDate(entry.date)}
                      </span>
                      <span className="capitalize text-slate-500 dark:text-slate-400">
                        {entry.mood} · E{entry.energyLevel}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                      {entry.accomplished || entry.learned || entry.gratefulFor || 'Saved entry'}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}
