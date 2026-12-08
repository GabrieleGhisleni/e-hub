import { ArrowLeftIcon, ArrowRightIcon, SparklesIcon } from "lucide-react";
import { type MouseEvent, Suspense, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { NoteMarkdown } from "@ehub/notes";
import { Container, PageHeader } from "@ehub/ui";
import { Button } from "@ehub/ui/components/button";
import { Badge } from "@ehub/ui/components/badge";
import { formatVerdict } from "../labels.ts";
import type { BookSource, Exploration, Note } from "../schema.ts";
import {
  DevExplorationToolbar,
  DevNoteComposer,
  DevNoteDelete,
  DevNotebookEditor,
  DevSourceActions,
  DevTagsEditor,
} from "./dev-slots.tsx";
import {
  ORIGIN_LABELS,
  STATUS_LABELS,
  VIA_LABELS,
  formatDay,
  libraryBookHref,
} from "./format.ts";
import type { ZlibraryPicker } from "./integrations.ts";
import { NotebookView } from "./notebook-view.tsx";
import { SummaryLine, useSummaryStatus } from "./summary-status.tsx";
import { ExploreErrorBanner, MessageState } from "./status.tsx";
import {
  type BookSummaryStatus,
  ExploreApiError,
  type ExploreStore,
  exploreStore,
  useExploration,
} from "./store.ts";

type LoadState =
  | { status: "loading" }
  | { status: "ready" }
  | { status: "missing" }
  | { status: "error"; message: string };

function SectionTitle({ id, children, count }: { id: string; children: string; count?: number }) {
  return (
    <h2
      id={id}
      tabIndex={-1}
      className="flex scroll-mt-20 items-center gap-4 font-serif text-2xl font-medium tracking-tight outline-none sm:scroll-mt-24 sm:text-[1.75rem]"
    >
      {children}
      {count !== undefined ? (
        <span className="font-sans text-base font-normal text-muted-foreground">{count}</span>
      ) : null}
      <span aria-hidden className="h-px flex-1 bg-border" />
    </h2>
  );
}

/** Links to the page's sections: a column beside the text on wide screens, a row of chips on phones. */
function SectionIndex({
  sections,
}: {
  sections: readonly { id: string; label: string; count?: number }[];
}) {
  // Scrolls by hand: a plain hash change would go through the router's scroll restoration.
  const jump = (event: MouseEvent, id: string) => {
    const target = document.getElementById(id);
    if (!target || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    target.scrollIntoView?.({ block: "start" });
    target.focus({ preventScroll: true });
  };
  return (
    <nav aria-label="Sezioni">
      <ul className="flex flex-wrap gap-1.5 lg:flex-col lg:gap-0 lg:border-t lg:border-border lg:pt-3">
        {sections.map(({ id, label, count }) => (
          <li key={id}>
            <a
              href={`#${id}`}
              onClick={(event) => jump(event, id)}
              className="flex items-center justify-between gap-2 rounded-full border border-border px-3 py-1 text-sm text-muted-foreground transition-colors outline-none hover:text-brand focus-visible:ring-2 focus-visible:ring-ring/40 lg:rounded-md lg:border-0 lg:px-2 lg:py-1.5 lg:hover:bg-muted"
            >
              {label}
              {count !== undefined ? <span className="text-xs tabular-nums">{count}</span> : null}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function SourceRow({
  exploration,
  source,
  store,
  devTools,
  summary,
  onRetrySummary,
}: {
  exploration: Exploration;
  source: BookSource;
  store: ExploreStore;
  devTools: boolean;
  /** Chapter-summary status (local dev only; undefined elsewhere). */
  summary?: BookSummaryStatus;
  onRetrySummary?: (bookId: string) => Promise<void>;
}) {
  return (
    <li className="border-t border-border/80 py-4 first:border-t-0 first:pt-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-serif text-xl leading-snug font-medium break-words">{source.title}</p>
          <p className="mt-0.5 text-sm text-muted-foreground break-words">
            {[source.authors.join(", "), source.language?.toUpperCase()].filter(Boolean).join(" · ")}
            {source.authors.length || source.language ? " · " : ""}
            {ORIGIN_LABELS[source.origin]}
          </p>
        </div>
        {devTools && DevSourceActions ? (
          <Suspense fallback={null}>
            <DevSourceActions exploration={exploration} source={source} store={store} />
          </Suspense>
        ) : null}
      </div>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <Badge variant={source.verdict ? "secondary" : "outline"}>
          {formatVerdict(source.verdict)}
        </Badge>
        {source.verdict?.reason ? (
          <p className="min-w-0 flex-1 basis-60 text-sm text-muted-foreground break-words">
            {source.verdict.reason}
          </p>
        ) : null}
      </div>
      {source.origin === "library" ? (
        <div className="mt-2">
          <Link
            to={libraryBookHref(source.id)}
            className="inline-flex items-center gap-1 text-sm font-medium text-brand underline-offset-4 hover:underline"
          >
            Apri la pagina del libro <ArrowRightIcon aria-hidden className="size-3.5" />
          </Link>
        </div>
      ) : null}
      <SummaryLine status={summary} onRetry={onRetrySummary} />
    </li>
  );
}

function NoteItem({
  exploration,
  note,
  store,
  devTools,
}: {
  exploration: Exploration;
  note: Note;
  store: ExploreStore;
  devTools: boolean;
}) {
  const book = note.book ? exploration.sources.find((s) => s.id === note.book) : undefined;
  return (
    <li className="border-t border-border/80 py-4 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <time dateTime={note.createdAt}>{formatDay(note.createdAt)}</time>
        {book ? <span>su «{book.title}»</span> : null}
        {devTools && DevNoteDelete ? (
          <Suspense fallback={null}>
            <DevNoteDelete exploration={exploration} noteId={note.id} store={store} />
          </Suspense>
        ) : null}
      </div>
      <NoteMarkdown text={note.body} className="mt-1.5" />
    </li>
  );
}

/** One exploration: question, sources with verdicts, notebook, summary, notes and journal. Read-only unless `devTools`. */
export function ExplorationPage({
  store = exploreStore,
  devTools = import.meta.env.DEV,
  zlibrary,
}: {
  store?: ExploreStore;
  zlibrary?: ZlibraryPicker;
  /** Show the local-only actions (default: only in the dev server). */
  devTools?: boolean;
}) {
  const { id: rawId = "" } = useParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const catalogSearch = (state as { catalogSearch?: unknown } | null)?.catalogSearch;
  const fromCatalog = typeof catalogSearch === "string";
  const exploration = useExploration(rawId, store);
  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const summaries = useSummaryStatus(rawId, { enabled: devTools, store, updatedAt: exploration?.updatedAt });
  const [synthesisError, setSynthesisError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    setLoad({ status: "loading" });
    store.fetchOne(rawId).then(
      () => {
        if (current) setLoad({ status: "ready" });
      },
      (error: unknown) => {
        if (!current) return;
        if (error instanceof ExploreApiError && error.status === 404) setLoad({ status: "missing" });
        else setLoad({ status: "error", message: (error as Error).message });
      },
    );
    return () => {
      current = false;
    };
  }, [rawId, store]);

  useEffect(() => {
    document.title = `${exploration?.title ?? "Esplorazione"} · e-hub`;
  }, [exploration?.title]);

  const back = (
    <Link
      to={{ pathname: "/explore", search: fromCatalog ? catalogSearch : "" }}
      onClick={(event) => {
        if (!fromCatalog || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        void navigate(-1);
      }}
      className="group -ml-1 inline-flex items-center gap-1.5 rounded-sm px-1 py-1 text-sm font-medium text-muted-foreground transition-colors hover:text-brand"
    >
      <ArrowLeftIcon aria-hidden className="size-4 transition-transform group-hover:-translate-x-0.5" />
      {fromCatalog && catalogSearch ? "Torna ai risultati" : "Tutte le esplorazioni"}
    </Link>
  );

  if (!exploration) {
    return (
      <Container className="pt-6 pb-16 sm:pt-8">
        {back}
        {load.status === "missing" ? (
          <MessageState title="Esplorazione non trovata">
            <p>Controlla il link o torna all’elenco.</p>
          </MessageState>
        ) : load.status === "error" ? (
          <ExploreErrorBanner store={store} className="mt-8" />
        ) : (
          <p className="mt-10 text-sm text-muted-foreground" aria-busy>
            Caricamento…
          </p>
        )}
      </Container>
    );
  }

  return (
    <Container className="pt-6 pb-16 sm:pt-8">
      <article className="mx-auto max-w-[48rem] lg:max-w-[68rem]">
        {back}

        {load.status === "error" ? (
          <p role="alert" className="mt-4 text-sm text-destructive">
            Impossibile aggiornare l’esplorazione: {load.message}
          </p>
        ) : null}

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_16rem] lg:items-start lg:gap-x-16">
          <div className="min-w-0 lg:col-start-1">
            <PageHeader
              className="pt-4 pb-0 sm:pt-6"
              title={exploration.title}
              description={
                <span className="font-serif text-xl text-foreground/80 italic sm:text-2xl">
                  {exploration.question}
                </span>
              }
            />

            {devTools && DevTagsEditor ? (
              <div className="mt-4">
                <Suspense fallback={null}>
                  <DevTagsEditor exploration={exploration} store={store} />
                </Suspense>
              </div>
            ) : exploration.tags && exploration.tags.length > 0 ? (
              <ul aria-label="Tag" className="mt-4 flex flex-wrap gap-1.5">
                {exploration.tags.map((tag) => (
                  <li key={tag}>
                    <Badge variant="outline">{tag}</Badge>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          {/* z-50 only when sticky: the chat panel lives inside and must stay above the app header (z-40). */}
          <aside
            aria-label="Stato e azioni"
            className="mt-6 flex flex-col gap-4 lg:sticky lg:top-20 lg:z-50 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0 lg:pt-6"
          >
            <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <Badge variant={exploration.status === "open" ? "secondary" : "outline"}>
                {STATUS_LABELS[exploration.status]}
              </Badge>
              <time dateTime={exploration.createdAt}>{formatDay(exploration.createdAt)}</time>
            </p>
            {devTools && DevExplorationToolbar ? (
              <Suspense fallback={null}>
                <DevExplorationToolbar exploration={exploration} store={store} zlibrary={zlibrary} />
              </Suspense>
            ) : null}
            <SectionIndex
              sections={[
                { id: "fonti", label: "Fonti", count: exploration.sources.length },
                { id: "quaderno", label: "Quaderno" },
                { id: "sintesi", label: "Sintesi" },
                { id: "note", label: "Note", count: exploration.notes.length },
                { id: "diario", label: "Diario", count: exploration.journal.length },
              ]}
            />
          </aside>

          <div className="min-w-0 lg:col-start-1">
            <section aria-labelledby="fonti" className="mt-10">
              <SectionTitle id="fonti" count={exploration.sources.length}>
                Fonti
              </SectionTitle>
              {exploration.sources.length === 0 ? (
                <p className="mt-6 text-sm text-muted-foreground">Nessuna fonte ancora.</p>
              ) : (
                <ul className="mt-6">
                  {exploration.sources.map((source) => (
                    <SourceRow
                      key={source.id}
                      exploration={exploration}
                      source={source}
                      store={store}
                      devTools={devTools}
                      summary={summaries.statuses.get(source.id)}
                      onRetrySummary={summaries.retry}
                    />
                  ))}
                </ul>
              )}
            </section>

            <section aria-labelledby="quaderno" className="mt-12">
              <SectionTitle id="quaderno">Quaderno</SectionTitle>
              {devTools && DevNotebookEditor ? (
                <div className="mt-6">
                  <Suspense
                    fallback={<NotebookView notebook={exploration.notebook} />}
                  >
                    <DevNotebookEditor exploration={exploration} store={store} />
                  </Suspense>
                </div>
              ) : (
                <div className="mt-6">
                  <NotebookView notebook={exploration.notebook} />
                </div>
              )}
            </section>

            <section aria-labelledby="sintesi" className="mt-12">
              <SectionTitle id="sintesi">Sintesi</SectionTitle>
              {exploration.synthesis ? (
                <p className="mt-6 text-[0.9375rem] leading-relaxed whitespace-pre-wrap break-words">
                  {exploration.synthesis.body}
                </p>
              ) : null}
              {exploration.summary ? (
                <div className="mt-6">
                  {exploration.synthesis ? <h3 className="text-sm font-medium">Sintesi della sessione</h3> : null}
                  <p className="text-[0.9375rem] leading-relaxed whitespace-pre-wrap break-words">
                    {exploration.summary}
                  </p>
                </div>
              ) : !exploration.synthesis && summaries.synthesis?.state !== "running" ? (
                <p className="mt-6 text-sm text-muted-foreground">Nessuna sintesi ancora.</p>
              ) : null}
              {summaries.synthesis?.state === "running" ? (
                <p role="status" className="mt-3 text-sm text-muted-foreground">Aggiornamento della sintesi in corso…</p>
              ) : null}
              {summaries.synthesis?.state === "failed" || summaries.synthesis?.state === "none" ? (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {summaries.synthesis.state === "failed" ? (
                    <p role="alert" className="text-sm text-destructive">Aggiornamento della sintesi non riuscito.</p>
                  ) : null}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSynthesisError(null);
                      void summaries.retrySynthesis().catch((error: unknown) => {
                        setSynthesisError((error as Error).message);
                      });
                    }}
                  >
                    <SparklesIcon aria-hidden />
                    {summaries.synthesis.state === "failed" ? "Riprova la sintesi" : "Genera sintesi"}
                  </Button>
                </div>
              ) : null}
              {synthesisError ? <p role="alert" className="mt-2 text-sm text-destructive">{synthesisError}</p> : null}
            </section>

            <section aria-labelledby="note" className="mt-12">
              <SectionTitle id="note" count={exploration.notes.length}>
                Note
              </SectionTitle>
              {exploration.notes.length === 0 ? (
                <p className="mt-6 text-sm text-muted-foreground">Nessuna nota ancora.</p>
              ) : (
                <ul className="mt-6">
                  {exploration.notes.map((note) => (
                    <NoteItem
                      key={note.id}
                      exploration={exploration}
                      note={note}
                      store={store}
                      devTools={devTools}
                    />
                  ))}
                </ul>
              )}
              {devTools && DevNoteComposer ? (
                <div className="mt-6">
                  <Suspense fallback={null}>
                    <DevNoteComposer exploration={exploration} store={store} />
                  </Suspense>
                </div>
              ) : null}
            </section>

            <section aria-labelledby="diario" className="mt-12">
              <SectionTitle id="diario" count={exploration.journal.length}>
                Diario
              </SectionTitle>
              {exploration.journal.length === 0 ? (
                <p className="mt-6 text-sm text-muted-foreground">Nessuna voce ancora.</p>
              ) : (
                <ol className="mt-6 flex flex-col gap-5">
                  {exploration.journal.map((entry) => (
                    <li key={`${entry.at}-${entry.text.slice(0, 16)}`} className="border-l-2 border-brand/40 pl-4">
                      <p className="text-xs text-muted-foreground">
                        <time dateTime={entry.at}>{formatDay(entry.at)}</time> · {VIA_LABELS[entry.via]}
                      </p>
                      <p className="mt-1 text-[0.9375rem] leading-relaxed whitespace-pre-wrap break-words">
                        {entry.text}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
        </div>
      </article>
    </Container>
  );
}
