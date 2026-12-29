import type { Habit, HabitLog } from './types.ts';

export function isValidDateString(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map((n) => Number.parseInt(n, 10));
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function isValidMonthString(monthKey: string): boolean {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return false;
  const [y, m] = monthKey.split('-').map((n) => Number.parseInt(n, 10));
  return y >= 1970 && y <= 2100 && m >= 1 && m <= 12;
}

export function isValidTimezone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function getTodayInTz(timeZone = 'Asia/Kolkata'): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  }
}

export function getNowTimeInTz(timeZone = 'Asia/Kolkata'): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date());
    const h = parts.find((p) => p.type === 'hour')?.value ?? '00';
    const m = parts.find((p) => p.type === 'minute')?.value ?? '00';
    return `${h === '24' ? '00' : h}:${m}`;
  } catch {
    return '09:00';
  }
}

export function getGreetingInTz(timeZone = 'Asia/Kolkata'): string {
  const hhmm = getNowTimeInTz(timeZone);
  const hour = Number.parseInt(hhmm.split(':')[0] ?? '9', 10);
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function parseDateUTC(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map((n) => Number.parseInt(n, 10));
  return new Date(Date.UTC(y || 2027, (m || 1) - 1, d || 1));
}

export function formatDateUTC(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(dateStr: string, days: number): string {
  const dt = parseDateUTC(dateStr);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatDateUTC(dt);
}

export function getDayOfWeek(dateStr: string): number {
  return parseDateUTC(dateStr).getUTCDay(); // 0 = Sun, 6 = Sat
}

export function formatLongDate(dateStr: string): string {
  const dt = parseDateUTC(dateStr);
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(dt);
}

export function formatShortDate(dateStr: string): string {
  const dt = parseDateUTC(dateStr);
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
  }).format(dt);
}

export function formatMonthLabel(monthKey: string): string {
  const dt = parseDateUTC(`${monthKey}-01`);
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  }).format(dt);
}

export function formatWeekdayShort(dateStr: string): string {
  const dt = parseDateUTC(dateStr);
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
  }).format(dt);
}

export function formatWeekdayLong(dateStr: string): string {
  const dt = parseDateUTC(dateStr);
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
  }).format(dt);
}

