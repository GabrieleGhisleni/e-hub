import { mkdir } from "node:fs/promises";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  type KoboContext,
  KOREADER_STATS_FILE,
  bookMatcher,
  createKoboContext,
  localTransport,
  mergeReadingStats,
  pullReadingStats,
  readKoreaderStats,
} from "../../../src/node/kobo/index.ts";
import { readReadingStats, writeBook } from "../../../src/node/repo/index.ts";
import type { Book, ReadingStatsBook } from "../../../src/shared/schema.ts";
import { type TestEnv, createTestEnv } from "../../helpers/test-env.ts";

/** Epoch seconds of a Rome local time ("2026-12-08T21:30" → winter, UTC+1). */
const rome = (local: string) => Math.floor(new Date(`${local}:00+01:00`).getTime() / 1000);

interface FakeBook {
  title: string;
  authors: string;
  language?: string;
  md5: string;
  pages: number;
  /** [page, Rome local start, seconds, total_pages] */
  turns: [number, string, number, number?][];
}

/** A statistics.sqlite3 with KOReader's schema (2022.11) and the given books. */
function makeKoreaderDb(file: string, books: FakeBook[]): void {
  const db = new DatabaseSync(file);
  db.exec(`
    CREATE TABLE book (id integer PRIMARY KEY autoincrement, title text, authors text, notes integer,
      last_open integer, highlights integer, pages integer, series text, language text, md5 text,
      total_read_time integer, total_read_pages integer);
    CREATE TABLE page_stat_data (id_book integer, page integer NOT NULL DEFAULT 0, start_time integer NOT NULL DEFAULT 0,
      duration integer NOT NULL DEFAULT 0, total_pages integer NOT NULL DEFAULT 0, UNIQUE (id_book, page, start_time));
  `);
  const insertBook = db.prepare("INSERT INTO book (title, authors, language, pages, md5) VALUES (?, ?, ?, ?, ?)");
  const insertTurn = db.prepare(
    "INSERT INTO page_stat_data (id_book, page, start_time, duration, total_pages) VALUES (?, ?, ?, ?, ?)",
  );
  for (const book of books) {
    const { lastInsertRowid } = insertBook.run(book.title, book.authors, book.language ?? "N/A", book.pages, book.md5);
    for (const [page, start, seconds, total] of book.turns) {
      insertTurn.run(lastInsertRowid, page, rome(start), seconds, total ?? book.pages);
    }
  }
  db.close();
}

const SENECA: FakeBook = {
  title: "La brevità della vita (Italian Edition)",
  authors: "Seneca",
  language: "it-IT",
  md5: "aaa",
  pages: 132,
  turns: [
    [10, "2026-12-07T23:50", 60],
    [11, "2026-12-07T23:59", 90], // still the 7th in Rome
    [11, "2026-12-08T00:10", 30], // same page, next day
    [12, "2026-12-08T00:12", 0], // zero duration: ignored
    [12, "2026-12-08T21:30", 120],
  ],
};

const books: Book[] = [
  { id: "eec5cpre", title: "La brevità della vita", authors: ["Seneca"], topic: "narrativa", status: "reading" },
  { id: "ab12cd34", title: "Piccole abitudini per grandi cambiamenti", authors: ["James Clear"], topic: "narrativa", status: "read" },
];

describe("readKoreaderStats", () => {
  let env: TestEnv;
  beforeEach(async () => {
    env = await createTestEnv();
  });
  afterEach(async () => env.cleanup());

  it("groups page turns by local day and hour, counts distinct pages, matches the library book", () => {
    const file = path.join(env.cacheDir, "stats.sqlite3");
    makeKoreaderDb(file, [
      SENECA,
      { title: "KOReader Quickstart Guide", authors: "N/A", md5: "q", pages: 8, turns: [[1, "2026-12-01T10:00", 30]] },
      { title: "Etica", authors: "Spinoza", md5: "e", pages: 200, turns: [] },
    ]);
    const [seneca, ...rest] = readKoreaderStats(file, { books, timeZone: "Europe/Rome" });
    expect(rest).toEqual([]); // the guide is ignored, a book never read has no entry
    expect(seneca).toMatchObject({
      key: "aaa",
      bookId: "eec5cpre",
      title: "La brevità della vita (Italian Edition)",
      authors: "Seneca",
      language: "it",
      totalPages: 132,
      seconds: 300,
      pages: 3,
      days: [
        { date: "2026-12-07", seconds: 150, pages: 2 },
        { date: "2026-12-08", seconds: 150, pages: 2 },
      ],
    });
    expect(seneca!.hours[23]).toBe(150);
    expect(seneca!.hours[0]).toBe(30);
    expect(seneca!.hours[21]).toBe(120);
    expect(seneca!.lastReadAt).toBe(new Date((rome("2026-12-08T21:30") + 120) * 1000).toISOString());
  });
});

