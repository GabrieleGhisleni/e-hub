import { BookOpen, Headphones } from "lucide-react";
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
import { cn } from "@ehub/ui";
import { Skeleton } from "@ehub/ui/components/skeleton";
import { CARD, HomeSection, SectionEmpty, SectionError } from "./home-section";
import { recentNotes } from "./select";

const SOURCES = {
  library: { icon: BookOpen, label: "Libro" },
  podcasts: { icon: Headphones, label: "Episodio" },
} as const;

export function NotesSection() {
  const notes = useNotes();
  const { status } = useNotesMeta();
  const recent = recentNotes(notes);
  const loading = status === "loading" && notes.length === 0;

  return (
    <HomeSection title="Note recenti" allHref={NOTES_PATH} module="notes" busy={loading}>
      {loading ? (
        <div className="space-y-3" aria-hidden>
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="space-y-2.5 rounded-xl border bg-card p-4">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-3/4" />
            </div>
          ))}
        </div>
      ) : status === "error" && notes.length === 0 ? (
        <SectionError onRetry={() => notesStore.reload()}>Non riesco a caricare le note.</SectionError>
      ) : recent.length === 0 ? (
        <SectionEmpty>Ancora nessuna nota: quelle scritte su libri ed episodi compariranno qui.</SectionEmpty>
      ) : (
        <ul className="space-y-3">
          {recent.map((note) => {
            const { icon: Icon, label } = SOURCES[note.item.module];
            return (
              <li key={note.id}>
                <Link to={`${note.item.href}#${noteAnchor(note.id)}`} className={cn(CARD, "block p-4")}>
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      data-module={note.item.module}
                      className="flex size-6 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand"
                      title={label}
                    >
                      <Icon aria-hidden className="size-3.5" />
                    </span>
                    <h3 className="line-clamp-2 min-w-0 font-sans text-sm leading-snug font-medium sm:line-clamp-1">
                      <span className="sr-only">{label}: </span>
                      {note.item.title}
                    </h3>
                    <time dateTime={note.createdAt} className="ml-auto shrink-0 pl-2 text-xs text-muted-foreground">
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
