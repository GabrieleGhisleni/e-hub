import { Loader2Icon, Trash2Icon } from "lucide-react";
import { useMemo, useState } from "react";
import type { BookCard } from "@shared/schema";
import { statusLabel } from "@shared/labels";
import { Button } from "@ehub/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@ehub/ui/components/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ehub/ui/components/select";
import { BOOK_STATUSES, type BookStatus } from "@shared/schema";
import { adminApi } from "./api";
import { Field, TagsField } from "./book-form-fields";
import { EMPTY_BULK, buildBulkPatch, describeBulkPatch, type BulkFormState } from "./lib/bulk";
import { friendlyMessage } from "./lib/errors";
import { collectTags, type TagUsage } from "./lib/tags";
import { announceError, announceWrite } from "./notify";
import { useEreader } from "./ereader";

const KEEP = "__keep__";

export function BulkEditDialog({
  open,
  onOpenChange,
  books,
  topics,
  allTags,
  onApplied,
  onDeleted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The selected books. */
  books: readonly BookCard[];
  topics: readonly { id: string; label: string }[];
  allTags: readonly TagUsage[];
  onApplied: () => void;
  onDeleted: (remainingIds: readonly string[]) => void;
}) {
  const kindle = useEreader() === "kindle";
  const [state, setState] = useState<BulkFormState>(EMPTY_BULK);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteFailures, setDeleteFailures] = useState<{ title: string; message: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const selectedTags = useMemo(() => collectTags(books), [books]);
  const patch = buildBulkPatch(state);
  const lines = patch
    ? describeBulkPatch(patch, {
        topic: (id) => topics.find((t) => t.id === id)?.label ?? id,
        status: statusLabel,
      })
    : [];
  const count = books.length;

  async function apply() {
    if (!patch || busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await adminApi.bulkUpdate({ ids: books.map((b) => b.id), patch });
      announceWrite(
        `${response.books.length === 1 ? "1 libro aggiornato" : `${response.books.length} libri aggiornati`}`,
        response.report,
      );
      setState(EMPTY_BULK);
      onApplied();
    } catch (e) {
      setError(friendlyMessage(e));
      announceError("Modifica in blocco non riuscita", e);
      setBusy(false);
      return;
    }
    setBusy(false);
  }

  async function remove() {
    if (busy || !confirmDelete || count === 0) return;
    setBusy(true);
    setDeleteFailures([]);
    const titles = new Map(books.map(({ id, title }) => [id, title]));
    const { deletedIds, failures, report } = await adminApi.bulkDelete([...titles.keys()]);
    if (deletedIds.length > 0) {
      announceWrite(
        deletedIds.length === 1 ? "1 libro eliminato" : `${deletedIds.length} libri eliminati`,
        report,
      );
    }
    setBusy(false);
    if (failures.size > 0) {
      setDeleteFailures(
        [...failures].map(([id, error]) => ({
          title: titles.get(id) ?? id,
          message: friendlyMessage(error),
        })),
      );
    } else {
      setState(EMPTY_BULK);
      setConfirmDelete(false);
    }
    onDeleted([...failures.keys()]);
  }

  function changeOpen(next: boolean) {
    if (busy) return;
    if (!next) {
      setState(EMPTY_BULK);
      setError(null);
      setConfirmDelete(false);
      setDeleteFailures([]);
    }
    onOpenChange(next);
  }

  if (confirmDelete) {
    return (
      <Dialog open={open} onOpenChange={changeOpen}>
        <DialogContent role="alertdialog" className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Eliminare {count === 1 ? "il libro selezionato" : `i ${count} libri selezionati`}?
            </DialogTitle>
            <DialogDescription>
              {kindle
                ? "La cancellazione è irreversibile. Sul Kindle i libri restano: toglili da Amazon, in «Gestisci contenuti e dispositivi»."
                : "La cancellazione è irreversibile. Se i libri sono sul Kobo, perderai anche i loro progressi e le loro annotazioni sul dispositivo. Gli EPUB nella cache restano disponibili."}
            </DialogDescription>
          </DialogHeader>
          <ul className="max-h-40 space-y-1 overflow-y-auto text-sm">
            {books.map(({ id, title }) => (
              <li key={id}>{title}</li>
            ))}
          </ul>
          {deleteFailures.length > 0 ? (
            <div role="alert" className="text-sm text-destructive">
              <p className="font-medium">Errori durante l’eliminazione</p>
              <ul className="mt-2 list-disc space-y-1 pl-4">
                {deleteFailures.map(({ title, message }, i) => (
                  <li key={i}>
                    {title} · {message}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <DialogFooter>
            <Button
              variant="outline"
              autoFocus
              disabled={busy}
              onClick={() => {
                setConfirmDelete(false);
                setDeleteFailures([]);
              }}
            >
              Annulla
            </Button>
            <Button
              variant="destructive"
              disabled={busy || count === 0}
              onClick={() => void remove()}
            >
              {busy ? <Loader2Icon className="animate-spin" /> : <Trash2Icon aria-hidden />}
              {busy ? "Eliminazione…" : count === 1 ? "Elimina il libro" : `Elimina ${count} libri`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            Modifica in blocco · {count === 1 ? "1 libro" : `${count} libri`}
          </DialogTitle>
          <DialogDescription>
            Imposta solo ciò che vuoi cambiare: il resto resta com&rsquo;è. I tag si confrontano
            senza distinguere maiuscole e accenti.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <Field label="Argomento" htmlFor="bulk-topic">
            <Select
              value={state.topic === "" ? KEEP : state.topic}
              onValueChange={(v) => setState({ ...state, topic: v === KEEP ? "" : v })}
              disabled={busy}
            >
              <SelectTrigger id="bulk-topic" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={KEEP}>Non cambiare</SelectItem>
                {topics.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field
            label="Stato"
            htmlFor="bulk-status"
            hint={state.topic !== "" && !kindle ? "Cambiare argomento aggiorna la serie sul Kobo." : undefined}
          >
            <Select
              value={state.status === "" ? KEEP : state.status}
              onValueChange={(v) =>
                setState({ ...state, status: v === KEEP ? "" : (v as BookStatus) })
              }
              disabled={busy}
            >
              <SelectTrigger id="bulk-status" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={KEEP}>Non cambiare</SelectItem>
                {BOOK_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {statusLabel(s)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Aggiungi tag" htmlFor="bulk-add-tags">
            <TagsField
              id="bulk-add-tags"
              label="Tag da aggiungere"
              value={state.addTags}
              onChange={(v) => setState({ ...state, addTags: v })}
              allTags={allTags}
              disabled={busy}
              placeholder="Tag da aggiungere"
            />
          </Field>
          <Field
            label="Rimuovi tag"
            htmlFor="bulk-remove-tags"
            hint="I suggerimenti sono i tag dei libri selezionati."
          >
            <TagsField
              id="bulk-remove-tags"
              label="Tag da rimuovere"
              value={state.removeTags}
              onChange={(v) => setState({ ...state, removeTags: v })}
              allTags={selectedTags}
              disabled={busy}
              placeholder="Tag da rimuovere"
            />
          </Field>
        </div>

        {lines.length > 0 ? (
          <p className="rounded-lg bg-muted/60 px-3 py-2 text-sm">
            Verrà applicato a {count === 1 ? "1 libro" : `${count} libri`}: {lines.join(" · ")}.
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}

        <DialogFooter>
          <Button
            variant="ghost"
            className="text-destructive sm:mr-auto"
            onClick={() => setConfirmDelete(true)}
            disabled={busy || count === 0}
          >
            <Trash2Icon aria-hidden />
            Elimina selezionati…
          </Button>
          <Button variant="ghost" onClick={() => changeOpen(false)} disabled={busy}>
            Annulla
          </Button>
          <Button onClick={() => void apply()} disabled={busy || !patch}>
            {busy ? (
              <>
                <Loader2Icon className="animate-spin" />
                Applicazione…
              </>
            ) : (
              "Applica"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
