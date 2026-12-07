/**
 * Sends a book's EPUB to the user's Kindle (`KindleMailer`). The outcome is a `ReconcileReport` like the Kobo's, so the
 * UI shows it the same way: a `send` action, or an error (`kindle-not-configured`, `kindle-no-address`,
 * `missing-in-cache`, `kindle-failed`). Never throws for a failed send: the book exists either way.
 */
import { type ReconcileReport, emptyReconcileReport } from "../../shared/api.ts";
import type { Book } from "../../shared/schema.ts";
import { cachedEpubPath } from "../cache/index.ts";
import { ensureCachedEpub } from "../cache/remote.ts";
import type { KindleMailer } from "./mailer.ts";

export interface KindleSendContext {
  cacheDir: string;
  kindle: KindleMailer;
}

/** `<Author> - <Title>.epub`, without characters a mail client or a file system could refuse. */
export function kindleFileName(book: Pick<Book, "title" | "authors">): string {
  const clean = (s: string) => s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim();
  const author = book.authors[0] ? clean(book.authors[0]) : "";
  const base = (author ? `${author} - ${clean(book.title)}` : clean(book.title)).slice(0, 150).trim();
  return `${base || "libro"}.epub`;
}

export async function sendBookToKindle(
  ctx: KindleSendContext,
  book: Pick<Book, "id" | "title" | "authors">,
  to: string | null,
): Promise<ReconcileReport> {
  const report = emptyReconcileReport();
  const fail = (code: string, message: string) => {
    report.errors.push({ code, message, bookId: book.id });
    return report;
  };
  if (!ctx.kindle.from) {
    return fail("kindle-not-configured", "L'invio al Kindle non è configurato sul server.");
  }
  if (!to) {
    return fail("kindle-no-address", "Manca l'indirizzo del Kindle: aggiungilo in Impostazioni → Lettore di ebook, poi usa «Invia al Kindle».");
  }
  if (!(await ensureCachedEpub(ctx.cacheDir, book.id))) {
    return fail("missing-in-cache", "L'EPUB di questo libro non è disponibile: non posso inviarlo al Kindle.");
  }
  const fileName = kindleFileName(book);
  try {
    await ctx.kindle.send({ to, fileName, file: cachedEpubPath(ctx.cacheDir, book.id) });
    report.actions.push({ type: "send", status: "done", bookId: book.id, from: fileName, to });
  } catch (error) {
    report.actions.push({ type: "send", status: "failed", bookId: book.id, from: fileName, to });
    const detail = error instanceof Error ? error.message : String(error);
    fail("kindle-failed", `Invio al Kindle non riuscito: ${detail}`);
  }
  return report;
}
