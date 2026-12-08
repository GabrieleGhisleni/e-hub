import { describe, expect, it } from "vitest";
import {
  cumulativeSeries,
  dailyTotals,
  dayRange,
  formatDuration,
  formatDurationShort,
  hourTotals,
  pagesPerHour,
  secondsBetween,
  streaks,
  todayKey,
  weekStart,
} from "../../src/web/lib/reading-stats.ts";
import type { ReadingStatsBook } from "../../src/shared/schema.ts";

const book = (key: string, days: [string, number, number][], hours: Record<number, number> = {}): ReadingStatsBook => ({
  key,
  title: key,
  authors: "",
  seconds: days.reduce((s, d) => s + d[1], 0),
  pages: days.reduce((s, d) => s + d[2], 0),
  hours: Array.from({ length: 24 }, (_, h) => hours[h] ?? 0),
  days: days.map(([date, seconds, pages]) => ({ date, seconds, pages })),
});

const books = [
  book("A", [["2026-12-01", 600, 5], ["2026-12-02", 1200, 10]], { 22: 1800 }),
  book("B", [["2026-12-02", 1800, 20], ["2026-12-04", 300, 2]], { 7: 2100 }),
];

describe("dailyTotals", () => {
  it("sums the books of each day, books with most time first", () => {
    const days = dailyTotals(books);
    expect(days.map((d) => [d.date, d.seconds, d.pages])).toEqual([
      ["2026-12-01", 600, 5],
      ["2026-12-02", 3000, 30],
      ["2026-12-04", 300, 2],
    ]);
    expect(days[1]!.books.map((b) => b.key)).toEqual(["B", "A"]);
  });
});

describe("streaks", () => {
  const days = dailyTotals(books);
  it("counts the current streak up to today or yesterday, and the longest", () => {
    expect(streaks(days, "2026-12-04")).toEqual({ current: 1, longest: 2 });
    expect(streaks(days, "2026-12-05")).toEqual({ current: 1, longest: 2 });
    expect(streaks(days, "2026-12-06")).toEqual({ current: 0, longest: 2 });
    expect(streaks(days, "2026-12-02")).toEqual({ current: 2, longest: 2 });
  });
});

describe("series", () => {
  const days = dailyTotals(books);
  it("fills the missing days and keeps the running total from the first reading", () => {
    expect(cumulativeSeries(days, "2026-12-02", "2026-12-05")).toEqual([
      { date: "2026-12-02", seconds: 3000, cumulative: 3600 },
      { date: "2026-12-03", seconds: 0, cumulative: 3600 },
      { date: "2026-12-04", seconds: 300, cumulative: 3900 },
      { date: "2026-12-05", seconds: 0, cumulative: 3900 },
    ]);
    expect(secondsBetween(days, "2026-12-02", "2026-12-04")).toBe(3300);
    expect(hourTotals(books)[22]).toBe(1800);
    expect(hourTotals(books)[7]).toBe(2100);
  });
});

describe("calendar days", () => {
  it("walks days across months and finds the Monday of a week", () => {
    expect(dayRange("2026-11-29", "2026-12-02")).toEqual(["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02"]);
    expect(weekStart("2026-12-08")).toBe("2026-12-07"); // Tuesday → Monday
    expect(weekStart("2026-12-13")).toBe("2026-12-07"); // Sunday → Monday
    expect(todayKey(new Date("2026-12-08T23:30:00Z"))).toBe("2026-12-09"); // already the 9th in Rome
  });
});

describe("formatting", () => {
  it("writes durations for people and for axes", () => {
    expect(formatDuration(45 * 60)).toBe("45 min");
    expect(formatDuration(65 * 60)).toBe("1 h 05 min");
    expect(formatDuration(120 * 60)).toBe("2 h");
    expect(formatDurationShort(1800)).toBe("30m");
    expect(formatDurationShort(5400)).toBe("1,5h");
    expect(formatDurationShort(7200)).toBe("2h");
    expect(pagesPerHour({ seconds: 3600, pages: 40 })).toBe(40);
    expect(pagesPerHour({ seconds: 100, pages: 4 })).toBeNull();
  });
});

describe("bookSlots", () => {
  it("gives the first slots to the books read the longest, and none past the seventh", async () => {
    const { bookSlots, BOOK_SLOTS } = await import("../../src/web/lib/reading-stats.ts");
    const many = Array.from({ length: 9 }, (_, i) => book(`B${i}`, [["2026-12-01", (i + 1) * 60, 1]]));
    const slots = bookSlots(many);
    expect(slots.get("B8")).toBe(0);
    expect(slots.get("B2")).toBe(BOOK_SLOTS - 1);
    expect(slots.has("B1")).toBe(false);
    expect(slots.has("B0")).toBe(false);
  });
});

describe("languageTotals", () => {
  it("sums time and pages by language, unknown last", async () => {
    const { languageTotals } = await import("../../src/web/lib/reading-stats.ts");
    const it1 = { ...book("Seneca", [["2026-12-01", 600, 5]]), language: "it" };
    const it2 = { ...book("Ordine", [["2026-12-02", 1200, 8]]), language: "it" };
    const en = { ...book("Burkeman", [["2026-12-02", 900, 6]]), language: "en" };
    const none = book("Senza", [["2026-12-03", 5000, 40]]);
    expect(languageTotals([it1, en, none, it2])).toEqual([
      { language: "it", seconds: 1800, pages: 13, titles: ["Ordine", "Seneca"] },
      { language: "en", seconds: 900, pages: 6, titles: ["Burkeman"] },
      { language: null, seconds: 5000, pages: 40, titles: ["Senza"] },
    ]);
  });
});
