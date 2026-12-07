/** Optimistic change of the reading status from the book page (no React here: tested with mocks). */
import type { BookPatch, BookWriteResponse } from "../../../shared/api.ts";
import type { BookStatus } from "../../../shared/schema.ts";

/** The status chosen on the page while the stored book does not show it yet. */
export interface PendingStatus {
  status: BookStatus;
  /** The PATCH is still running. */
  saving: boolean;
}

export function shownStatus(stored: BookStatus, pending: PendingStatus | null): BookStatus {
  return pending?.status ?? stored;
}

/** The refreshed book caught up with the saved value: the optimistic one can be dropped. */
export function isSettled(stored: BookStatus, pending: PendingStatus | null): boolean {
  return pending !== null && !pending.saving && pending.status === stored;
}

/** Shows `status` right away, then saves it; a failure goes back to the stored value and is reported. */
export async function saveBookStatus({
  id,
  status,
  update,
  setPending,
  onSaved,
  onError,
}: {
  id: string;
  status: BookStatus;
  update: (id: string, patch: BookPatch) => Promise<BookWriteResponse>;
  setPending: (pending: PendingStatus | null) => void;
  onSaved: (response: BookWriteResponse) => void;
  onError: (error: unknown) => void;
}): Promise<void> {
  setPending({ status, saving: true });
  let response: BookWriteResponse;
  try {
    response = await update(id, { status });
  } catch (error) {
    setPending(null);
    onError(error);
    return;
  }
  setPending({ status, saving: false });
  onSaved(response);
}
