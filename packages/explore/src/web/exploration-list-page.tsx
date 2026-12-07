import { BookOpenIcon, CheckSquareIcon, CompassIcon, XIcon } from "lucide-react";
import type React from "react";
import { Suspense, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import {
  ActiveFilters,
  ClearFiltersButton,
  Container,
  FacetChip,
  FacetChips,
  FacetSection,
  FacetStack,
  PageHeader,
  SearchField,
  SearchToolbar,
  SidePanelLayout,
  cn,
  moveInOrder,
  useDragReorder,
  useManualOrder,
  type ActiveFilterChip,
} from "@ehub/ui";
import { SheetClose } from "@ehub/ui/components/sheet";
import { Badge } from "@ehub/ui/components/badge";
import { Button } from "@ehub/ui/components/button";
import type { SourceCover } from "./integrations.ts";
import { formatVerdict } from "../labels.ts";
import type { Exploration } from "../schema.ts";
import { DevExplorationNewLink, DevKoboButton, DevKoboSelectBox } from "./dev-slots.tsx";
import { STATUS_LABELS, explorationHref, formatDay } from "./format.ts";
import { ExploreErrorBanner, MessageState } from "./status.tsx";
import { type ExploreStore, exploreStore, useExploreMeta, useExplorations } from "./store.ts";

/** Sources shown per card before the rest is folded into "e altri N". */
const SOURCES_PREVIEW = 3;

function ExplorationCard({
  exploration,
  selection,
  cover: Cover,
  privateCover,
  dragProps,
}: {
  /** Drag-and-drop props of the `<li>` (see `useDragReorder`). */
  dragProps?: React.HTMLAttributes<HTMLLIElement>;
  exploration: Exploration;
  cover?: SourceCover;
  privateCover: boolean;
  /** Selection mode (local dev): the card picks the exploration instead of opening it. */
  selection?: { checked: boolean; onChange: (checked: boolean) => void };
}) {
  const shown = exploration.sources.slice(0, SOURCES_PREVIEW);
  const first = shown[0];
  const summary = exploration.summary ?? exploration.synthesis?.body;
  const hidden = exploration.sources.length - shown.length;
  const body = (
    <>
      <div className="flex items-start border-r border-border/70 bg-linear-to-br from-brand-soft via-muted to-card p-3 sm:p-4">
        <div className="w-24">
          {first && Cover ? (
            <Cover source={first} explorationId={exploration.id} privateCover={privateCover} />
          ) : (
            <div className="flex aspect-[2/3] items-center justify-center rounded-md border border-border bg-card/70 text-muted-foreground" aria-hidden>
              <BookOpenIcon className="size-6" />
            </div>
          )}
        </div>
      </div>
      <div className="min-w-0 p-3 sm:px-5 sm:py-4">
        <div className={cn("flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground", selection && "pr-7")}>
          <Badge variant={exploration.status === "open" ? "secondary" : "outline"}>
            {STATUS_LABELS[exploration.status]}
          </Badge>
          <time dateTime={exploration.createdAt}>{formatDay(exploration.createdAt)}</time>
          {exploration.tags && exploration.tags.length > 0 ? (
            <ul aria-label="Tag" className="flex flex-wrap gap-1.5">
              {exploration.tags.map((tag) => (
                <li key={tag}>
                  <Badge variant="outline">{tag}</Badge>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <h2 className="mt-1.5 font-serif text-lg leading-snug font-medium tracking-tight group-hover:text-brand sm:text-xl">
          {exploration.title}
        </h2>
        <p className="line-clamp-2 text-sm text-foreground/80 italic">{exploration.question}</p>

        {exploration.sources.length > 0 ? (
          <ul className="mt-2 flex flex-col gap-0.5 text-sm">
            {shown.map((source) => (
              // Phones: one flowing sentence. Wider: the title truncates and the verdict stays whole.
              <li key={source.id} className="min-w-0 break-words sm:flex sm:gap-x-2">
                <span className="font-medium sm:min-w-0 sm:truncate">{source.title}</span>{" "}
                <span className="text-muted-foreground sm:shrink-0">· {formatVerdict(source.verdict)}</span>
              </li>
            ))}
            {hidden > 0 ? <li className="text-muted-foreground">e altri {hidden}</li> : null}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">Nessuna fonte ancora.</p>
        )}

        {summary ? (
          <p className="mt-2 line-clamp-2 text-sm text-foreground/75">{summary}</p>
        ) : null}
      </div>
    </>
  );
  const frame =
    "grid h-full grid-cols-[auto_minmax(0,1fr)] overflow-hidden rounded-xl border bg-card shadow-xs transition-colors";
  return (
    <li
      className="relative rounded-xl transition-opacity data-[dragging]:opacity-40 data-[drop-target]:outline-2 data-[drop-target]:outline-offset-4 data-[drop-target]:outline-brand"
      {...dragProps}
    >
      {selection && DevKoboSelectBox ? (
        <div className="absolute top-3 right-3 z-10 sm:top-4 sm:right-4">
          <Suspense fallback={null}>
            <DevKoboSelectBox
              checked={selection.checked}
              onChange={selection.onChange}
              title={exploration.title}
            />
          </Suspense>
        </div>
      ) : null}
      {selection ? (
        // The checkbox is the control (keyboard, screen readers); clicking the card is a shortcut to it.
        <div
          className={cn(
            frame,
            "cursor-pointer",
            selection.checked ? "border-brand ring-1 ring-brand" : "border-border hover:border-brand/40",
          )}
          onClick={() => selection.onChange(!selection.checked)}
        >
          {body}
        </div>
      ) : (
        <Link
          to={explorationHref(exploration.id)}
          className={cn(
            frame,
            "book-link group border-border hover:border-brand/40 focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none",
          )}
        >
          {body}
        </Link>
      )}
    </li>
  );
}

/** All explorations, newest first. Read-only on the published site. */
export function ExplorationListPage({
  store = exploreStore,
  devTools = import.meta.env.DEV,
  cover,
}: {
  store?: ExploreStore;
  cover?: SourceCover;
  /** Show the local-only actions (default: only in the dev server). */
  devTools?: boolean;
}) {
  const all = useExplorations(store);
  const meta = useExploreMeta(store);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<Exploration["status"] | null>(null);
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [selecting, setSelecting] = useState(false);
  const tags = useMemo(
    () => [...new Set(all.flatMap((e) => e.tags ?? []))].sort((a, b) => a.localeCompare(b, "it")),
    [all],
  );
  const normalize = (value: string) => value.toLocaleLowerCase("it").normalize("NFD").replace(/\p{M}/gu, "");
  const terms = normalize(query.trim()).split(/\s+/).filter(Boolean);
  const [order, setOrder] = useManualOrder("ehub:exploration-order");
  // The user's own order first-class; explorations without a place yet (new ones) stay on top, newest first.
  const rank = new Map(order.map((id, i) => [id, i]));
  const ordered = all.toSorted((a, b) => (rank.get(a.id) ?? -1) - (rank.get(b.id) ?? -1));
  const visible = ordered.filter((exploration) => {
    if (tagFilter && !exploration.tags?.includes(tagFilter)) return false;
    if (status && exploration.status !== status) return false;
    const searchable = normalize([
      exploration.title,
      exploration.question,
      ...(exploration.tags ?? []),
      ...exploration.sources.flatMap((source) => [source.title, ...source.authors]),
    ].join(" "));
    return terms.every((term) => searchable.includes(term));
  });
  const clear = () => {
    setQuery("");
    setStatus(null);
    setTagFilter(null);
  };
  const chips: ActiveFilterChip[] = [];
  if (query.trim()) chips.push({ key: "query", label: query.trim(), onRemove: () => setQuery("") });
  if (status) chips.push({ key: "status", label: STATUS_LABELS[status], onRemove: () => setStatus(null) });
  if (tagFilter) chips.push({ key: "tag", label: tagFilter, onRemove: () => setTagFilter(null) });
  const kobo = devTools && DevKoboButton !== null && !meta.readOnly;
  const inSelection = kobo && selecting;
  const endSelection = () => {
    setSelecting(false);
    setSelected(new Set());
  };
  const toggle = (id: string, on: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const { itemProps } = useDragReorder(
    (id, target) => setOrder(moveInOrder(visible.map((e) => e.id), ordered.map((e) => e.id), id, target)),
    !inSelection,
  );
  const allVisibleSelected = visible.length > 0 && visible.every((e) => selected.has(e.id));

  useEffect(() => {
    document.title = "Esplorazioni · e-hub";
  }, []);

  return (
    <Container className="pb-16">
      <SidePanelLayout
        header={(stacked) => (
          <PageHeader compact stacked={stacked} title="Esplorazioni" description="Domande poste ai libri." />
        )}
        description="Filtra le esplorazioni per stato o tag."
        headerAction={<ClearFiltersButton disabled={chips.length === 0} onClick={clear} />}
        panel={
          <FacetStack>
            <FacetSection title="Stato">
              <FacetChips label="Stato">
                {(["open", "closed"] as const).map((value) => (
                  <FacetChip
                    key={value}
                    label={STATUS_LABELS[value]}
                    selected={status === value}
                    onSelect={() => setStatus(status === value ? null : value)}
                  />
                ))}
              </FacetChips>
            </FacetSection>
            {tags.length > 0 ? (
              <FacetSection title="Tag">
                <FacetChips label="Tag">
                  {tags.map((tag) => (
                    <FacetChip
                      key={tag}
                      label={tag}
                      selected={tagFilter === tag}
                      onSelect={() => setTagFilter(tagFilter === tag ? null : tag)}
                    />
                  ))}
                </FacetChips>
              </FacetSection>
            ) : null}
          </FacetStack>
        }
        mobileFooter={<SheetClose asChild><Button>Mostra risultati</Button></SheetClose>}
      >
        <SearchToolbar
          activeFilterCount={chips.length}
          search={
            <SearchField
              value={query}
              onChange={setQuery}
              label="Cerca nelle esplorazioni"
              placeholder="Cerca titolo, domanda, libro o autore"
            />
          }
        />
        <ExploreErrorBanner store={store} className="mt-4" />
        <ActiveFilters
          summary={`${visible.length} ${visible.length === 1 ? "esplorazione" : "esplorazioni"}`}
          chips={chips}
          onClear={clear}
          actions={
            !devTools ? undefined : inSelection && DevKoboButton ? (
              <>
                <span className="mr-1 text-sm text-muted-foreground tabular-nums" aria-live="polite">
                  {selected.size === 1 ? "1 selezionata" : `${selected.size} selezionate`}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={visible.length === 0}
                  onClick={() => setSelected((current) => {
                    const next = new Set(current);
                    for (const exploration of visible) {
                      if (allVisibleSelected) next.delete(exploration.id);
                      else next.add(exploration.id);
                    }
                    return next;
                  })}
                >
                  {allVisibleSelected ? "Deseleziona le visibili" : "Seleziona le visibili"}
                </Button>
                <Suspense fallback={null}>
                  <DevKoboButton ids={[...selected]} store={store} variant="default" />
                </Suspense>
                <Button size="sm" variant="ghost" onClick={endSelection}>
                  <XIcon aria-hidden /> Annulla
                </Button>
              </>
            ) : (
              <>
                {kobo ? (
                  <Button size="sm" variant="ghost" disabled={all.length === 0} onClick={() => setSelecting(true)}>
                    <CheckSquareIcon aria-hidden /> Seleziona
                  </Button>
                ) : null}
                {DevExplorationNewLink ? (
                  <Suspense fallback={null}><DevExplorationNewLink /></Suspense>
                ) : null}
              </>
            )
          }
        />

        {meta.status === "loading" && all.length === 0 ? (
          <p className="mt-10 text-sm text-muted-foreground" aria-busy>Caricamento…</p>
        ) : all.length === 0 ? (
          <MessageState icon={<CompassIcon aria-hidden />} title="Nessuna esplorazione ancora">
            <p>Un’esplorazione raccoglie una domanda, i libri su cui cercare la risposta e i verdetti.</p>
          </MessageState>
        ) : visible.length === 0 ? (
          <MessageState icon={<CompassIcon aria-hidden />} title="Nessuna esplorazione trovata">
            <p>Prova a modificare la ricerca o i filtri.</p>
          </MessageState>
        ) : (
          <ul className="grid max-w-5xl gap-4">
            {visible.map((exploration) => (
              <ExplorationCard
                key={exploration.id}
                exploration={exploration}
                dragProps={itemProps(exploration.id) as React.HTMLAttributes<HTMLLIElement>}
                cover={cover}
                privateCover={!meta.readOnly && devTools}
                selection={inSelection ? {
                  checked: selected.has(exploration.id),
                  onChange: (on) => toggle(exploration.id, on),
                } : undefined}
              />
            ))}
          </ul>
        )}
      </SidePanelLayout>
    </Container>
  );
}