describe("primaryLanguage", () => {
  it("keeps the primary subtag and drops KOReader's N/A", async () => {
    const { primaryLanguage } = await import("../../../src/node/kobo/index.ts");
    expect(primaryLanguage("en-US")).toBe("en");
    expect(primaryLanguage("IT")).toBe("it");
    expect(primaryLanguage("N/A")).toBeUndefined();
    expect(primaryLanguage(null)).toBeUndefined();
  });
});

describe("bookMatcher", () => {
  const match = bookMatcher(books);
  it("matches by title, without subtitle or edition, or by the id in a Kobo file name", () => {
    expect(match("La brevità della vita (Italian Edition)")).toBe("eec5cpre");
    expect(match("Piccole abitudini per grandi cambiamenti: Trasforma la tua vita")).toBe("ab12cd34");
    expect(match("Seneca - Qualcosa [eec5cpre]")).toBe("eec5cpre");
    expect(match("Un altro libro")).toBeUndefined();
  });
});

describe("mergeReadingStats", () => {
  const entry = (key: string, seconds: number, extra: Partial<ReadingStatsBook> = {}): ReadingStatsBook => ({
    key,
    title: key,
    authors: "",
    seconds,
    pages: 1,
    hours: Array<number>(24).fill(0),
    days: [{ date: "2026-12-01", seconds, pages: 1 }],
    lastReadAt: "2026-12-01T10:00:00.000Z",
    ...extra,
  });

  it("takes the Kobo's entry, keeps saved books the Kobo no longer has, and a saved entry with more time", () => {
    const merged = mergeReadingStats(
      [entry("a", 100, { bookId: "eec5cpre" }), entry("b", 500), entry("gone", 50)],
      [entry("a", 200), entry("b", 10), entry("new", 30)],
    );
    const byKey = new Map(merged.map((b) => [b.key, b]));
    expect(byKey.get("a")).toMatchObject({ seconds: 200, bookId: "eec5cpre" });
    expect(byKey.get("b")!.seconds).toBe(500); // KOReader reset: the saved history stays
    expect(byKey.has("gone")).toBe(true);
    expect(byKey.has("new")).toBe(true);
  });
});

describe("pullReadingStats", () => {
  let env: TestEnv;
  let ctx: KoboContext;
  let koreaderDir: string;
  beforeEach(async () => {
    env = await createTestEnv();
    koreaderDir = path.join(env.cacheDir, "koreader");
    await mkdir(path.join(koreaderDir, "settings"), { recursive: true });
    ctx = createKoboContext(
      {
        kobo: { host: "root@127.0.0.1", port: 2222, identityFile: "/none", booksDir: "/mnt/onboard/books" },
        dataDir: env.dataDir,
        cache: { dir: env.cacheDir },
      },
      { transport: localTransport(env.koboDir, { koreaderDir }) },
    );
    await writeBook(env.dataDir, books[0]!);
  });
  afterEach(async () => env.cleanup());
  const now = () => new Date("2026-12-08T22:00:00.000Z");

  it("reports missing when KOReader has no statistics", async () => {
    expect(await pullReadingStats(ctx, { now })).toEqual({ status: "missing", books: 0 });
    expect(await readReadingStats(env.dataDir)).toBeNull();
  });

  it("writes reading-stats.json, then reports unchanged on the same data", async () => {
    makeKoreaderDb(path.join(koreaderDir, ...KOREADER_STATS_FILE.split("/")), [SENECA]);
    expect(await pullReadingStats(ctx, { now, timeZone: "Europe/Rome" })).toEqual({ status: "updated", books: 1 });
    const saved = await readReadingStats(env.dataDir);
    expect(saved).toMatchObject({ version: 1, syncedAt: "2026-12-08T22:00:00.000Z" });
    expect(saved!.books[0]).toMatchObject({ bookId: "eec5cpre", seconds: 300 });
    expect(await pullReadingStats(ctx, { now, timeZone: "Europe/Rome" })).toEqual({ status: "unchanged", books: 1 });
  });
});
