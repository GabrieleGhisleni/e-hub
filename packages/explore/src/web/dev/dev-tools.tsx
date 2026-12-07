/*
 * Local-only explorations UI (the dev server): chat, proposals, verdicts, sources, notes, EPUB uploads. Loaded
 * lazily through `../dev-slots.tsx`, so none of this code is in the static build.
 */
import {
  BookPlusIcon,
  CheckIcon,
  CompassIcon,
  PencilIcon,
  PlusIcon,
  RotateCcwIcon,
  SearchIcon,
  LockIcon,
  Trash2Icon,
  UploadIcon,
  XIcon,
} from "lucide-react";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import { ChatButton, type ToolPartInfo } from "@ehub/chat/web";
import { NoteEditor } from "@ehub/notes";
import { Container, PageHeader } from "@ehub/ui";
import { Button } from "@ehub/ui/components/button";
import { Checkbox } from "@ehub/ui/components/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@ehub/ui/components/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@ehub/ui/components/dropdown-menu";
import { Input } from "@ehub/ui/components/input";
import { Label } from "@ehub/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ehub/ui/components/select";
import { Textarea } from "@ehub/ui/components/textarea";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@ehub/ui/components/tooltip";
import { Toaster } from "@ehub/ui/components/sonner";
import { VERDICT_LABELS, formatVerdict, type VerdictDecision } from "../../labels.ts";
import type { BookSource, Exploration } from "../../schema.ts";
import type { ZlibraryPicker, ZlibrarySelection } from "../integrations.ts";
import { explorationHref } from "../format.ts";
import {
  ExploreApiError,
  type ExploreStore,
  type KoboResult,
  type LibraryBookRef,
  type LibraryTopic,
  type VerdictInput,
} from "../store.ts";
import { PROPOSAL_TOOL, parseChapterText, readProposal } from "../proposal-input.ts";
import { notebookChunk } from "../notebook-input.ts";
import { NotebookProposalCard } from "./notebook-proposal.tsx";
import { PROPOSE_NOTEBOOK_TOOL } from "../../chat/notebook.ts";
import type { ProposeVerdictsInput } from "../../chat/proposal.ts";

const EXPLORATION_SUGGESTIONS = [
  "Cosa dicono le fonti sulla domanda?",
  "Quali capitoli leggere per primi?",
  "Proponi i verdetti",
  "Riorganizza il quaderno",
];

const DECISION_OPTIONS = (Object.keys(VERDICT_LABELS) as VerdictDecision[]).map((value) => ({
  value,
  label: VERDICT_LABELS[value],
}));

const FIELD =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/20 disabled:opacity-50 dark:bg-input/30";

