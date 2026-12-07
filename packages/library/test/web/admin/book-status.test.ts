import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BookWriteResponse } from "@shared/api.ts";
import { emptyReconcileReport } from "@shared/api.ts";
import type { BookDetail } from "@shared/schema.ts";
import { adminApi } from "@library/admin/api.ts";
import { BookAdminActions } from "@library/admin/book-admin-actions.tsx";
import {
  isSettled,
  saveBookStatus,
  shownStatus,
  type PendingStatus,
} from "@library/admin/lib/book-status.ts";
import { ApiRequestError, friendlyMessage } from "@library/admin/lib/errors.ts";

const ID = "eec5cpre";
const stored = { id: ID, title: "Libro di prova", authors: ["Autore Uno"], topic: "unsorted", status: "read" };
const response = { book: stored, report: emptyReconcileReport() } as unknown as BookWriteResponse;

afterEach(() => vi.unstubAllGlobals());

/** Runs a save with mocks and records, in order, what the page would show and report. */
function run(update: Parameters<typeof saveBookStatus>[0]["update"]) {
  const pending: (PendingStatus | null)[] = [];
  const onSaved = vi.fn();
  const onError = vi.fn();
  const done = saveBookStatus({
    id: ID,
    status: "reading",
    update,
    setPending: (next) => pending.push(next),
    onSaved,
    onError,
  });
  return { done, pending, onSaved, onError };
}

describe("saving the reading status from the book page", () => {
  it("shows the new status before the server answers, then keeps it", async () => {
    let answer!: (value: BookWriteResponse) => void;
    const update = vi.fn(() => new Promise<BookWriteResponse>((resolve) => (answer = resolve)));
    const { done, pending, onSaved, onError } = run(update);

    expect(update).toHaveBeenCalledWith(ID, { status: "reading" });
    expect(pending).toEqual([{ status: "reading", saving: true }]);
    expect(shownStatus("read", pending.at(-1)!)).toBe("reading");

    answer(response);
    await done;
    expect(pending.at(-1)).toEqual({ status: "reading", saving: false });
    expect(onSaved).toHaveBeenCalledWith(response);
    expect(onError).not.toHaveBeenCalled();
  });

  it("goes back to the stored status and reports a readable error when the save fails", async () => {
    const failure = new ApiRequestError({ status: 0, code: "network", message: "Failed to fetch" });
    const { done, pending, onSaved, onError } = run(vi.fn().mockRejectedValue(failure));
    await done;

    expect(pending.at(-1)).toBeNull();
    expect(shownStatus("read", pending.at(-1)!)).toBe("read");
    expect(onSaved).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(failure);
    expect(friendlyMessage(failure)).toContain("Impossibile comunicare con il server");
  });

  it("drops the optimistic value only once the refreshed book shows it", () => {
    expect(isSettled("read", { status: "reading", saving: false })).toBe(false);
    expect(isSettled("reading", { status: "reading", saving: true })).toBe(false);
    expect(isSettled("reading", { status: "reading", saving: false })).toBe(true);
    expect(isSettled("reading", null)).toBe(false);
  });

  it("patches the book through the same API as the edit form", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({ book: { ...stored, status: "reading" }, report: emptyReconcileReport() }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { done, onSaved, onError } = run(adminApi.updateBook);
    await done;

    expect(onError).not.toHaveBeenCalled();
    expect(onSaved).toHaveBeenCalled();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`/api/library/books/${ID}`);
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(String(init.body))).toEqual({ status: "reading" });
  });

  it("is a menu button for who can edit", () => {
    const html = renderToStaticMarkup(
      createElement(BookAdminActions, {
        book: stored as unknown as BookDetail,
        index: undefined,
        placement: "status",
      }),
    );
    expect(html).toContain('aria-label="Stato di lettura: Letto"');
    expect(html).toContain('aria-haspopup="menu"');
  });
});
