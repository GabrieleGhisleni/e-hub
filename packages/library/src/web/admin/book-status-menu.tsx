/** The reading-status pill of the book page, for who can edit: a menu that saves right away. */
import { ChevronDownIcon, Loader2Icon } from "lucide-react";
import { useState } from "react";
import { STATUS_LABELS } from "@shared/labels";
import { BOOK_STATUSES, type BookDetail, type BookStatus } from "@shared/schema";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@ehub/ui/components/dropdown-menu";
import { STATUS_PILL, StatusDot } from "@library/components/status-badge";
import { cn } from "@library/lib/utils";
import { adminApi } from "./api";
import { isSettled, saveBookStatus, shownStatus, type PendingStatus } from "./lib/book-status";
import { announceError, announceWrite } from "./notify";

export function BookStatusMenu({ book }: { book: Pick<BookDetail, "id" | "status"> }) {
  const [pending, setPending] = useState<PendingStatus | null>(null);
  // State adjusted while rendering: from here on the stored value is the one to show.
  if (isSettled(book.status, pending)) setPending(null);
  const status = shownStatus(book.status, pending);
  const saving = pending?.saving ?? false;

  function choose(next: BookStatus) {
    if (next === status || saving) return;
    void saveBookStatus({
      id: book.id,
      status: next,
      update: adminApi.updateBook,
      setPending,
      onSaved: (response) => announceWrite(`Stato: ${STATUS_LABELS[next]}`, response.report),
      onError: (error) => announceError("Stato di lettura non salvato", error),
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Stato di lettura: ${STATUS_LABELS[status]}`}
          aria-busy={saving || undefined}
          className={cn(
            STATUS_PILL,
            "cursor-pointer pr-2.5 outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40",
          )}
        >
          <StatusDot status={status} />
          {STATUS_LABELS[status]}
          {saving ? (
            <Loader2Icon aria-hidden className="size-3.5 animate-spin text-muted-foreground" />
          ) : (
            <ChevronDownIcon aria-hidden className="size-3.5 text-muted-foreground" />
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-48">
        <DropdownMenuLabel>Stato di lettura</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={status} onValueChange={(value) => choose(value as BookStatus)}>
          {BOOK_STATUSES.map((value) => (
            <DropdownMenuRadioItem key={value} value={value} disabled={saving}>
              <StatusDot status={value} />
              {STATUS_LABELS[value]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