/** Runs a store call, shows its Italian message as a toast on failure. */
function useRun() {
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<unknown>, success?: string): Promise<boolean> => {
    setBusy(true);
    try {
      await action();
      if (success) toast.success(success);
      return true;
    } catch (error) {
      toast.error((error as Error).message || "Operazione non riuscita.");
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

/** Verdict form shared by the source dialog and the proposal rows: decision, chapters (for parts), reason. */
function VerdictFields({
  decision,
  chapters,
  reason,
  onChange,
  disabled,
  label,
}: {
  decision: VerdictDecision;
  chapters: string;
  reason: string;
  onChange: (next: { decision: VerdictDecision; chapters: string; reason: string }) => void;
  disabled?: boolean;
  label: string;
}) {
  const id = useId();
  return (
    <div className="grid gap-3">
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-decision`}>Verdetto</Label>
        <select
          id={`${id}-decision`}
          aria-label={`Verdetto per ${label}`}
          className={FIELD}
          value={decision}
          disabled={disabled}
          onChange={(event) =>
            onChange({ decision: event.target.value as VerdictDecision, chapters, reason })
          }
        >
          {DECISION_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      {decision === "parts" ? (
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-chapters`}>Capitoli</Label>
          <Input
            id={`${id}-chapters`}
            aria-label={`Capitoli per ${label}`}
            placeholder="es. 2, 5"
            value={chapters}
            disabled={disabled}
            onChange={(event) => onChange({ decision, chapters: event.target.value, reason })}
          />
        </div>
      ) : null}
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-reason`}>Motivazione</Label>
        <Input
          id={`${id}-reason`}
          aria-label={`Motivazione per ${label}`}
          maxLength={500}
          value={reason}
          disabled={disabled}
          onChange={(event) => onChange({ decision, chapters, reason: event.target.value })}
        />
      </div>
    </div>
  );
}

/** Builds the verdict the server takes from the form fields; a message when they are not valid. */
function verdictFromFields(
  fields: { decision: VerdictDecision; chapters: string; reason: string },
  label: string,
): VerdictInput | string {
  const reason = fields.reason.trim();
  if (reason === "") return `Scrivi una motivazione per ${label}.`;
  if (fields.decision !== "parts") return { decision: fields.decision, reason };
  const chapters = parseChapterText(fields.chapters);
  if (!chapters) return `Indica i capitoli di ${label}, es. 2, 5.`;
  return { decision: "parts", chapters, reason };
}

/** Local-only actions of an exploration: chat, add a source, add to the library, close or reopen. */
export function ExplorationDevToolbar({
  exploration,
  store,
  zlibrary: Zlibrary,
}: {
  exploration: Exploration;
  store: ExploreStore;
  zlibrary?: ZlibraryPicker;
}) {
  const { busy, run } = useRun();
  const [adding, setAdding] = useState(false);
  const [searchingZlibrary, setSearchingZlibrary] = useState(false);
  const upload = useRef<HTMLInputElement>(null);
  const downloaded = useRef(new Map<string, File>());
  const closed = exploration.status === "closed";
  const taken = new Set(exploration.sources.map((s) => s.id));

  return (
    <>
      <Toaster position="bottom-right" closeButton />
      <div className="flex flex-wrap items-center gap-2 max-lg:*:grow lg:flex-col lg:items-stretch">
        <ChatButton
          source={{ kind: "exploration", id: exploration.id }}
          title={exploration.title}
          subtitle={exploration.question}
          suggestions={EXPLORATION_SUGGESTIONS}
          onSaveNote={async (note) => {
            // A failed save throws: the chat tells the model the note was not saved, with the reason.
            try {
              await store.appendNotebook(exploration.id, notebookChunk(note));
              toast.success("Aggiunto al quaderno");
            } catch (error) {
              toast.error((error as Error).message || "Operazione non riuscita.");
              throw error;
            }
          }}
          noteLabels={{
            save: "Aggiungi al quaderno",
            saved: "Nel quaderno",
            savedOutput: "Aggiunto in fondo al quaderno.",
            savedTitle: "Aggiunto al quaderno",
            placeholder: "Fai una domanda, o chiedi di aggiungere al quaderno",
          }}
          renderToolPart={(part: ToolPartInfo) => {
            if (part.toolName === PROPOSAL_TOOL) {
              return <ProposalCard key={part.toolCallId} exploration={exploration} part={part} store={store} />;
            }
            if (part.toolName === PROPOSE_NOTEBOOK_TOOL) {
              return (
                <NotebookProposalCard key={part.toolCallId} exploration={exploration} part={part} store={store} />
              );
            }
            return undefined;
          }}
        />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" disabled={busy}>
              <PlusIcon aria-hidden /> Aggiungi una fonte
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem onSelect={() => setAdding(true)}>Dalla libreria</DropdownMenuItem>
            {Zlibrary ? (
              <DropdownMenuItem onSelect={() => setSearchingZlibrary(true)}>Da Z-Library</DropdownMenuItem>
            ) : null}
            <DropdownMenuItem onSelect={() => upload.current?.click()}>Carica EPUB</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <KoboDevButton ids={[exploration.id]} store={store} variant="outline" size="default" />
        <Button
          variant="outline"
          disabled={busy}
          onClick={() =>
            void run(
              () => store.update(exploration.id, { status: closed ? "open" : "closed" }),
              closed ? "Esplorazione riaperta" : "Esplorazione chiusa",
            )
          }
        >
          {closed ? <RotateCcwIcon aria-hidden /> : <LockIcon aria-hidden />}
          {closed ? "Riapri esplorazione" : "Chiudi esplorazione"}
        </Button>
      </div>
      <input
        ref={upload}
        type="file"
        accept=".epub,application/epub+zip"
        hidden
        disabled={busy}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void run(() => store.uploadEpub(exploration.id, file), "EPUB caricato");
        }}
      />
      {Zlibrary ? (
        <Zlibrary
          open={searchingZlibrary}
          onOpenChange={setSearchingZlibrary}
          selection={{
            label: "Aggiungi all’esplorazione",
            pick: async (book) => {
              const file = downloaded.current.get(book.key) ?? await book.download();
              downloaded.current.set(book.key, file);
              try {
                await store.uploadEpub(exploration.id, file);
              } catch (error) {
                if (!(error instanceof ExploreApiError) || error.code !== "already-exists") throw error;
              }
              downloaded.current.delete(book.key);
              toast.success("Libro aggiunto");
            },
          }}
        />
      ) : null}
      <AddBookDialog
        open={adding}
        onOpenChange={setAdding}
        store={store}
        exploration={exploration}
        taken={taken}
      />
    </>
  );
}

function AddBookDialog({
  open,
  onOpenChange,
  store,
  exploration,
  taken,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  store: ExploreStore;
  exploration: Exploration;
  taken: ReadonlySet<string>;
}) {
  const [books, setBooks] = useState<LibraryBookRef[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const { busy, run } = useRun();

  useEffect(() => {
    if (!open) return;
    let current = true;
    setFailure(null);
    store.libraryBooks().then(
      (list) => {
        if (current) setBooks(list);
      },
      (error: unknown) => {
        if (current) setFailure((error as Error).message);
      },
    );
    return () => {
      current = false;
    };
  }, [open, store]);

  const available = (books ?? []).filter((b) => !taken.has(b.id));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[80vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Aggiungi un libro della libreria</DialogTitle>
          <DialogDescription>Il libro resta in libreria: si esplora il suo testo già in cache.</DialogDescription>
        </DialogHeader>
        {failure ? <p className="text-sm text-destructive">{failure}</p> : null}
        {books === null && !failure ? <p className="text-sm text-muted-foreground">Caricamento…</p> : null}
        {books !== null && available.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nessun altro libro disponibile.</p>
        ) : null}
        <ul className="flex flex-col divide-y divide-border">
          {available.map((book) => (
            <li key={book.id} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{book.title}</p>
                <p className="truncate text-xs text-muted-foreground">{book.authors.join(", ")}</p>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={async () => {
                  const ok = await run(
                    () => store.addBook(exploration.id, book.id),
                    `Aggiunto: ${book.title}`,
                  );
                  if (ok) onOpenChange(false);
                }}
              >
                Aggiungi
              </Button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

/** Edit the verdict of one source, or remove the source from the exploration. */
export function SourceDevActions({
  exploration,
  source,
  store,
}: {
  exploration: Exploration;
  source: BookSource;
  store: ExploreStore;
}) {
  const { busy, run } = useRun();
  const [editing, setEditing] = useState(false);
  const [fields, setFields] = useState({
    decision: source.verdict?.decision ?? ("undecided" as VerdictDecision),
    chapters: source.verdict?.decision === "parts" ? source.verdict.chapters.join(", ") : "",
    reason: source.verdict?.reason ?? "",
  });

  const save = async () => {
    const verdict = verdictFromFields(fields, source.title);
    if (typeof verdict === "string") {
      toast.error(verdict);
      return;
    }
    const ok = await run(
      () => store.setVerdict(exploration.id, source.id, verdict),
      "Verdetto salvato",
    );
    if (ok) setEditing(false);
  };

  return (
    <div className="-mt-1 -mr-2 flex shrink-0 items-center gap-1">
      <TooltipProvider delayDuration={300}>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={`Modifica verdetto di «${source.title}»`}
              disabled={busy}
              onClick={() => {
                setFields({
                  decision: source.verdict?.decision ?? "undecided",
                  chapters: source.verdict?.decision === "parts" ? source.verdict.chapters.join(", ") : "",
                  reason: source.verdict?.reason ?? "",
                });
                setEditing(true);
              }}
            >
              <PencilIcon aria-hidden />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Modifica verdetto</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={`Rimuovi la fonte «${source.title}»`}
              disabled={busy}
              onClick={() => {
                if (!window.confirm(`Rimuovere «${source.title}» dall'esplorazione?`)) return;
                void run(() => store.removeBook(exploration.id, source.id), "Fonte rimossa");
              }}
            >
              <Trash2Icon aria-hidden />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Rimuovi fonte</TooltipContent>
        </Tooltip>
      </TooltipProvider>

      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Verdetto per «{source.title}»</DialogTitle>
            <DialogDescription>Il verdetto si salva subito, con la motivazione.</DialogDescription>
          </DialogHeader>
          <VerdictFields
            label={source.title}
            decision={fields.decision}
            chapters={fields.chapters}
            reason={fields.reason}
            disabled={busy}
            onChange={setFields}
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(false)}>
              Annulla
            </Button>
            <Button disabled={busy} onClick={() => void save()}>
              Salva verdetto
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** The picker's value for a note that is not about one source (Radix has no empty value). */
const WHOLE_EXPLORATION = "all";

