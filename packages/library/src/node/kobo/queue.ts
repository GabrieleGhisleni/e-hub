/**
 * The Kobo sleeps almost all the time (docs/hosting.md, "Kobo"). In the hosted setup a change to a book does not fail
 * when the Kobo is off: the book goes into a queue (`<dataDir>/kobo-queue/<bookId>.json`, table `kobo_queue`) and a
 * timer on the Pi drains it with `reconcile` as soon as the Kobo answers. A book deleted while the Kobo sleeps is
 * queued with reason "delete": the drain removes its files from the Kobo. Nothing here prunes.
 */
import path from "node:path";
import { listDir, removeFile } from "@ehub/store";
import { z } from "zod";
import {
  type ReconcileReport,
  emptyReconcileReport,
} from "../../shared/api.ts";
import { isBookId } from "../../shared/ids.ts";
import { formatJson, readTextIfExists, writeFileAtomic } from "../repo/fs.ts";
import { BookNotFoundError, readAllBooks, readBook } from "../repo/index.ts";
import { koboAllowed } from "./access.ts";
import type { KoboContext } from "./context.ts";
import { pullHighlights } from "./highlights.ts";
import { type ReadingStatsPullResult, pullReadingStats } from "./reading-stats.ts";
import { reconcile, removeBookFiles } from "./sync.ts";

export const QUEUE_DIR = "kobo-queue";

export const QueueEntrySchema = z.object({
  bookId: z.string().refine(isBookId),
  queuedAt: z.string(),
  /** Why it is waiting: a failed sync, or the Kobo was off when the change was made. */
  reason: z.enum(["asleep", "failed", "delete"]),
});
export type QueueEntry = z.infer<typeof QueueEntrySchema>;

function entryFile(dataDir: string, id: string): string {
  if (!isBookId(id)) throw new Error(`invalid book ID ${JSON.stringify(id)}`);
  return path.join(dataDir, QUEUE_DIR, `${id}.json`);
}

export async function enqueueBooks(
  dataDir: string,
  ids: readonly string[],
  reason: QueueEntry["reason"],
  now = new Date(),
): Promise<void> {
  for (const bookId of ids) {
    const file = entryFile(dataDir, bookId);
    const existing = await readTextIfExists(file);
    // Keep the first time it was queued.
    const queuedAt = existing ? (JSON.parse(existing) as { queuedAt?: string }).queuedAt : undefined;
    await writeFileAtomic(
      file,
      formatJson(QueueEntrySchema.parse({ bookId, queuedAt: queuedAt ?? now.toISOString(), reason })),
    );
  }
}

export async function listQueue(dataDir: string): Promise<QueueEntry[]> {
  const entries = await listDir(path.join(dataDir, QUEUE_DIR));
  const out: QueueEntry[] = [];
  for (const e of entries) {
    if (e.isDirectory || !e.name.endsWith(".json") || e.name.startsWith(".")) continue;
    const text = await readTextIfExists(path.join(dataDir, QUEUE_DIR, e.name));
    const parsed = text ? QueueEntrySchema.safeParse(JSON.parse(text)) : null;
    if (parsed?.success) out.push(parsed.data);
  }
  return out.sort((a, b) => (a.bookId < b.bookId ? -1 : a.bookId > b.bookId ? 1 : 0));
}

export async function clearQueue(dataDir: string, ids: readonly string[]): Promise<void> {
  for (const id of ids) await removeFile(entryFile(dataDir, id));
}

/** Books of `ids` that the report could not sync (an error naming the book, or one that names none). */
function failedIds(report: ReconcileReport, ids: readonly string[]): string[] {
  const general = report.errors.some((e) => e.bookId === undefined);
  if (general) return [...ids];
  const named = new Set(report.errors.map((e) => e.bookId));
  return ids.filter((id) => named.has(id));
}

/** True when the Kobo answers (a directory listing over SSH). */
export async function koboReachable(ctx: KoboContext): Promise<boolean> {
  try {
    await ctx.transport.list();
    return true;
  } catch {
    return false;
  }
}

/**
 * What the services call instead of `reconcile`. Without the queue (`ctx.queue` false: tests, local CLI) it is exactly
 * `reconcile`. With it, a Kobo that is off or a failed sync leaves the books in the queue and the report says so.
 */
export async function reconcileOrQueue(
  ctx: KoboContext,
  ids: readonly string[],
): Promise<ReconcileReport> {
  if (!koboAllowed()) return emptyReconcileReport();
  if (!ctx.queue) return reconcile(ctx, ids);
  if (!(await koboReachable(ctx))) {
    await enqueueBooks(ctx.dataDir, ids, "asleep");
    return queuedReport(ids.length);
  }
  const report = await reconcile(ctx, ids);
  const failed = failedIds(report, ids);
  await clearQueue(ctx.dataDir, ids.filter((id) => !failed.includes(id)));
  if (failed.length > 0) await enqueueBooks(ctx.dataDir, failed, "failed");
  return report;
}

