/**
 * Reading statistics recorded by KOReader on the Kobo, pulled into `data/reading-stats.json` by «Sincronizza ora».
 *
 * KOReader keeps them in `/mnt/onboard/.adds/koreader/settings/statistics.sqlite3` (WAL mode: the `-wal` file, when
 * there is one, holds the latest pages). Two tables matter:
 *   book(id, title, authors, pages, md5, …)
 *   page_stat_data(id_book, page, start_time, duration, total_pages)   one row per page turn
 * The database is copied to a temp folder and opened with `node:sqlite`; nothing is written on the Kobo.
 *
 * Saved per book: time and distinct pages per day, time by hour of day, first and last reading. The Kobo has the
 * whole history, so a pull replaces a book's entry, unless the Kobo now has less time for it than what was saved
 * (KOReader reset): then the saved entry stays. Books only in the saved file stay too.
 */
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { parseKoboFileName } from "../../shared/naming.ts";
import {
  READING_STATS_VERSION,
  type Book,
  type ReadingDay,
  type ReadingStats,
  type ReadingStatsBook,
} from "../../shared/schema.ts";
import { readAllBooks, readReadingStats, writeReadingStats } from "../repo/index.ts";
import { koboAllowed } from "./access.ts";
import type { KoboContext } from "./context.ts";

/** Path of the database inside KOReader's folder. */
export const KOREADER_STATS_FILE = "settings/statistics.sqlite3";

/** Entries KOReader creates by itself (its guide, the kfmon launcher): not reading. */
const IGNORED_TITLES = new Set(["koreader quickstart guide", "kfmon"]);

interface BookRow {
  id: number;
  title: string | null;
  authors: string | null;
  language: string | null;
  pages: number | null;
  md5: string | null;
}

interface PageRow {
  id_book: number;
  page: number;
  start_time: number;
  duration: number;
  total_pages: number;
}

/** Calendar day and hour of an epoch second in `timeZone` (default: the server's). */
function dayAndHour(formatter: Intl.DateTimeFormat, epochSeconds: number): { day: string; hour: number } {
  const parts = formatter.formatToParts(new Date(epochSeconds * 1000));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  const hour = Number(get("hour")) % 24; // some engines write midnight as "24"
  return { day: `${get("year")}-${get("month")}-${get("day")}`, hour };
}

/** "en-US" → "en", "IT" → "it"; null for KOReader's "N/A" and anything that is not a language tag. */
export function primaryLanguage(tag: string | null | undefined): string | undefined {
  const primary = (tag ?? "").trim().toLowerCase().split(/[-_]/)[0] ?? "";
  return /^[a-z]{2,3}$/.test(primary) ? primary : undefined;
}

function normalizeTitle(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\((?:[^)]*edition|[^)]*edizione)[^)]*\)/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** The part before a subtitle (`Title: Subtitle`, `Title - Subtitle`). */
function mainTitle(title: string): string {
  return normalizeTitle(title.split(/\s[:\-–—]\s|:\s/)[0] ?? title);
}

/** Finds the library book a KOReader title is about: an `[<id>]` in the name, then the title, then the main title. */
export function bookMatcher(books: readonly Book[]): (title: string) => string | undefined {
  const ids = new Set(books.map((b) => b.id));
  const full = new Map<string, string>();
  const main = new Map<string, string | null>();
  for (const book of books) {
    full.set(normalizeTitle(book.title), book.id);
    const key = mainTitle(book.title);
    // Two books with the same main title: ambiguous, no match.
    main.set(key, main.has(key) && main.get(key) !== book.id ? null : book.id);
  }
  return (title) => {
    const fromName = parseKoboFileName(`${title}.kepub.epub`)?.id;
    if (fromName && ids.has(fromName)) return fromName;
    const exact = full.get(normalizeTitle(title));
    if (exact) return exact;
    const byMain = main.get(mainTitle(title));
    return byMain ?? undefined;
  };
}

