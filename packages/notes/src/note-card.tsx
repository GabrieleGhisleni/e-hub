import {
  ArrowRightIcon,
  BookOpenIcon,
  ChevronDownIcon,
  HeadphonesIcon,
  PencilIcon,
  PinIcon,
  PinOffIcon,
  Trash2Icon,
} from "lucide-react";
import { type ReactNode, type Ref, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { cn } from "@ehub/ui";
import { Button } from "@ehub/ui/components/button";
import { type NotesStore, notesStore } from "./store";
import { NOTE_READING_PROSE, NoteMarkdown } from "./markdown";
import { formatNoteDate } from "./text";
import { type Note, type NoteModule, MODULE_LABELS } from "./types";

export const MODULE_ICONS: Readonly<Record<NoteModule, typeof BookOpenIcon>> = {
  library: BookOpenIcon,
  podcasts: HeadphonesIcon,
};

/** DOM id of a note, so links (`#nota-<id>`) and the pinned strip can jump to it. */
export const noteAnchor = (id: string) => `nota-${id}`;

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
export const SUBMIT_HINT = isMac ? "⌘ Invio" : "Ctrl+Invio";

/** Notes longer than this (characters) start folded, with "Mostra tutta la nota". */
export const LONG_NOTE_CHARS = 900;

/**
 * Multiline note input: grows with its content, Ctrl/⌘+Enter submits, Escape cancels (when `onCancel` is given).
 */
export function NoteEditor({
  initial = "",
  submitLabel,
  placeholder,
  onSubmit,
  onCancel,
  autoFocus,
  extra,
  label,
  restore,
}: {
  /** Puts this text back in the (empty) field, e.g. a note the server refused. Keyed by `at`. */
  restore?: { body: string; at: number };
  initial?: string;
  submitLabel: string;
  placeholder: string;
  onSubmit: (body: string) => void;
  onCancel?: () => void;
  autoFocus?: boolean;
  /** Controls left of the buttons (e.g. "Fissa"). */
  extra?: ReactNode;
  label: string;
}) {
  const [text, setText] = useState(initial);
  const ref = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const empty = text.trim() === "";

  useEffect(() => {
    if (!restore) return;
    setText((current) => (current.trim() === "" ? restore.body : current));
    ref.current?.focus();
    // `restore` is a stable object from the store snapshot: this runs once per refused note.
  }, [restore]);

  useEffect(() => {
    if (!autoFocus) return;
    const el = ref.current;
    el?.focus();
    el?.setSelectionRange(el.value.length, el.value.length);
  }, [autoFocus]);

  const submit = () => {
    if (empty) return;
    onSubmit(text);
    setText("");
  };

  return (
    <form
      className="rounded-xl border border-input bg-card shadow-xs transition-[border-color,box-shadow] focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/20"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <textarea
        ref={ref}
        id={id}
        value={text}
        rows={2}
        placeholder={placeholder}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            submit();
          } else if (event.key === "Escape" && onCancel) {
            event.preventDefault();
            onCancel();
          }
        }}
        className="block max-h-[50vh] min-h-[4.5rem] w-full max-w-[44rem] resize-none bg-transparent px-4 pt-3 pb-1 font-serif text-[1.125rem] leading-relaxed outline-none [field-sizing:content] placeholder:font-sans placeholder:text-[0.9375rem] placeholder:text-muted-foreground"
      />
      <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 pb-2.5">
        <div className="flex items-center gap-1">{extra}</div>
        <div className="flex items-center gap-2">
          <span className="hidden text-xs text-muted-foreground sm:inline">{SUBMIT_HINT}</span>
          {onCancel ? (
            <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
              Annulla
            </Button>
          ) : null}
          <Button type="submit" size="sm" disabled={empty}>
            {submitLabel}
          </Button>
        </div>
      </div>
    </form>
  );
}

/** The rendered note; long notes start folded (unfolded while searching or after a jump to them). */
function NoteBody({
  body,
  tokens = [],
  forceOpen = false,
}: {
  body: string;
  tokens?: readonly string[];
  forceOpen?: boolean;
}) {
  const long = body.length > LONG_NOTE_CHARS;
  const [open, setOpen] = useState(false);
  const folded = long && !open && tokens.length === 0;
  const id = useId();
  useEffect(() => {
    if (forceOpen) setOpen(true);
  }, [forceOpen]);

  return (
    <div>
      <div
        id={id}
        className={cn(
          "relative",
          folded &&
            "max-h-[16rem] overflow-hidden [mask-image:linear-gradient(to_bottom,black_65%,transparent)]",
        )}
      >
        <NoteMarkdown text={body} tokens={tokens} className={NOTE_READING_PROSE} />
      </div>
      {long && tokens.length === 0 ? (
        <button
          type="button"
          aria-expanded={!folded}
          aria-controls={id}
          onClick={() => setOpen((value) => !value)}
          className="mt-1 inline-flex items-center gap-1 rounded-sm text-sm font-medium text-brand underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/40"
        >
          {folded ? "Mostra tutta la nota" : "Riduci"}
          <ChevronDownIcon aria-hidden className={cn("size-4 transition-transform", !folded && "rotate-180")} />
        </button>
      ) : null}
    </div>
  );
}

function IconAction({
  label,
  onClick,
  children,
  pressed,
  className,
  ref,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  pressed?: boolean;
  className?: string;
  ref?: Ref<HTMLButtonElement>;
}) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      className={cn(
        "flex size-11 items-center justify-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 sm:size-9 [@media(pointer:coarse)]:size-11 [&_svg]:size-4",
        className,
      )}
    >
      {children}
    </button>
  );
}