/** Adds a note to the exploration, optionally about one of its sources. Same editor as the book page's notes. */
export function NoteDevComposer({
  exploration,
  store,
}: {
  exploration: Exploration;
  store: ExploreStore;
}) {
  const { run } = useRun();
  const [book, setBook] = useState(WHOLE_EXPLORATION);
  const [refused, setRefused] = useState<{ body: string; at: number }>();
  // A source removed meanwhile falls back to the whole exploration.
  const about = exploration.sources.some((s) => s.id === book) ? book : WHOLE_EXPLORATION;

  return (
    <NoteEditor
      label="Nuova nota"
      placeholder="Scrivi una nota…"
      submitLabel="Aggiungi nota"
      restore={refused}
      onSubmit={(body) => {
        const note = about === WHOLE_EXPLORATION ? { body } : { body, book: about };
        void run(() => store.addNote(exploration.id, note), "Nota aggiunta").then((ok) => {
          // The editor empties itself on submit: give the text back when the save fails.
          if (!ok) setRefused({ body, at: Date.now() });
        });
      }}
      extra={
        <Select value={about} onValueChange={setBook}>
          <SelectTrigger
            size="sm"
            aria-label="Libro della nota"
            className="max-w-[14rem] sm:max-w-[20rem] [&_[data-slot=select-value]]:block! [&_[data-slot=select-value]]:truncate"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper" align="start" className="max-w-[min(24rem,90vw)]">
            <SelectItem value={WHOLE_EXPLORATION}>Su tutta l’esplorazione</SelectItem>
            {exploration.sources.map((source) => (
              <SelectItem key={source.id} value={source.id}>
                {source.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      }
    />
  );
}

export function NoteDevDelete({
  exploration,
  noteId,
  store,
}: {
  exploration: Exploration;
  noteId: string;
  store: ExploreStore;
}) {
  const { busy, run } = useRun();
  return (
    <button
      type="button"
      disabled={busy}
      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-destructive hover:bg-destructive/10 disabled:opacity-50"
      onClick={() => {
        if (!window.confirm("Eliminare questa nota?")) return;
        void run(() => store.removeNote(exploration.id, noteId), "Nota eliminata");
      }}
    >
      <Trash2Icon aria-hidden className="size-3.5" /> Elimina
    </button>
  );
}

/** Link to the new-exploration page, in the list's header. */
export function NewExplorationLink() {
  return (
    <Button asChild size="sm">
      <Link to="/explore/new">
        <PlusIcon aria-hidden /> Nuova esplorazione
      </Link>
    </Button>
  );
}

// ---------------------------------------------------------------------------------------------
// The proposal card: the verdicts, summary and journal the chat proposed. Nothing is saved until "Conferma e salva".

interface RowDraft {
  include: boolean;
  decision: VerdictDecision;
  chapters: string;
  reason: string;
}

interface TextDraft {
  include: boolean;
  text: string;
}

export function ProposalCard({
  exploration,
  part,
  store,
}: {
  exploration: Exploration;
  part: ToolPartInfo;
  store: ExploreStore;
}) {
  if (part.state === "input-streaming") {
    return <p className="text-sm text-muted-foreground">Preparo la proposta…</p>;
  }
  const parsed = readProposal(part.input, exploration.sources);
  if (!parsed.ok) {
    return (
      <ProposalNotice>
        Non riesco a mostrare la proposta: {parsed.message} Nessuna modifica è stata fatta.
      </ProposalNotice>
    );
  }
  return (
    <ProposalForm
      exploration={exploration}
      proposal={parsed.value}
      store={store}
    />
  );
}

function ProposalNotice({ children }: { children: string | string[] }) {
  return (
    <div role="status" className="rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
      {children}
    </div>
  );
}

function ProposalForm({
  exploration,
  proposal,
  store,
}: {
  exploration: Exploration;
  proposal: ProposeVerdictsInput;
  store: ExploreStore;
}) {
  const { verdicts, summary, journal } = proposal;
  const [rows, setRows] = useState<RowDraft[]>(() =>
    verdicts.map((v) => ({
      include: true,
      decision: v.decision,
      chapters: v.chapters?.join(", ") ?? "",
      reason: v.reason,
    })),
  );
  const [summaryDraft, setSummaryDraft] = useState<TextDraft>({ include: true, text: summary ?? "" });
  const [journalDraft, setJournalDraft] = useState<TextDraft>({ include: true, text: journal ?? "" });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const titleOf = (book: string) => exploration.sources.find((s) => s.id === book)?.title ?? book;

  const updateRow = (index: number, patch: Partial<RowDraft>) =>
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  const save = async () => {
    const writes: (() => Promise<unknown>)[] = [];
    for (let i = 0; i < verdicts.length; i += 1) {
      const row = rows[i];
      if (!row?.include) continue;
      const label = titleOf(verdicts[i].book);
      const verdict = verdictFromFields(row, label);
      if (typeof verdict === "string") {
        toast.error(verdict);
        return;
      }
      writes.push(() => store.setVerdict(exploration.id, verdicts[i].book, verdict));
    }
    if (summaryDraft.include && summaryDraft.text.trim() !== "") {
      const text = summaryDraft.text.trim();
      writes.push(() => store.update(exploration.id, { summary: text }));
    }
    if (journalDraft.include && journalDraft.text.trim() !== "") {
      const text = journalDraft.text.trim();
      writes.push(() => store.addJournal(exploration.id, text));
    }
    if (writes.length === 0) {
      toast.error("Seleziona almeno una voce da salvare.");
      return;
    }
    setSaving(true);
    try {
      for (const write of writes) await write();
      setSaved(true);
      toast.success("Salvato");
    } catch (error) {
      toast.error(`Salvataggio interrotto: ${(error as Error).message}`);
    } finally {
      // Whatever was written, show the server's copy.
      try {
        await store.fetchOne(exploration.id);
      } catch {
        // The list still shows the last good copy.
      }
      setSaving(false);
    }
  };

  const anyChecked = rows.some((r) => r.include) || summaryDraft.include || journalDraft.include;

  return (
    <section aria-label="Proposta di verdetti" className="rounded-xl border border-brand/30 bg-card p-4 text-sm">
      <p className="flex items-center gap-2 font-medium">
        <CompassIcon aria-hidden className="size-4 text-brand" /> Proposta di verdetti
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        Niente è salvato finché non confermi. Puoi cambiare o deselezionare ogni voce.
      </p>

      <ul className="mt-4 flex flex-col gap-3">
        {verdicts.map((verdict, index) => {
          const row = rows[index];
          const source = exploration.sources.find((s) => s.id === verdict.book);
          const title = titleOf(verdict.book);
          return (
            <li key={`${verdict.book}-${index}`} className="rounded-lg border border-border p-3">
              <label className="flex items-start gap-2.5">
                <Checkbox
                  aria-label={`Includi ${title}`}
                  checked={row.include}
                  disabled={saving || saved}
                  onCheckedChange={(checked) => updateRow(index, { include: checked === true })}
                  className="mt-0.5"
                />
                <span className="min-w-0">
                  <span className="block font-medium break-words">{title}</span>
                  <span className="block text-xs text-muted-foreground">
                    Attuale: {formatVerdict(source?.verdict)}
                  </span>
                </span>
              </label>
              <div className="mt-3">
                <VerdictFields
                  label={title}
                  decision={row.decision}
                  chapters={row.chapters}
                  reason={row.reason}
                  disabled={!row.include || saving || saved}
                  onChange={(next) => updateRow(index, next)}
                />
              </div>
            </li>
          );
        })}
      </ul>

      {summary !== undefined ? (
        <TextProposal
          label="Sintesi"
          draft={summaryDraft}
          disabled={saving || saved}
          onChange={setSummaryDraft}
        />
      ) : null}
      {journal !== undefined ? (
        <TextProposal
          label="Diario"
          draft={journalDraft}
          disabled={saving || saved}
          onChange={setJournalDraft}
        />
      ) : null}

      <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
        {saved ? (
          <span role="status" className="inline-flex items-center gap-1.5 text-sm font-medium text-brand">
            <CheckIcon aria-hidden className="size-4" /> Salvato
          </span>
        ) : (
          <Button onClick={() => void save()} disabled={saving || !anyChecked}>
            Conferma e salva
          </Button>
        )}
      </div>
    </section>
  );
}

function TextProposal({
  label,
  draft,
  disabled,
  onChange,
}: {
  label: string;
  draft: TextDraft;
  disabled: boolean;
  onChange: (next: TextDraft) => void;
}) {
  const id = useId();
  return (
    <div className="mt-4 grid gap-2 rounded-lg border border-border p-3">
      <label htmlFor={id} className="flex items-center gap-2.5 font-medium">
        <Checkbox
          aria-label={`Includi ${label.toLowerCase()}`}
          checked={draft.include}
          disabled={disabled}
          onCheckedChange={(checked) => onChange({ ...draft, include: checked === true })}
        />
        {label} proposta
      </label>
      <Textarea
        id={id}
        aria-label={`${label} proposta`}
        rows={4}
        value={draft.text}
        disabled={disabled || !draft.include}
        onChange={(event) => onChange({ ...draft, text: event.target.value })}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// The "new exploration" page (dev only): title, question, library books and EPUBs to explore.

export function NewExplorationPage({
  store,
  zlibrary: Zlibrary,
}: {
  store: ExploreStore;
  zlibrary?: ZlibraryPicker;
}) {
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [question, setQuestion] = useState("");
  const [books, setBooks] = useState<LibraryBookRef[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const [filter, setFilter] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [searchingZlibrary, setSearchingZlibrary] = useState(false);
  const [selectedZlibrary, setSelectedZlibrary] = useState<ZlibrarySelection[]>([]);
  const [created, setCreated] = useState<Exploration | null>(null);
  const [pendingUploads, setPendingUploads] = useState<File[]>([]);
  const downloads = useRef(new Map<string, File>());
  const { busy, run } = useRun();
  const id = useId();

  useEffect(() => {
    document.title = "Nuova esplorazione · e-hub";
    let current = true;
    store.libraryBooks().then(
      (list) => {
        if (current) setBooks(list);
      },
      (error: unknown) => {
        toast.error((error as Error).message);
        if (current) setBooks([]);
      },
    );
    return () => {
      current = false;
    };
  }, [store]);

  const shown = (books ?? []).filter((b) =>
    `${b.title} ${b.authors.join(" ")}`.toLowerCase().includes(filter.trim().toLowerCase()),
  );

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (title.trim() === "" || question.trim() === "") {
      toast.error("Scrivi un titolo e una domanda.");
      return;
    }
    await run(async () => {
      let exploration = created;
      let pending = pendingUploads;
      if (!exploration) {
        const externalFiles: File[] = [];
        for (const book of selectedZlibrary) {
          const file = downloads.current.get(book.key) ?? await book.download();
          downloads.current.set(book.key, file);
          externalFiles.push(file);
        }
        pending = [...files, ...externalFiles];
        exploration = await store.create({
          title: title.trim(),
          question: question.trim(),
          books: [...picked],
        });
        setCreated(exploration);
        setPendingUploads(pending);
      }
      for (const [index, file] of pending.entries()) {
        try {
          await store.uploadEpub(exploration.id, file);
        } catch (error) {
          if (!(error instanceof ExploreApiError) || error.code !== "already-exists") throw error;
        }
        setPendingUploads(pending.slice(index + 1));
      }
      navigate(explorationHref(exploration.id));
    }, created ? "Fonti aggiunte" : "Esplorazione creata");
  };

  return (
    <Container className="pt-6 pb-16 sm:pt-8">
      <Toaster position="bottom-right" closeButton />
      <PageHeader title="Nuova esplorazione" description="Una domanda e i libri su cui cercarla." />
      <form onSubmit={(event) => void submit(event)} className="mt-8 max-w-[44rem]">
        <fieldset disabled={busy || created !== null} className="grid gap-6">
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-title`}>Titolo</Label>
            <Input id={`${id}-title`} value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-question`}>Domanda</Label>
            <Textarea
              id={`${id}-question`}
              rows={3}
              maxLength={2000}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
            />
          </div>

          <fieldset className="grid gap-2">
            <legend className="text-sm font-medium">Libri della libreria</legend>
            <Input
              aria-label="Cerca tra i libri"
              placeholder="Cerca per titolo o autore"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            {books === null ? <p className="text-sm text-muted-foreground">Caricamento…</p> : null}
            <ul className="max-h-72 divide-y divide-border overflow-y-auto rounded-lg border border-border">
              {shown.map((book) => (
                <li key={book.id} className="flex items-center gap-3 px-3 py-2">
                  <Checkbox
                    aria-label={`Includi ${book.title}`}
                    checked={picked.has(book.id)}
                    onCheckedChange={(checked) =>
                      setPicked((current) => {
                        const next = new Set(current);
                        if (checked === true) next.add(book.id);
                        else next.delete(book.id);
                        return next;
                      })
                    }
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{book.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">{book.authors.join(", ")}</span>
                  </span>
                </li>
              ))}
            </ul>
          </fieldset>

          <div className="grid gap-2">
            <span className="text-sm font-medium">EPUB solo da esplorare</span>
            <p className="text-xs text-muted-foreground">Non entrano in libreria: restano nella cache dell’esplorazione.</p>
            {/* Styled label instead of the browser's own file button (its text follows the browser language). */}
            <Label className="inline-flex w-fit cursor-pointer items-center gap-2 rounded-md border border-border bg-background px-3 py-1.5 text-sm font-medium shadow-xs hover:bg-muted">
              <UploadIcon aria-hidden className="size-4" /> Scegli EPUB
              <input
                id={`${id}-epub`}
                type="file"
                accept=".epub,application/epub+zip"
                multiple
                className="sr-only"
                onChange={(event) => setFiles(Array.from(event.target.files ?? []))}
              />
            </Label>
            {files.length > 0 ? (
              <ul className="text-sm text-muted-foreground">
                {files.map((file) => (
                  <li key={file.name}>{file.name}</li>
                ))}
              </ul>
            ) : null}
          </div>

          {Zlibrary ? (
            <fieldset className="grid gap-2">
              <legend className="text-sm font-medium">Libri da Z-Library</legend>
              <Button type="button" variant="outline" className="w-fit" onClick={() => setSearchingZlibrary(true)}>
                <SearchIcon aria-hidden /> Cerca su Z-Library
              </Button>
              {selectedZlibrary.length > 0 ? (
                <ul className="divide-y divide-border rounded-lg border border-border">
                  {selectedZlibrary.map((book) => (
                    <li key={book.key} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                      <span>{book.title} {book.author ? <span className="text-muted-foreground">· {book.author}</span> : null}</span>
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Rimuovi «${book.title}»`}
                        onClick={() => setSelectedZlibrary((current) => current.filter(({ key }) => key !== book.key))}
                      >
                        <XIcon aria-hidden />
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </fieldset>
          ) : null}
        </fieldset>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          {created ? (
            <Button variant="outline" asChild>
              <Link to={explorationHref(created.id)}>Apri esplorazione</Link>
            </Button>
          ) : null}
          <Button type="submit" disabled={busy}>
            {busy ? "Salvataggio…" : created ? "Riprova ad aggiungere le fonti" : "Crea esplorazione"}
          </Button>
        </div>
      </form>
      {Zlibrary ? (
        <Zlibrary
          open={searchingZlibrary}
          onOpenChange={setSearchingZlibrary}
          selection={{
            label: "Seleziona",
            selectedKeys: new Set(selectedZlibrary.map(({ key }) => key)),
            pick: (book) => setSelectedZlibrary((current) =>
              current.some(({ key }) => key === book.key) ? current : [...current, book],
            ),
          }}
        />
      ) : null}
    </Container>
  );
}


// ---------------------------------------------------------------------------------------------
// Tags and Kobo.

/** The tags of an exploration as removable chips, plus a field to add one (Enter). */
export function TagsDevEditor({
  exploration,
  store,
}: {
  exploration: Exploration;
  store: ExploreStore;
}) {
  const { busy, run } = useRun();
  const [draft, setDraft] = useState("");
  const tags = exploration.tags ?? [];
  const save = (next: string[], success?: string) =>
    run(() => store.update(exploration.id, { tags: next }), success);

  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Tag">
      {tags.map((tag) => (
        <span
          key={tag}
          className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2.5 py-1 text-sm"
        >
          {tag}
          <button
            type="button"
            aria-label={`Togli il tag ${tag}`}
            disabled={busy}
            className="rounded-full p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-50"
            onClick={() =>
              void save(tags.filter((t) => t !== tag))
            }
          >
            <XIcon aria-hidden className="size-3" />
          </button>
        </span>
      ))}
      <form
        className="flex items-center gap-1"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          const tag = draft.trim().toLowerCase();
          if (tag === "" || tags.includes(tag)) {
            setDraft("");
            return;
          }
          void save([...tags, tag]).then((ok) => {
            if (ok) setDraft("");
          });
        }}
      >
        <Input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Aggiungi un tag"
          aria-label="Nuovo tag"
          maxLength={40}
          disabled={busy}
          className="h-8 w-40"
        />
      </form>
    </div>
  );
}

/** Checkbox on an exploration card in the list's selection mode (it sits beside the card, not inside it). */
export function KoboSelectBox({
  checked,
  onChange,
  title,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  title: string;
}) {
  return (
    <Checkbox
      checked={checked}
      onCheckedChange={(value) => onChange(value === true)}
      aria-label={`Seleziona «${title}»`}
      className="bg-background"
    />
  );
}

const KOBO_ERROR_HINTS: Record<string, string> = {
  "listing-failed":
    "Il Kobo non è raggiungibile (spento, fuori dal Wi-Fi o IP cambiato): i libri sono in libreria, lancia «elib sync» quando è acceso.",
  "missing-in-cache": "L'EPUB non è più nella cache locale: ricaricalo nell'esplorazione.",
};

/**
 * "Aggiungi alla libreria e al Kobo": the books imported only for the explorations become library books (same ID,
 * under the chosen topic, which is their series on the Kobo) and the library uploads them. The dialog first shows
 * the plan (nothing is written), then does it.
 */
export function KoboDevButton({
  ids,
  store,
  label = "Aggiungi alla libreria",
  variant = "ghost",
  size = "sm",
}: {
  ids: string[];
  store: ExploreStore;
  label?: string;
  variant?: "default" | "ghost" | "outline";
  size?: "sm" | "default";
}) {
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<KoboResult | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [result, setResult] = useState<KoboResult | null>(null);
  const [skipRejected, setSkipRejected] = useState(true);
  const [topic, setTopic] = useState("");
  const [topics, setTopics] = useState<LibraryTopic[]>([]);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const key = ids.join(",");

  const request = (dryRun: boolean) => ({
    ids,
    dryRun,
    ...(skipRejected ? {} : { decisions: ["all", "parts", "undecided", "skip"] as VerdictDecision[] }),
    ...(topic ? { topic } : {}),
  });

  useEffect(() => {
    if (!open) return;
    let current = true;
    store.topics().then(
      (list) => {
        if (current) setTopics(list);
      },
      (error: unknown) => {
        if (current) setFailure((error as Error).message);
      },
    );
    return () => {
      current = false;
    };
  }, [open, store]);

  useEffect(() => {
    if (!open) return;
    let current = true;
    setPreview(null);
    setFailure(null);
    setResult(null);
    setSendError(null);
    store.kobo({ ...request(true), topic: undefined }).then(
      (value) => {
        if (current) setPreview(value);
      },
      (error: unknown) => {
        if (current) setFailure((error as Error).message);
      },
    );
    return () => {
      current = false;
    };
    // `request` reads the current options, which are part of the dependencies below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, key, skipRejected, store]);

  const send = async () => {
    setSending(true);
    setSendError(null);
    try {
      setResult(await store.kobo(request(false)));
    } catch (error) {
      // Shown in the dialog: the list page has no toast area.
      setSendError((error as Error).message || "Operazione non riuscita.");
    } finally {
      setSending(false);
    }
  };

  const books = (result ?? preview)?.plan.books ?? [];
  const messages = result?.reports.flatMap((r) => [...r.errors, ...r.warnings]) ?? [];
  const failed = result?.failures ?? [];
  const added = result !== null ? books.length - failed.length : 0;
  const finished = result !== null && failed.length === 0;
  const kobo = result?.reports.some((r) => r.errors.length === 0 && r.actions.some((a) => a.type === "upload")) ?? false;

  return (
    <>
      <Button
        variant={variant}
        size={size}
        disabled={ids.length === 0}
        onClick={() => setOpen(true)}
      >
        <BookPlusIcon aria-hidden /> {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Aggiungi alla libreria</DialogTitle>
            <DialogDescription>
              I libri esplorati di {ids.length === 1 ? "questa esplorazione" : `${ids.length} esplorazioni`} entrano in
              libreria con l'argomento che scegli e vanno sul Kobo, dove l'argomento è la serie. I libri già in
              libreria non cambiano.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-3 text-sm">
            <Label className="flex items-center gap-2">
              <Checkbox checked={skipRejected} onCheckedChange={(v) => setSkipRejected(v === true)} />
              Escludi i libri con verdetto «Non leggere»
            </Label>
            <div className="flex flex-col gap-1">
              <Label htmlFor="kobo-topic">Argomento</Label>
              <select
                id="kobo-topic"
                value={topic}
                onChange={(event) => setTopic(event.target.value)}
                className={FIELD}
                disabled={sending || finished}
              >
                <option value="">Scegli un argomento…</option>
                {topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
              <p className="text-xs text-muted-foreground">
                Un argomento nuovo si crea in Libreria → Argomenti.
              </p>
            </div>

            {failure ? (
              <p role="alert" className="text-destructive">
                {failure}
              </p>
            ) : preview === null ? (
              <p className="text-muted-foreground" aria-busy>
                Controllo cosa c'è da aggiungere…
              </p>
            ) : books.length === 0 ? (
              <p className="text-muted-foreground">
                Nessun libro da aggiungere
                {preview.plan.skippedLibrary > 0
                  ? ` (${preview.plan.skippedLibrary} sono già in libreria)`
                  : ""}
                .
              </p>
            ) : (
              <ul className="flex max-h-56 flex-col gap-1.5 overflow-y-auto">
                {books.map((book) => {
                  const bad = failed.find((f) => f.id === book.id);
                  return (
                    <li key={book.id} className="flex flex-wrap justify-between gap-x-3">
                      <span className="min-w-0 font-medium break-words">{book.title}</span>
                      <span className={bad ? "text-destructive" : "text-muted-foreground"}>
                        {bad ? bad.message : result ? "aggiunto" : "da aggiungere"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}

            {sending ? (
              <p className="text-muted-foreground" aria-busy role="status">
                Aggiungo alla libreria e carico sul Kobo: la conversione e l'invio possono richiedere qualche decina
                di secondi…
              </p>
            ) : null}
            {sendError ? (
              <p role="alert" className="text-destructive">
                {sendError}
              </p>
            ) : null}
            {finished ? (
              <p role="status" className="font-medium text-foreground">
                Fatto: {added === 1 ? "1 libro" : `${added} libri`} in libreria
                {kobo ? " e sul Kobo" : ""}.
              </p>
            ) : null}
            {messages.map((message, index) => (
              <p key={`${message.code}-${index}`} className="text-destructive" role="alert">
                {KOBO_ERROR_HINTS[message.code] ?? message.message}
              </p>
            ))}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {result ? "Chiudi" : "Annulla"}
            </Button>
            <Button
              disabled={sending || finished || books.length === 0 || failure !== null || topic === ""}
              onClick={() => void send()}
            >
              {sending ? "Aggiungo…" : failed.length > 0 ? "Riprova" : "Aggiungi e manda al Kobo"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