/** Reads a KOReader statistics database (the file, and its `-wal` next to it when present). */
export function readKoreaderStats(
  dbFile: string,
  options: { books?: readonly Book[]; timeZone?: string } = {},
): ReadingStatsBook[] {
  const db = new DatabaseSync(dbFile);
  try {
    const bookRows = db.prepare("SELECT id, title, authors, language, pages, md5 FROM book").all() as unknown as BookRow[];
    const pageRows = db
      .prepare(
        "SELECT id_book, page, start_time, duration, total_pages FROM page_stat_data WHERE duration > 0 ORDER BY start_time",
      )
      .all() as unknown as PageRow[];
    const formatter = new Intl.DateTimeFormat("en-CA", {
      ...(options.timeZone ? { timeZone: options.timeZone } : {}),
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hourCycle: "h23",
    });
    const match = bookMatcher(options.books ?? []);

    interface Acc {
      days: Map<string, { seconds: number; pages: Set<string> }>;
      hours: number[];
      pages: Set<string>;
      first: number;
      last: number;
    }
    const byBook = new Map<number, Acc>();
    for (const row of pageRows) {
      let acc = byBook.get(row.id_book);
      if (!acc) {
        acc = { days: new Map(), hours: Array<number>(24).fill(0), pages: new Set(), first: row.start_time, last: 0 };
        byBook.set(row.id_book, acc);
      }
      const { day, hour } = dayAndHour(formatter, row.start_time);
      // A page is the page number within the layout it was read in (font changes renumber pages).
      const page = `${row.page}/${row.total_pages}`;
      let entry = acc.days.get(day);
      if (!entry) acc.days.set(day, (entry = { seconds: 0, pages: new Set() }));
      entry.seconds += row.duration;
      entry.pages.add(page);
      acc.hours[hour]! += row.duration;
      acc.pages.add(page);
      acc.first = Math.min(acc.first, row.start_time);
      acc.last = Math.max(acc.last, row.start_time + row.duration);
    }

    const result: ReadingStatsBook[] = [];
    for (const book of bookRows) {
      const acc = byBook.get(book.id);
      const title = (book.title ?? "").trim();
      if (!acc || IGNORED_TITLES.has(title.toLowerCase())) continue;
      const authors = (book.authors ?? "").trim();
      const days: ReadingDay[] = [...acc.days.entries()]
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([date, d]) => ({ date, seconds: d.seconds, pages: d.pages.size }));
      const bookId = match(title);
      const language = primaryLanguage(book.language);
      result.push({
        key: book.md5?.trim() || `${title}\u0000${authors}`,
        ...(bookId ? { bookId } : {}),
        title: title || "Senza titolo",
        authors: authors === "N/A" ? "" : authors,
        ...(language ? { language } : {}),
        ...(book.pages && book.pages > 0 ? { totalPages: book.pages } : {}),
        seconds: days.reduce((sum, d) => sum + d.seconds, 0),
        pages: acc.pages.size,
        firstReadAt: new Date(acc.first * 1000).toISOString(),
        lastReadAt: new Date(acc.last * 1000).toISOString(),
        hours: acc.hours,
        days,
      });
    }
    return result.sort((a, b) => (b.lastReadAt ?? "").localeCompare(a.lastReadAt ?? ""));
  } finally {
    db.close();
  }
}

/** Saved ∪ pulled: the Kobo's entry wins unless it has less time than the saved one (KOReader was reset). */
export function mergeReadingStats(
  saved: readonly ReadingStatsBook[],
  pulled: readonly ReadingStatsBook[],
): ReadingStatsBook[] {
  const merged = new Map(saved.map((b) => [b.key, b]));
  for (const book of pulled) {
    const before = merged.get(book.key);
    if (!before || book.seconds >= before.seconds) {
      merged.set(book.key, { ...book, ...(book.bookId ?? before?.bookId ? { bookId: book.bookId ?? before?.bookId } : {}) });
    }
  }
  return [...merged.values()].sort((a, b) => (b.lastReadAt ?? "").localeCompare(a.lastReadAt ?? ""));
}

export interface ReadingStatsPullResult {
  status: "updated" | "unchanged" | "missing";
  /** Books with reading time after the pull. */
  books: number;
}

/**
 * Copies KOReader's statistics from the Kobo and merges them into `reading-stats.json`. Read-only on the Kobo.
 * Returns "missing" when the Kobo has no statistics database (KOReader's statistics plugin off).
 */
export async function pullReadingStats(
  ctx: KoboContext,
  options: { now?: () => Date; timeZone?: string; dryRun?: boolean } = {},
): Promise<ReadingStatsPullResult> {
  if (!koboAllowed()) return { status: "missing", books: 0 };
  const db = await ctx.transport.readKoreaderFile(KOREADER_STATS_FILE);
  if (db === null) return { status: "missing", books: 0 };
  const wal = await ctx.transport.readKoreaderFile(`${KOREADER_STATS_FILE}-wal`);

  const dir = await mkdtemp(path.join(os.tmpdir(), "ehub-koreader-stats-"));
  try {
    const file = path.join(dir, "statistics.sqlite3");
    await writeFile(file, db);
    if (wal !== null && wal.length > 0) await writeFile(`${file}-wal`, wal);
    const { books } = await readAllBooks(ctx.dataDir);
    const pulled = readKoreaderStats(file, { books, ...(options.timeZone ? { timeZone: options.timeZone } : {}) });
    const saved = await readReadingStats(ctx.dataDir);
    const merged = mergeReadingStats(saved?.books ?? [], pulled);
    if (saved && JSON.stringify(saved.books) === JSON.stringify(merged)) {
      return { status: "unchanged", books: merged.length };
    }
    if (!ctx.dryRun && options.dryRun !== true) {
      const stats: ReadingStats = {
        version: READING_STATS_VERSION,
        syncedAt: (options.now?.() ?? new Date()).toISOString(),
        books: merged,
      };
      await writeReadingStats(ctx.dataDir, stats);
    }
    return { status: "updated", books: merged.length };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