function queuedReport(count: number): ReconcileReport {
  const report = emptyReconcileReport();
  report.warnings.push({
    code: "queued",
    message:
      count === 1
        ? "Il Kobo è spento: il libro è in attesa e verrà sincronizzato appena si accende."
        : `Il Kobo è spento: ${count} libri in attesa, verranno sincronizzati appena si accende.`,
  });
  return report;
}

export type DrainStatus = "empty" | "asleep" | "synced" | "partial";

export interface DrainResult {
  status: DrainStatus;
  /** Books that were in the queue when the drain started. */
  pending: number;
  report?: ReconcileReport;
  /** Books whose highlights changed on this pull (only when `pullHighlights` was asked for). */
  highlightsUpdated?: number;
  /** KOReader's reading statistics on this pull (only when `pullHighlights` was asked for; absent if it failed). */
  readingStats?: ReadingStatsPullResult["status"];
}

export interface DrainOptions {
  /** After the queue, bring the highlights and the reading statistics back from the Kobo (the manual "sincronizza ora"). */
  pullHighlights?: boolean;
}

/** Highlights of every book and the reading statistics, pulled from the Kobo; failures never fail the drain. */
async function pullAllHighlights(
  live: KoboContext,
): Promise<Pick<DrainResult, "highlightsUpdated" | "readingStats">> {
  let highlightsUpdated = 0;
  try {
    const { books } = await readAllBooks(live.dataDir);
    const result = await pullHighlights(live, books);
    highlightsUpdated = result.items.filter((i) => i.status === "updated").length;
  } catch {
    // counted as nothing new
  }
  try {
    const stats = await pullReadingStats(live);
    return { highlightsUpdated, readingStats: stats.status };
  } catch (error) {
    console.warn(`[kobo] reading statistics not pulled: ${(error as Error).message}`);
    return { highlightsUpdated };
  }
}

/**
 * Empties the queue if the Kobo answers. `resolve` can swap in a context that points at the Kobo's new address
 * (see discovery.ts); it returns null when the Kobo cannot be found. Books that no longer exist are dropped.
 */
export async function drainKoboQueue(
  ctx: KoboContext,
  resolve: (ctx: KoboContext) => Promise<KoboContext | null> = async (c) =>
    (await koboReachable(c)) ? c : null,
  options: DrainOptions = {},
): Promise<DrainResult> {
  if (!koboAllowed()) return { status: "empty", pending: 0 };
  const queue = await listQueue(ctx.dataDir);
  if (queue.length === 0 && !options.pullHighlights) return { status: "empty", pending: 0 };
  const live = await resolve(ctx);
  if (!live) return { status: "asleep", pending: queue.length };
  if (queue.length === 0) return { status: "empty", pending: 0, ...(await pullAllHighlights(live)) };

  const deletions = queue.filter((e) => e.reason === "delete").map((e) => e.bookId);
  const removalReport = emptyReconcileReport();
  const removalFailed: string[] = [];
  for (const bookId of deletions) {
    const r = await removeBookFiles(live, bookId);
    removalReport.actions.push(...r.actions);
    removalReport.warnings.push(...r.warnings);
    removalReport.errors.push(...r.errors);
    if (r.errors.length > 0) removalFailed.push(bookId);
  }
  await clearQueue(ctx.dataDir, deletions.filter((id) => !removalFailed.includes(id)));

  const ids: string[] = [];
  const gone: string[] = [];
  for (const { bookId } of queue.filter((e) => e.reason !== "delete")) {
    try {
      await readBook(ctx.dataDir, bookId);
      ids.push(bookId);
    } catch (error) {
      if (error instanceof BookNotFoundError) gone.push(bookId);
      else throw error;
    }
  }
  await clearQueue(ctx.dataDir, gone);
  if (ids.length === 0) {
    return {
      status: removalFailed.length > 0 ? "partial" : "synced",
      pending: queue.length,
      report: deletions.length > 0 ? removalReport : undefined,
      ...(options.pullHighlights ? await pullAllHighlights(live) : {}),
    };
  }
  const report = await reconcile(live, ids);
  const failed = failedIds(report, ids);
  await clearQueue(ctx.dataDir, ids.filter((id) => !failed.includes(id)));
  if (failed.length > 0) await enqueueBooks(ctx.dataDir, failed, "failed");
  return {
    status: failed.length > 0 ? "partial" : "synced",
    pending: queue.length,
    report,
    ...(options.pullHighlights ? await pullAllHighlights(live) : {}),
  };
}
