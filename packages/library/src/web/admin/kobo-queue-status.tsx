/**
 * Hosted setup: the Kobo sleeps, so syncs wait in a queue (docs/hosting.md). Shows how many books are waiting and
 * lets you try the sync right away (the only way: the Pi no longer polls the Kobo). Always shown (the sync also pulls highlights); a badge counts the books waiting.
 */
import { RefreshCwIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@ehub/ui/components/button";

const QUEUE_URL = "/api/library/kobo/queue";
const SYNC_URL = "/api/library/kobo/sync";

export async function fetchPending(fetchImpl: typeof fetch = fetch): Promise<number> {
  try {
    const response = await fetchImpl(QUEUE_URL, { headers: { Accept: "application/json" } });
    if (!response.ok) return 0;
    const body = (await response.json()) as { pending?: unknown };
    return Array.isArray(body.pending) ? body.pending.length : 0;
  } catch {
    return 0;
  }
}

export interface KoboQueue {
  /** Books waiting for the Kobo. */
  pending: number;
  busy: boolean;
  /** Runs the sync now; the outcome is reported with a toast. */
  syncNow: () => Promise<void>;
}

/**
 * The Kobo queue, shared by the admin bar's inline button and its "…" menu. With `enabled` false (a Kindle user, or
 * the reader not known yet) nothing is fetched.
 */
export function useKoboQueue(enabled: boolean): KoboQueue {
  const [pending, setPending] = useState(0);
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(() => void fetchPending().then(setPending), []);
  useEffect(() => {
    if (!enabled) return;
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    return () => window.clearInterval(timer);
  }, [enabled, refresh]);

  const syncNow = useCallback(async () => {
    setBusy(true);
    try {
      const response = await fetch(SYNC_URL, { method: "POST" });
      const body = (await response.json()) as { status?: string };
      if (!response.ok) toast.error("Sincronizzazione non riuscita.");
      else if (body.status === "asleep") toast.info("Il Kobo è spento o senza SSH: accendilo e premi di nuovo «Sincronizza ora».");
      else toast.success("Kobo sincronizzato.");
    } catch {
      toast.error("Non riesco a raggiungere il server.");
    } finally {
      setBusy(false);
      refresh();
    }
  }, [refresh]);

  return { pending, busy, syncNow };
}

/** The inline «Sincronizza ora» button with the count of waiting books (wide screens). */
export function KoboQueueStatus({ queue }: { queue: KoboQueue }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground" role="status">
      <Button variant="ghost" size="sm" onClick={() => void queue.syncNow()} disabled={queue.busy}>
        <RefreshCwIcon className={queue.busy ? "animate-spin" : undefined} />
        Sincronizza ora
        {queue.pending > 0 ? (
          <span
            className="rounded-full bg-primary px-1.5 text-[10px] font-medium text-primary-foreground"
            aria-label={
              queue.pending === 1
                ? "1 libro in attesa del Kobo"
                : `${queue.pending} libri in attesa del Kobo`
            }
          >
            {queue.pending}
          </span>
        ) : null}
      </Button>
    </span>
  );
}
