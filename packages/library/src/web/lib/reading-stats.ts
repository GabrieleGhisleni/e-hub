/**
 * Computations for the reading statistics page (data: `reading-stats.json`, pulled from KOReader). Pure functions,
 * tested in test/web/reading-stats.test.ts. Days are `YYYY-MM-DD` strings in the server's time zone (Europe/Rome).
 */
import type { ReadingStats, ReadingStatsBook } from "../../shared/schema.ts";

/** Reading of every book on one day. */
export interface DayTotal {
  date: string;
  seconds: number;
  pages: number;
  books: { key: string; title: string; bookId?: string; seconds: number; pages: number }[];
}

/** Days with reading, oldest first, each with its books (most time first). */
export function dailyTotals(books: readonly ReadingStatsBook[]): DayTotal[] {
  const byDay = new Map<string, DayTotal>();
  for (const book of books) {
    for (const day of book.days) {
      let total = byDay.get(day.date);
      if (!total) byDay.set(day.date, (total = { date: day.date, seconds: 0, pages: 0, books: [] }));
      total.seconds += day.seconds;
      total.pages += day.pages;
      total.books.push({
        key: book.key,
        title: book.title,
        ...(book.bookId ? { bookId: book.bookId } : {}),
        seconds: day.seconds,
        pages: day.pages,
      });
    }
  }
  const days = [...byDay.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
  for (const day of days) day.books.sort((a, b) => b.seconds - a.seconds);
  return days;
}

// ---- calendar days (UTC arithmetic on date strings: no time-zone surprises)

export function parseDay(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

export function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(date: string, n: number): string {
  const d = parseDay(date);
  d.setUTCDate(d.getUTCDate() + n);
  return dayKey(d);
}

/** Today in the given time zone (default Europe/Rome, the zone the server groups days in). */
export function todayKey(now: Date = new Date(), timeZone = "Europe/Rome"): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Every day from `from` to `to` included. */
export function dayRange(from: string, to: string): string[] {
  const days: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  return days;
}

/** Monday of the week of `date` (ISO weeks). */
export function weekStart(date: string): string {
  const weekday = (parseDay(date).getUTCDay() + 6) % 7; // 0 = Monday
  return addDays(date, -weekday);
}

// ---- summaries

export interface Streaks {
  /** Consecutive days with reading ending today (or yesterday, when today has none yet). */
  current: number;
  longest: number;
}

export function streaks(days: readonly DayTotal[], today: string): Streaks {
  const read = new Set(days.filter((d) => d.seconds > 0).map((d) => d.date));
  let longest = 0;
  let run = 0;
  let previous: string | null = null;
  for (const date of [...read].sort()) {
    run = previous !== null && addDays(previous, 1) === date ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = date;
  }
  let current = 0;
  let cursor = read.has(today) ? today : addDays(today, -1);
  while (read.has(cursor)) {
    current += 1;
    cursor = addDays(cursor, -1);
  }
  return { current, longest };
}

/** Seconds read from `from` to `to` included. */
export function secondsBetween(days: readonly DayTotal[], from: string, to: string): number {
  return days.filter((d) => d.date >= from && d.date <= to).reduce((sum, d) => sum + d.seconds, 0);
}

/** One point per day from `from` to `to`: that day's seconds and the running total since the first reading. */
export function cumulativeSeries(
  days: readonly DayTotal[],
  from: string,
  to: string,
): { date: string; seconds: number; cumulative: number }[] {
  const byDate = new Map(days.map((d) => [d.date, d.seconds]));
  let cumulative = secondsBetween(days, "0000-00-00", addDays(from, -1));
  return dayRange(from, to).map((date) => {
    const seconds = byDate.get(date) ?? 0;
    cumulative += seconds;
    return { date, seconds, cumulative };
  });
}

/** Seconds by hour of day over all books. */
export function hourTotals(books: readonly ReadingStatsBook[]): number[] {
  const hours = Array<number>(24).fill(0);
  for (const book of books) book.hours.forEach((s, h) => (hours[h]! += s));
  return hours;
}

/** Pages per hour of reading, rounded; null with too little time to mean anything. */
export function pagesPerHour(book: Pick<ReadingStatsBook, "seconds" | "pages">): number | null {
  if (book.seconds < 600) return null;
  return Math.round(book.pages / (book.seconds / 3600));
}

/** Books with reading time, most recent reading first. */
export function readBooks(stats: ReadingStats | null): ReadingStatsBook[] {
  return (stats?.books ?? []).filter((b) => b.seconds > 0);
}

// ---- formatting

/** `45 min`, `1 h 05 min`, `12 h`. */
export function formatDuration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")} min`;
}

/** A compact axis label: `40m`, `2h`, `1,5h`. */
export function formatDurationShort(seconds: number): string {
  const minutes = seconds / 60;
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const hours = minutes / 60;
  return `${hours >= 10 ? Math.round(hours) : hours.toFixed(1).replace(".", ",").replace(",0", "")}h`;
}

const dayFormatter = new Intl.DateTimeFormat("it-IT", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const shortFormatter = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "short", timeZone: "UTC" });
const monthFormatter = new Intl.DateTimeFormat("it-IT", { month: "short", timeZone: "UTC" });

/** `Martedì 8 dicembre` (only the first letter capitalized). */
export function formatDayLong(date: string): string {
  const text = dayFormatter.format(parseDay(date));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** `8 dic`. */
export function formatDayShort(date: string): string {
  return shortFormatter.format(parseDay(date));
}

/** `dic`. */
export function formatMonthShort(date: string): string {
  return monthFormatter.format(parseDay(date));
}

// ---- colors by book (stacked chart)

/** Categorical slots available to books; the rest go to "Altri" (neutral). */
export const BOOK_SLOTS = 7;

/**
 * The color slot of each book (0…BOOK_SLOTS-1), by total time over the whole history: stable when the period
 * changes (color follows the book, not its rank in the period). Books past the last slot are not in the map: "Altri".
 */
export function bookSlots(books: readonly Pick<ReadingStatsBook, "key" | "seconds" | "title">[]): Map<string, number> {
  const ranked = [...books].sort((a, b) => b.seconds - a.seconds || a.title.localeCompare(b.title));
  return new Map(ranked.slice(0, BOOK_SLOTS).map((b, i) => [b.key, i]));
}

// ---- languages

export interface LanguageTotal {
  /** Primary language subtag ("it"), or null when unknown. */
  language: string | null;
  seconds: number;
  pages: number;
  /** Titles, most time first. */
  titles: string[];
}

/** Reading time by language of the book, most time first (unknown last). */
export function languageTotals(books: readonly ReadingStatsBook[]): LanguageTotal[] {
  const groups = new Map<string | null, { seconds: number; pages: number; books: ReadingStatsBook[] }>();
  for (const book of books) {
    const key = book.language ?? null;
    let group = groups.get(key);
    if (!group) groups.set(key, (group = { seconds: 0, pages: 0, books: [] }));
    group.seconds += book.seconds;
    group.pages += book.pages;
    group.books.push(book);
  }
  return [...groups.entries()]
    .map(([language, g]) => ({
      language,
      seconds: g.seconds,
      pages: g.pages,
      titles: [...g.books].sort((a, b) => b.seconds - a.seconds).map((b) => b.title),
    }))
    .sort((a, b) => (a.language === null ? 1 : b.language === null ? -1 : b.seconds - a.seconds));
}
