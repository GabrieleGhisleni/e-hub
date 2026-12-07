/** What the home page picks out of each module's data. Pure, tested in select.test.ts. */
import type { Exploration } from "@ehub/explore/schema";
import type { BookCard } from "@ehub/library/schema";
import { sortBooks } from "@ehub/library/web";
import type { Note } from "@ehub/notes";

export interface Shelf {
  title: string;
  /** The library page showing the same books. */
  allHref: string;
  books: BookCard[];
}

/**
 * The books to pick up again: the ones being read; without any, the ones with a recent reading date; without dates,
 * the ones still to read (in the order the user gave them in the library). `null` when the library is empty.
 * The site index carries no "added on" date, so the newest additions cannot be told apart.
 */
export function pickShelf(books: readonly BookCard[], manualOrder: readonly string[] = []): Shelf | null {
  if (books.length === 0) return null;
  const reading = books.filter((book) => book.status === "reading");
  if (reading.length > 0) {
    return { title: "Continua a leggere", allHref: "/library?status=reading", books: sortBooks(reading, "recent") };
  }
  const dated = books.filter((book) => book.status !== "abandoned" && (book.finishedAt || book.startedAt));
  if (dated.length > 0) {
    return { title: "Letti di recente", allHref: "/library?sort=recent", books: sortBooks(dated, "recent") };
  }
  const toRead = books.filter((book) => book.status === "to-read");
  if (toRead.length > 0) {
    return { title: "Da leggere", allHref: "/library?status=to-read", books: sortBooks(toRead, "manual", manualOrder) };
  }
  return { title: "Dalla biblioteca", allHref: "/library", books: sortBooks(books, "title") };
}

/** Newest notes first. */
export function recentNotes(notes: readonly Note[], limit = 3): Note[] {
  return notes.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
}

/** Open explorations, the last one worked on first. */
export function openExplorations(explorations: readonly Exploration[], limit = 3): Exploration[] {
  return explorations
    .filter((exploration) => exploration.status === "open")
    .toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, limit);
}
