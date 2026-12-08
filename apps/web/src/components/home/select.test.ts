import { describe, expect, it } from "vitest";
import type { Exploration } from "@ehub/explore/schema";
import type { BookCard } from "@ehub/library/schema";
import type { Note } from "@ehub/notes";
import { openExplorations, pickShelf, recentNotes } from "./select";

const book = (id: string, status: BookCard["status"], extra: Partial<BookCard> = {}): BookCard => ({
  id,
  slug: id,
  title: id.toUpperCase(),
  authors: ["Autore"],
  topic: "unsorted",
  status,
  tags: [],
  coverUrl: null,
  ...extra,
});

const ids = (items: readonly { id: string }[]) => items.map((item) => item.id);

describe("pickShelf", () => {
  it("shows the books being read, last started first", () => {
    const shelf = pickShelf([
      book("a", "reading", { startedAt: "2026-01-01" }),
      book("b", "to-read"),
      book("c", "reading", { startedAt: "2026-03-01" }),
    ]);
    expect(shelf?.title).toBe("Continua a leggere");
    expect(shelf?.allHref).toBe("/library?status=reading&sort=recent");
    expect(ids(shelf?.books ?? [])).toEqual(["c", "a"]);
  });

  it("falls back to the books read recently, even when other statuses have dates", () => {
    const shelf = pickShelf([
      book("a", "read", { finishedAt: "2026-01-01" }),
      book("b", "abandoned", { finishedAt: "2026-05-01" }),
      book("c", "read", { finishedAt: "2026-04-01" }),
      book("d", "to-read", { startedAt: "2026-06-01" }),
    ]);
    expect(shelf?.title).toBe("Letti di recente");
    expect(shelf?.allHref).toBe("/library?status=read&sort=recent");
    expect(ids(shelf?.books ?? [])).toEqual(["c", "a"]);
  });

  it("without dates shows what is still to read, in the user's order", () => {
    const shelf = pickShelf([book("a", "to-read"), book("b", "read"), book("c", "to-read")], ["c", "a"]);
    expect(shelf?.title).toBe("Da leggere");
    expect(shelf?.allHref).toBe("/library?status=to-read&sort=manual");
    expect(ids(shelf?.books ?? [])).toEqual(["c", "a"]);
  });

  it("shows something even when every book is read and undated", () => {
    expect(ids(pickShelf([book("a", "read")])?.books ?? [])).toEqual(["a"]);
  });

  it("is null for an empty library", () => {
    expect(pickShelf([])).toBeNull();
  });
});

describe("recentNotes", () => {
  it("keeps the newest notes and leaves the input as it is", () => {
    const notes = ["2026-01-01", "2026-04-01", "2026-02-01", "2026-03-01"].map(
      (createdAt) => ({ id: createdAt, createdAt }) as Note,
    );
    expect(ids(recentNotes(notes))).toEqual(["2026-04-01", "2026-03-01", "2026-02-01"]);
    expect(notes[0]?.id).toBe("2026-01-01");
  });
});

describe("openExplorations", () => {
  it("keeps the open ones, last updated first", () => {
    const exploration = (id: string, status: Exploration["status"], updatedAt: string) =>
      ({ id, status, updatedAt }) as Exploration;
    const list = [
      exploration("a", "open", "2026-01-01"),
      exploration("b", "closed", "2026-09-01"),
      exploration("c", "open", "2026-02-01"),
    ];
    expect(ids(openExplorations(list))).toEqual(["c", "a"]);
  });
});