export function formatTimeDisplay(
  hhmm: string | null | undefined,
  format: '12h' | '24h' = '12h',
): string {
  if (!hhmm) return '';
  const [hRaw, mRaw] = hhmm.split(':');
  const h = Number.parseInt(hRaw ?? '0', 10);
  const m = mRaw ?? '00';
  if (Number.isNaN(h)) return hhmm;
  if (format === '24h') {
    return `${String(h).padStart(2, '0')}:${m}`;
  }
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${period}`;
}

export function getWeekBounds(dateStr: string, weekStartDay = 1): {
  start: string;
  end: string;
  days: string[];
} {
  const dow = getDayOfWeek(dateStr);
  const diff = (dow - weekStartDay + 7) % 7;
  const start = addDays(dateStr, -diff);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  return { start, end: days[6], days };
}

export function getMonthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function addMonths(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map((n) => Number.parseInt(n, 10));
  const dt = new Date(Date.UTC(y || 2027, (m || 1) - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function getMonthBounds(monthKey: string): {
  start: string;
  end: string;
  days: string[];
  daysInMonth: number;
} {
  const [y, m] = monthKey.split('-').map((n) => Number.parseInt(n, 10));
  const daysInMonth = new Date(Date.UTC(y || 2027, m || 1, 0)).getUTCDate();
  const days = Array.from({ length: daysInMonth }, (_, i) => {
    const day = String(i + 1).padStart(2, '0');
    return `${monthKey}-${day}`;
  });
  return {
    start: days[0],
    end: days[days.length - 1],
    days,
    daysInMonth,
  };
}

export function getCalendarGrid(
  monthKey: string,
  weekStartDay = 1,
): Array<{ date: string; inMonth: boolean }> {
  const { start, days, daysInMonth } = getMonthBounds(monthKey);
  const firstDow = getDayOfWeek(start);
  const leadCount = (firstDow - weekStartDay + 7) % 7;
  const cells: Array<{ date: string; inMonth: boolean }> = [];
  for (let i = leadCount; i > 0; i--) {
    cells.push({ date: addDays(start, -i), inMonth: false });
  }
  for (const d of days) {
    cells.push({ date: d, inMonth: true });
  }
  const totalSoFar = leadCount + daysInMonth;
  const trailing = totalSoFar % 7 === 0 ? 0 : 7 - (totalSoFar % 7);
  const last = days[days.length - 1];
  for (let i = 1; i <= trailing; i++) {
    cells.push({ date: addDays(last, i), inMonth: false });
  }
  return cells;
}

export function isHabitScheduledOnDate(habit: Habit, dateStr: string): boolean {
  if (habit.frequencyType === 'daily') return true;
  if (habit.frequencyType === 'weekly') return true; // Any day counts toward weekly target
  const dow = getDayOfWeek(dateStr);
  return Array.isArray(habit.scheduledDays) && habit.scheduledDays.includes(dow);
}

export function isReminderDueOnDate(
  rem: {
    recurrence: 'none' | 'daily' | 'weekdays' | 'weekly';
    recurrenceDays: number[];
    remindDate: string | null;
  },
  dateStr: string,
): boolean {
  const dow = getDayOfWeek(dateStr);
  if (rem.recurrence === 'daily') return true;
  if (rem.recurrence === 'weekdays') return dow >= 1 && dow <= 5;
  if (rem.recurrence === 'weekly') {
    return Array.isArray(rem.recurrenceDays) && rem.recurrenceDays.includes(dow);
  }
  return rem.remindDate === dateStr;
}

export function computeHabitStats(
  habit: Habit,
  logs: HabitLog[],
  referenceDate: string,
  weekStartDay = 1,
): {
  currentStreak: number;
  longestStreak: number;
  completedToday: boolean;
  last7Pct: number;
  last30Pct: number;
  last7Done: number;
  last7Target: number;
} {
  const completedSet = new Set(
    logs
      .filter((l) => l.habitId === habit.id && l.completed)
      .map((l) => l.date),
  );
  const completedToday = completedSet.has(referenceDate);

  // Weekly habits compute streak by consecutive weeks hitting targetDaysPerWeek
  if (habit.frequencyType === 'weekly') {
    const target = Math.max(1, Math.min(7, habit.targetDaysPerWeek));
    let currentStreak = 0;
    const thisWeek = getWeekBounds(referenceDate, weekStartDay);
    let weekStart = thisWeek.start;
    for (let w = 0; w < 52; w++) {
      const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
      const done = days.filter((d) => completedSet.has(d)).length;
      if (done >= target) {
        currentStreak++;
      } else if (w === 0) {
        // Current week in progress; allow checking previous week
      } else {
        break;
      }
      weekStart = addDays(weekStart, -7);
    }

    let longestStreak = currentStreak;
    let run = 0;
    const allDates = Array.from(completedSet).filter((d) => d <= referenceDate).sort();
    if (allDates.length > 0) {
      let cursor = getWeekBounds(allDates[0], weekStartDay).start;
      const endWeek = thisWeek.start;
      while (cursor <= endWeek) {
        const days = Array.from({ length: 7 }, (_, i) => addDays(cursor, i));
        const done = days.filter((d) => completedSet.has(d)).length;
        if (done >= target) {
          run++;
          longestStreak = Math.max(longestStreak, run);
        } else {
          run = 0;
        }
        cursor = addDays(cursor, 7);
      }
    }

    const last7Done = thisWeek.days.filter((d) => completedSet.has(d)).length;
    const last30Start = addDays(referenceDate, -29);
    let last30Done = 0;
    for (let i = 0; i < 30; i++) {
      if (completedSet.has(addDays(last30Start, i))) last30Done++;
    }
    const expected30 = Math.round((target / 7) * 30) || 1;
    return {
      currentStreak,
      longestStreak,
      completedToday,
      last7Done,
      last7Target: target,
      last7Pct: Math.min(100, Math.round((last7Done / target) * 100)),
      last30Pct: Math.min(100, Math.round((last30Done / expected30) * 100)),
    };
  }

  // Daily or custom scheduled-day habits
  let currentStreak = 0;
  let cursor = referenceDate;
  for (let i = 0; i < 366; i++) {
    const scheduled = isHabitScheduledOnDate(habit, cursor);
    if (!scheduled) {
      cursor = addDays(cursor, -1);
      continue;
    }
    if (completedSet.has(cursor)) {
      currentStreak++;
      cursor = addDays(cursor, -1);
    } else if (i === 0) {
      // Today hasn't been checked off yet; don't break streak from yesterday
      cursor = addDays(cursor, -1);
    } else {
      break;
    }
  }

  let longestStreak = currentStreak;
  const sortedDates = Array.from(completedSet).sort();
  if (sortedDates.length > 0) {
    let run = 0;
    let c = sortedDates[0];
    while (c <= referenceDate) {
      if (!isHabitScheduledOnDate(habit, c)) {
        c = addDays(c, 1);
        continue;
      }
      if (completedSet.has(c)) {
        run++;
        longestStreak = Math.max(longestStreak, run);
      } else {
        run = 0;
      }
      c = addDays(c, 1);
    }
  }

  let last7Done = 0;
  let last7Target = 0;
  for (let i = 6; i >= 0; i--) {
    const d = addDays(referenceDate, -i);
    if (isHabitScheduledOnDate(habit, d)) {
      last7Target++;
      if (completedSet.has(d)) last7Done++;
    }
  }
  let last30Done = 0;
  let last30Target = 0;
  for (let i = 29; i >= 0; i--) {
    const d = addDays(referenceDate, -i);
    if (isHabitScheduledOnDate(habit, d)) {
      last30Target++;
      if (completedSet.has(d)) last30Done++;
    }
  }

  return {
    currentStreak,
    longestStreak,
    completedToday,
    last7Done,
    last7Target,
    last7Pct: last7Target > 0 ? Math.round((last7Done / last7Target) * 100) : 0,
    last30Pct: last30Target > 0 ? Math.round((last30Done / last30Target) * 100) : 0,
  };
}

export const DAILY_QUOTES = [
  'Small progress every day creates extraordinary results.',
  'Discipline is choosing between what you want now and what you want most.',
  'Consistency beats intensity when building a year you are proud of.',
  'Clarity about why you started keeps you moving when motivation fades.',
  'Track the person you are becoming, one honest check-in at a time.',
  'Protect your morning focus; the rest of the day follows its momentum.',
  'Showing up on the hard days is what compounds across 2027.',
];

export function getDailyQuote(dateStr: string): string {
  const dt = parseDateUTC(dateStr);
  const startOfYear = new Date(Date.UTC(dt.getUTCFullYear(), 0, 0));
  const dayOfYear = Math.floor((dt.getTime() - startOfYear.getTime()) / 86400000);
  return DAILY_QUOTES[Math.abs(dayOfYear) % DAILY_QUOTES.length];
}
