import { BookOpen, Headphones, StickyNote } from "lucide-react";
import { Link } from "react-router";
import {
  NOTES_PATH,
  formatNoteDate,
  markdownPreview,
  noteAnchor,
  notesStore,
  useNotes,
  useNotesMeta,
} from "@ehub/notes";
import { Skeleton } from "@ehub/ui/components/skeleton";
import { HomeSection, ROW_GROUP, ROW_LINK, SectionEmpty, SectionError } from "./home-section";
import { recentNotes } from "./select";

const SOURCES = {
  library: { icon: BookOpen, label: "Libro" },
  podcasts: { icon: Headphones, label: "Episodio" },
} as const;

export function NotesSection({ canEdit }: { canEdit: boolean }) {
  const notes = useNotes();
  const { status } = useNotesMeta();
  const recent = recentNotes(notes);
  const loading = status === "loading" && notes.length === 0;

  return (
    <HomeSection
      title="Note recenti"
      icon={StickyNote}
      action={recent.length > 0 ? { href: NOTES_PATH, label: "Tutte le note" } : undefined}
      module="notes"
      busy={loading}
    >
      {loading ? (
        <div className={ROW_GROUP} aria-hidden>
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="space-y-2.5 px-4 py-3">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-3/4" />
            </div>
          ))}
        </div>
      ) : status === "error" && notes.length === 0 ? (
        <SectionError onRetry={() => notesStore.reload()}>Non riesco a caricare le note.</SectionError>
      ) : recent.length === 0 ? (
        <SectionEmpty action={canEdit ? { href: "/library", label: "Scegli un libro" } : { href: NOTES_PATH, label: "Apri Note" }}>
          {canEdit ? "Scrivi la prima nota dalla pagina di un libro o di un episodio." : "Ancora nessuna nota in questa raccolta."}
        </SectionEmpty>
      ) : (
        <ul className={ROW_GROUP}>
          {recent.map((note) => {
            const { icon: Icon, label } = SOURCES[note.item.module];
            return (
              <li key={note.id}>
                <Link to={`${note.item.href}#${noteAnchor(note.id)}`} className={ROW_LINK}>
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <span
                      data-module={note.item.module}
                      className="flex size-6 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand"
                      title={label}
                    >
                      <Icon aria-hidden className="size-3.5" />
                    </span>
                    <h3 className="line-clamp-2 min-w-0 flex-1 text-left font-sans text-sm leading-snug font-medium wrap-anywhere group-hover:text-brand">
                      <span className="sr-only">{label}: </span>
                      {note.item.title}
                    </h3>
                    <time dateTime={note.createdAt} className="ml-auto shrink-0 text-xs text-muted-foreground">
                      {formatNoteDate(note.createdAt)}
                    </time>
                  </div>
                  <p className="mt-2 line-clamp-2 text-sm leading-relaxed break-words text-foreground/80">
                    {markdownPreview(note.body)}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </HomeSection>
  );
}
