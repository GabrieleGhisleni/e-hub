/** Summaries of reconcile reports and API errors for the UI (pure, unit-tested). */
import type { ReconcileAction, ReconcileReport } from "../../../shared/api.ts";

export interface ReportSummary {
  done: number;
  planned: number;
  failed: number;
  warnings: number;
  errors: number;
  /** Warnings or errors or failed actions: the report deserves to be shown. */
  needsAttention: boolean;
  /** One Italian sentence, e.g. "2 file caricati, 1 spostato · 1 errore". */
  text: string;
}

const DONE_LABEL: Record<ReconcileAction["type"], [string, string]> = {
  upload: ["file inviato al Kobo", "file inviati al Kobo"],
  rename: ["file rinominato sul Kobo", "file rinominati sul Kobo"],
  remove: ["elemento rimosso dal Kobo", "elementi rimossi dal Kobo"],
  metadata: ["scheda aggiornata sul Kobo", "schede aggiornate sul Kobo"],
  send: ["libro inviato al Kindle", "libri inviati al Kindle"],
};

export const ACTION_TYPE_LABEL: Record<ReconcileAction["type"], string> = {
  upload: "Invio",
  rename: "Rinomina",
  remove: "Rimozione",
  metadata: "Metadati",
  send: "Invio al Kindle",
};

export const ACTION_STATUS_LABEL: Record<ReconcileAction["status"], string> = {
  planned: "previsto",
  done: "fatto",
  failed: "fallito",
};

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** A report of a Send to Kindle (a `send` action, or a Kindle error) rather than of the Kobo. */
export function isKindleReport(report: ReconcileReport): boolean {
  return (
    report.actions.some((a) => a.type === "send") ||
    report.errors.some((e) => e.code.startsWith("kindle-"))
  );
}

export function summarizeReport(report: ReconcileReport): ReportSummary {
  const done = report.actions.filter((a) => a.status === "done");
  const planned = report.actions.filter((a) => a.status === "planned").length;
  const failed = report.actions.filter((a) => a.status === "failed").length;
  const parts: string[] = [];
  for (const type of Object.keys(DONE_LABEL) as ReconcileAction["type"][]) {
    const n = done.filter((a) => a.type === type).length;
    if (n > 0) parts.push(plural(n, ...DONE_LABEL[type]));
  }
  const problems: string[] = [];
  if (report.errors.length > 0) problems.push(plural(report.errors.length, "errore", "errori"));
  if (report.warnings.length > 0) {
    problems.push(plural(report.warnings.length, "avviso", "avvisi"));
  }
  let text =
    parts.length > 0 ? parts.join(", ") : isKindleReport(report) ? "Nessun invio al Kindle" : "Nessuna operazione sul Kobo";
  if (problems.length > 0) text += ` · ${problems.join(", ")}`;
  return {
    done: done.length,
    planned,
    failed,
    warnings: report.warnings.length,
    errors: report.errors.length,
    needsAttention: report.errors.length > 0 || report.warnings.length > 0 || failed > 0,
    text,
  };
}

/** Last path segment, for compact action lines. */
export function baseName(path: string | undefined): string {
  if (!path) return "";
  const parts = path.split("/").filter(Boolean);
  return parts[parts.length - 1] ?? path;
}
