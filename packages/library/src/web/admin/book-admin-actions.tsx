import { EllipsisIcon, ImageIcon, PencilIcon, SendIcon, SparklesIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { adminApi } from "./api";
import { useEreader } from "./ereader";
import { announceError } from "./notify";
import { Button } from "@ehub/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@ehub/ui/components/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@ehub/ui/components/tooltip";
import { BookChat } from "./book-chat";
import { BookStatusMenu } from "./book-status-menu";
import { ChangeCoverDialog } from "./change-cover-dialog";
import { DeleteBookDialog } from "./delete-book-dialog";
import { EditBookSheet } from "./edit-book-sheet";
import { SummarizeBookDialog } from "./summarize-book-dialog";
import { ADMIN_BUNDLE_MARKER } from "./marker";
import type { BookAdminActionsProps } from "./types";
import { BookCover } from "@library/components/book-cover";

export function BookAdminActions({ book, index, placement }: BookAdminActionsProps) {
  const [dialog, setDialog] = useState<"edit" | "cover" | "summary" | "delete" | null>(null);
  const setOpen = (name: NonNullable<typeof dialog>) => (open: boolean) =>
    setDialog(open ? name : null);
  const summaryLabel = book.summary ? "Rigenera sintesi" : "Genera sintesi";
  const ereader = useEreader();
  const [sending, setSending] = useState(false);

  async function sendToKindle() {
    setSending(true);
    try {
      const { report } = await adminApi.sendToKindle(book.id);
      const sent = report.actions.find((a) => a.type === "send");
      toast.success("Libro inviato al Kindle.", {
        description: sent?.to ? `A ${sent.to}: arriva in qualche minuto.` : undefined,
      });
    } catch (error) {
      announceError("Invio al Kindle non riuscito", error);
    } finally {
      setSending(false);
    }
  }

  // Keyed by book: the optimistic value of one book never shows on another.
  if (placement === "status") return <BookStatusMenu key={book.id} book={book} />;

  if (placement === "cover") {
    return (
      <>
        <button
          type="button"
          aria-label="Cambia copertina"
          className="group/cover relative block w-full cursor-pointer self-start rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring"
          onClick={() => setDialog("cover")}
        >
          <BookCover key={book.coverUrl} book={book} eager>
            <span className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 bg-black/75 px-2 py-1.5 text-sm font-medium text-white transition-opacity sm:py-2 [@media(hover:hover)]:opacity-0 group-hover/cover:opacity-100 group-focus-visible/cover:opacity-100">
              <ImageIcon aria-hidden className="size-4" />
              {/* On phones the cover is small: the icon is enough (the button has its own label). */}
              <span className="hidden sm:inline">Cambia copertina</span>
            </span>
          </BookCover>
        </button>
        <ChangeCoverDialog book={book} open={dialog === "cover"} onOpenChange={setOpen("cover")} />
      </>
    );
  }

  if (placement === "summary") {
    return (
      <>
        <Button variant="outline" size="sm" onClick={() => setDialog("summary")}>
          <SparklesIcon aria-hidden />
          {summaryLabel}
        </Button>
        <SummarizeBookDialog
          book={book}
          open={dialog === "summary"}
          onOpenChange={setOpen("summary")}
        />
      </>
    );
  }

  return (
    <div data-elib-admin={ADMIN_BUNDLE_MARKER} className="flex items-center gap-2">
      <BookChat book={book} />
      <TooltipProvider delayDuration={300}>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              aria-label="Modifica libro"
              onClick={() => setDialog("edit")}
            >
              <PencilIcon aria-hidden />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Modifica libro</TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon" aria-label="Altre azioni" title="Altre azioni">
            <EllipsisIcon aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        {/* The default width is the trigger's (an icon): wide enough for one line per entry. */}
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem onSelect={() => setDialog("cover")}>
            <ImageIcon aria-hidden />
            Cambia copertina
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDialog("summary")}>
            <SparklesIcon aria-hidden />
            {summaryLabel}
          </DropdownMenuItem>
          {ereader === "kindle" ? (
            <DropdownMenuItem disabled={sending} onSelect={() => void sendToKindle()}>
              <SendIcon aria-hidden />
              {sending ? "Invio al Kindle…" : "Invia al Kindle"}
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setDialog("delete")}>
            <Trash2Icon aria-hidden />
            Elimina libro
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <EditBookSheet
        book={book}
        index={index}
        open={dialog === "edit"}
        onOpenChange={setOpen("edit")}
      />
      <ChangeCoverDialog book={book} open={dialog === "cover"} onOpenChange={setOpen("cover")} />
      <SummarizeBookDialog
        book={book}
        open={dialog === "summary"}
        onOpenChange={setOpen("summary")}
      />
      <DeleteBookDialog book={book} open={dialog === "delete"} onOpenChange={setOpen("delete")} />
    </div>
  );
}