/**
 * One note: body, date, and actions (pin, edit, delete with confirmation). With `showItem` it also names the book
 * or episode it belongs to (notes page).
 */
export function NoteCard({
  note,
  tokens,
  showItem = false,
  flash = false,
  readOnly = false,
  store = notesStore,
}: {
  note: Note;
  tokens?: readonly string[];
  showItem?: boolean;
  /** Briefly highlight (after a jump from the pinned strip or a link). */
  flash?: boolean;
  /** Hide editing controls when showing the demo. */
  readOnly?: boolean;
  store?: NotesStore;
}) {
  const [mode, setMode] = useState<"view" | "edit" | "confirm-delete">("view");
  const editAction = useRef<HTMLButtonElement>(null);
  const deleteAction = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<"edit" | "confirm-delete" | null>(null);
  const Icon = MODULE_ICONS[note.item.module];
  const edited = note.updatedAt !== note.createdAt;

  const openAction = (action: "edit" | "confirm-delete") => {
    returnFocus.current = action;
    setMode(action);
  };
  const closeAction = () => setMode("view");

  useLayoutEffect(() => {
    if (mode !== "view" || !returnFocus.current) return;
    const action = returnFocus.current === "edit" ? editAction : deleteAction;
    action.current?.focus({ preventScroll: true });
    returnFocus.current = null;
  }, [mode]);

  return (
    <article
      id={noteAnchor(note.id)}
      tabIndex={-1}
      aria-label={`Nota del ${formatNoteDate(note.createdAt)}`}
      className={cn(
        "relative scroll-mt-28 rounded-xl border bg-card px-4 pt-3 pb-2 outline-none transition-[border-color,box-shadow,background-color] duration-500 focus-visible:ring-2 focus-visible:ring-ring/40 sm:px-5",
        note.pinned ? "border-brand/35" : "border-border",
        flash && "bg-brand-soft/60 ring-3 ring-brand/30",
      )}
    >
      {showItem ? (
        <Link
          to={`${note.item.href}#${noteAnchor(note.id)}`}
          className="group/source -mt-2 mb-1 flex min-h-11 min-w-0 items-center gap-2 rounded-md text-sm outline-none hover:text-brand focus-visible:ring-3 focus-visible:ring-ring/40"
        >
          <span
            data-module={note.item.module}
            className="flex size-6 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand"
            title={MODULE_LABELS[note.item.module]}
          >
            <Icon aria-hidden className="size-3.5" />
          </span>
          <span className="min-w-0 truncate font-medium underline-offset-4 group-hover/source:underline">
            {note.item.title}
          </span>
          {note.item.subtitle ? (
            <span className="hidden min-w-0 shrink truncate text-muted-foreground sm:inline">
              · {note.item.subtitle}
            </span>
          ) : null}
          <ArrowRightIcon aria-hidden className="ml-auto size-4 shrink-0 text-brand" />
        </Link>
      ) : null}

      {mode === "edit" ? (
        <div className="pb-1.5">
          <NoteEditor
            initial={note.body}
            autoFocus
            label="Modifica la nota"
            placeholder="Testo della nota"
            submitLabel="Salva"
            onSubmit={(body) => {
              store.update(note.id, { body });
              closeAction();
            }}
            onCancel={closeAction}
          />
        </div>
      ) : (
        <NoteBody body={note.body} tokens={tokens} forceOpen={flash} />
      )}

      <footer className="mt-1.5 flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          {note.pinned ? (
            <span className="inline-flex items-center gap-1 font-medium text-brand">
              <PinIcon aria-hidden className="size-3 fill-current" />
              Fissata
            </span>
          ) : null}
          <time dateTime={note.createdAt}>{formatNoteDate(note.createdAt)}</time>
          {edited ? <span title={formatNoteDate(note.updatedAt)}>· modificata</span> : null}
        </p>

        {mode === "confirm-delete" ? (
          <div
            className="flex flex-wrap items-center gap-2 text-sm"
            role="group"
            aria-label="Conferma eliminazione"
            onKeyDown={(event) => {
              if (event.key === "Escape") closeAction();
            }}
          >
            <span className="text-muted-foreground">Eliminare la nota?</span>
            <Button size="sm" variant="ghost" onClick={closeAction} autoFocus>
              Annulla
            </Button>
            <Button size="sm" variant="destructive" onClick={() => store.remove(note.id)}>
              Elimina
            </Button>
          </div>
        ) : mode === "view" && !readOnly ? (
          <div className="-mr-2 ml-auto flex items-center gap-0.5">
            <IconAction
              label={note.pinned ? "Togli dalle fissate" : "Fissa la nota"}
              pressed={note.pinned}
              onClick={() => store.update(note.id, { pinned: !note.pinned })}
              className={note.pinned ? "text-brand" : undefined}
            >
              {note.pinned ? <PinOffIcon /> : <PinIcon />}
            </IconAction>
            <IconAction ref={editAction} label="Modifica nota" onClick={() => openAction("edit")}>
              <PencilIcon />
            </IconAction>
            <IconAction
              ref={deleteAction}
              label="Elimina nota"
              onClick={() => openAction("confirm-delete")}
              className="hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2Icon />
            </IconAction>
          </div>
        ) : null}
      </footer>
    </article>
  );
}
