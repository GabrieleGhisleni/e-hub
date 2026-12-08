import { BookOpenIcon, CheckSquareIcon, CompassIcon, XIcon } from "lucide-react";
import type React from "react";
import { Suspense, useEffect, useId, useMemo, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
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

interface CatalogFilters {
  q: string;
  status: Exploration["status"] | null;
  tag: string | null;
}

function ExplorationCard({
  exploration,
  catalogSearch,
  selection,
  cover: Cover,
  privateCover,
  dragProps,
}: {
  /** Drag-and-drop props of the `<li>` (see `useDragReorder`). */
  dragProps?: React.HTMLAttributes<HTMLLIElement>;
  exploration: Exploration;
  catalogSearch: string;
  cover?: SourceCover;
  privateCover: boolean;
  /** Selection mode (local dev): the card picks the exploration instead of opening it. */
  selection?: { checked: boolean; onChange: (checked: boolean) => void };
}) {
  const titleId = useId();
  const shown = exploration.sources.slice(0, SOURCES_PREVIEW);
  const first = shown[0];
  const summary = exploration.summary ?? exploration.synthesis?.body;
  const hidden = exploration.sources.length - shown.length;
  const body = (
    <div className="min-w-0 p-4 sm:p-5">
      <div className={cn("flex items-start justify-between gap-3", selection && "pr-8")}>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <Badge variant={exploration.status === "open" ? "secondary" : "outline"}>
              {STATUS_LABELS[exploration.status]}
            </Badge>
            <time dateTime={exploration.createdAt}>{formatDay(exploration.createdAt)}</time>
          </div>
          <h2
            id={titleId}
            className="mt-1.5 font-serif text-xl leading-snug font-semibold tracking-tight [overflow-wrap:anywhere] group-hover:text-brand sm:text-2xl"
          >
            {exploration.title}
          </h2>
        </div>
        <div className="w-9 shrink-0 sm:w-12">
          {first && Cover ? (
            <Cover source={first} explorationId={exploration.id} privateCover={privateCover} />
          ) : (
            <div className="flex aspect-[2/3] items-center justify-center rounded-md border bg-brand-soft text-brand" aria-hidden>
              <BookOpenIcon className="size-4" />
            </div>
          )}
        </div>
      </div>
      <p className="mt-2 line-clamp-3 max-w-prose font-serif text-base leading-snug [overflow-wrap:anywhere] text-foreground/85 italic">
        {exploration.question}
      </p>

      {exploration.sources.length > 0 ? (
        <ul className="mt-3 space-y-0.5 border-t pt-3 text-sm [overflow-wrap:anywhere]">
          {shown.map((source) => (
            <li key={source.id}>
              <span className="font-medium">{source.title}</span>{" "}
              <span className="text-muted-foreground">· {formatVerdict(source.verdict)}</span>
            </li>
          ))}
          {hidden > 0 ? <li className="text-muted-foreground">e altri {hidden}</li> : null}
        </ul>
      ) : (
        <p className="mt-3 border-t pt-3 text-sm text-muted-foreground">Nessuna fonte ancora.</p>
      )}

      {summary ? (
        <p className="mt-2 line-clamp-2 max-w-prose text-sm [overflow-wrap:anywhere] text-foreground/75">{summary}</p>
      ) : null}
      {exploration.tags && exploration.tags.length > 0 ? (
        <ul aria-label="Tag" className="mt-3 flex flex-wrap gap-1.5">
          {exploration.tags.map((tag) => (
            <li key={tag} className="min-w-0">
              <Badge variant="outline" className="max-w-full">
                <span className="truncate">{tag}</span>
              </Badge>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
  const frame =
    "block h-full rounded-xl border bg-card shadow-xs transition-colors";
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
          state={{ catalogSearch }}
          aria-labelledby={titleId}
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
  const { search: catalogSearch } = useLocation();
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const statusParam = params.get("status");
  const status = statusParam === "open" || statusParam === "closed" ? statusParam : null;
  const tagFilter = params.get("tag") || null;
  const updateFilters = (patch: Partial<CatalogFilters>) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      for (const [key, value] of Object.entries(patch)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      return next;
    }, { replace: true, preventScrollReset: true });
  };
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
  const clear = () => updateFilters({ q: "", status: null, tag: null });
  const activeCount = Number(Boolean(status)) + Number(Boolean(tagFilter));
  const chips: ActiveFilterChip[] = [];
  if (query.trim()) chips.push({ key: "query", label: query.trim(), onRemove: () => updateFilters({ q: "" }) });
  if (status) chips.push({ key: "status", label: STATUS_LABELS[status], onRemove: () => updateFilters({ status: null }) });
  if (tagFilter) chips.push({ key: "tag", label: tagFilter, onRemove: () => updateFilters({ tag: null }) });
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
        headerAction={
          <ClearFiltersButton
            disabled={activeCount === 0}
            onClick={() => updateFilters({ status: null, tag: null })}
          />
        }
        panel={
          <FacetStack>
            <FacetSection title="Stato">
              <FacetChips label="Stato">
                {(["open", "closed"] as const).map((value) => (
                  <FacetChip
                    key={value}
                    label={STATUS_LABELS[value]}
                    selected={status === value}
                    onSelect={() => updateFilters({ status: status === value ? null : value })}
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
                      onSelect={() => updateFilters({ tag: tagFilter === tag ? null : tag })}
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
          activeFilterCount={activeCount}
          search={
            <SearchField
              value={query}
              onChange={(q) => updateFilters({ q })}
              label="Cerca nelle esplorazioni"
              placeholder="Cerca…"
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
          <ul className="grid max-w-3xl gap-4">
            {visible.map((exploration) => (
              <ExplorationCard
                key={exploration.id}
                exploration={exploration}
                catalogSearch={catalogSearch}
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
