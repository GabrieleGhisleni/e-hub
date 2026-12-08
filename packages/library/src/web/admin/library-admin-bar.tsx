/**
 * Admin bar of the library list, on the same row as the result count: add book (from an EPUB file or from Z-Library),
 * topics, and selection mode with bulk edit. Below `sm` (phones) the secondary actions — Kobo sync, select, topics —
 * move into a "…" menu, so the row stays on one line and the first cover stays above the fold.
 */
import {
  CheckSquareIcon,
  EllipsisIcon,
  FolderTreeIcon,
  FileUpIcon,
  LibraryBigIcon,
  PencilLineIcon,
  PlusIcon,
  RefreshCwIcon,
  XIcon,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "@ehub/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@ehub/ui/components/dropdown-menu";
import { useMediaQuery } from "@library/hooks/use-media-query";
import { useLibrarySelection } from "@library/selection";
import { BulkEditDialog } from "./bulk-edit-dialog";
import { useEreader } from "./ereader";
import { KoboQueueStatus, useKoboQueue } from "./kobo-queue-status";
import { ZlibrarySearchSheet } from "./zlibrary-search-sheet";
import { collectTags } from "./lib/tags";
import { ADMIN_BUNDLE_MARKER } from "./marker";
import type { LibraryAdminBarProps } from "./types";
import { libraryPath } from "@library/lib/paths";

/** Tailwind's `sm`: from here the secondary actions sit in the row, below it they go into the "…" menu. */
const WIDE_SCREEN = "(min-width: 40rem)";

export function LibraryAdminBar({ index, visibleBooks }: LibraryAdminBarProps) {
  const selection = useLibrarySelection();
  const navigate = useNavigate();
  const [bulkOpen, setBulkOpen] = useState(false);
  const [zlibraryOpen, setZlibraryOpen] = useState(false);
  const ereader = useEreader();
  const kobo = ereader === "kobo";
  const queue = useKoboQueue(kobo);
  const wide = useMediaQuery(WIDE_SCREEN, true);
  const canSelect = index.books.length > 0;
  const count = selection.selectedIds.size;
  const selectedBooks = useMemo(
    () => index.books.filter((b) => selection.selectedIds.has(b.id)),
    [index.books, selection.selectedIds],
  );
  const allTags = useMemo(() => collectTags(index.books), [index.books]);
  const allVisibleSelected =
    visibleBooks.length > 0 && visibleBooks.every((b) => selection.selectedIds.has(b.id));

  // Phones: the "…" menu. Selection mode keeps its own buttons, so the menu then only carries the Kobo sync.
  const overflow =
    !wide && (kobo || !selection.selecting) ? (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" className="relative" aria-label="Altre azioni">
            <EllipsisIcon />
            {kobo && queue.pending > 0 ? (
              <span aria-hidden className="absolute top-1 right-1 size-2 rounded-full bg-primary" />
            ) : null}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-auto">
          {kobo ? (
            <DropdownMenuItem disabled={queue.busy} onSelect={() => void queue.syncNow()}>
              <RefreshCwIcon className={queue.busy ? "animate-spin" : undefined} />
              Sincronizza ora
              {queue.pending > 0 ? (
                <span className="ml-auto pl-3 text-xs tabular-nums text-muted-foreground">
                  {queue.pending} in attesa
                </span>
              ) : null}
            </DropdownMenuItem>
          ) : null}
          {kobo && !selection.selecting ? <DropdownMenuSeparator /> : null}
          {selection.selecting ? null : (
            <>
              {canSelect ? (
                <DropdownMenuItem onSelect={() => selection.setSelecting(true)}>
                  <CheckSquareIcon />
                  Seleziona
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem onSelect={() => navigate(libraryPath("admin/topics"))}>
                <FolderTreeIcon />
                Argomenti
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    ) : null;

  return (
    <div
      data-elib-admin={ADMIN_BUNDLE_MARKER}
      role="toolbar"
      aria-label="Strumenti di amministrazione"
      className="flex flex-wrap items-center justify-end gap-x-1 gap-y-1 text-sm"
    >
      {kobo && wide ? <KoboQueueStatus queue={queue} /> : null}
      {selection.selecting ? (
        <>
          <span className="tabular-nums text-muted-foreground" aria-live="polite">
            {count === 1 ? "1 selezionato" : `${count} selezionati`}
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              allVisibleSelected
                ? selection.clear()
                : selection.setSelected(visibleBooks.map((b) => b.id))
            }
            disabled={visibleBooks.length === 0}
          >
            {allVisibleSelected ? "Deseleziona tutti" : "Seleziona tutti i visibili"}
          </Button>
          {count > 0 && !allVisibleSelected ? (
            <Button variant="ghost" size="sm" onClick={selection.clear}>
              Azzera
            </Button>
          ) : null}
          <Button size="sm" disabled={count === 0} onClick={() => setBulkOpen(true)}>
            <PencilLineIcon />
            Modifica in blocco
          </Button>
          <Button variant="ghost" size="sm" onClick={() => selection.setSelecting(false)}>
            <XIcon />
            Fine
          </Button>
          {overflow}
          <BulkEditDialog
            open={bulkOpen}
            onOpenChange={setBulkOpen}
            books={selectedBooks}
            topics={index.topics}
            allTags={allTags}
            onDeleted={(remainingIds) => {
              if (remainingIds.length > 0) {
                selection.setSelected(remainingIds);
              } else {
                setBulkOpen(false);
                selection.setSelecting(false);
              }
            }}
            onApplied={() => {
              setBulkOpen(false);
              selection.setSelecting(false);
            }}
          />
        </>
      ) : (
        <>
          {wide ? (
            <>
              {canSelect ? (
                <Button variant="ghost" size="sm" onClick={() => selection.setSelecting(true)}>
                  <CheckSquareIcon />
                  Seleziona
                </Button>
              ) : null}
              <Button asChild variant="ghost" size="sm">
                <Link to={libraryPath("admin/topics")}>
                  <FolderTreeIcon />
                  Argomenti
                </Link>
              </Button>
            </>
          ) : null}
          {overflow}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm">
                <PlusIcon />
                Aggiungi libro
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => navigate(libraryPath("admin/upload"))}>
                <FileUpIcon />
                Da un file EPUB
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setZlibraryOpen(true)}>
                <LibraryBigIcon />
                Da Z-Library
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      )}
      {/* Outside the branch above: the sheet keeps its query and results when selection mode toggles. */}
      <ZlibrarySearchSheet open={zlibraryOpen} onOpenChange={setZlibraryOpen} />
    </div>
  );
}
