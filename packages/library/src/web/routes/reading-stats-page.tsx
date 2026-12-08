/**
 * `/library/stats`: what was read on the Kobo, from KOReader's statistics (pulled by «Sincronizza ora»).
 * Calendar of the reading days, time per day and cumulative, hours of the day, and the books.
 * Charts are plain SVG/CSS on the theme tokens: one hue (the brand) for magnitude, hover tooltips, a table for the books.
 */
import { RefreshCwIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, Navigate } from "react-router";
import { useEreaderSlot } from "@library/admin-slots";
import { toast } from "sonner";
import { Container, PageHeader } from "@ehub/ui";
import { Button } from "@ehub/ui/components/button";
import { Skeleton } from "@ehub/ui/components/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@ehub/ui/components/toggle-group";
import { cn } from "@ehub/ui";
import type { ReadingStats, ReadingStatsBook } from "@shared/schema";
import { ErrorState, MessageState } from "@library/components/states";
import { useSiteIndex } from "@library/data/site-data";
import { useDocumentTitle } from "@library/hooks/use-document-title";
import { bookHref, formatLanguage } from "@library/lib/format";
import { libraryPath } from "@library/lib/paths";
import {
  type DayTotal,
  BOOK_SLOTS,
  addDays,
  bookSlots,
  cumulativeSeries,
  dailyTotals,
  dayRange,
  formatDayLong,
  formatDayShort,
  formatDuration,
  formatDurationShort,
  formatMonthShort,
  hourTotals,
  languageTotals,
  pagesPerHour,
  readBooks,
  secondsBetween,
  streaks,
  todayKey,
  weekStart,
} from "@library/lib/reading-stats";

const STATS_URL = "/api/library/reading-stats";
const SYNC_URL = "/api/library/kobo/sync";

type Load =
  | { status: "loading" }
  | { status: "error"; error: Error }
  | { status: "ready"; stats: ReadingStats | null };

function useReadingStats(): [Load, () => void] {
  const [state, setState] = useState<Load>({ status: "loading" });
  const [generation, setGeneration] = useState(0);
  useEffect(() => {
    let live = true;
    fetch(STATS_URL, { headers: { Accept: "application/json" }, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const body = (await response.json()) as { stats: ReadingStats | null };
        if (live) setState({ status: "ready", stats: body.stats });
      })
      .catch((error: unknown) => {
        if (live) setState({ status: "error", error: error instanceof Error ? error : new Error(String(error)) });
      });
    return () => {
      live = false;
    };
  }, [generation]);
  return [state, useCallback(() => setGeneration((g) => g + 1), [])];
}

/** Library books by id, for links and covers. */
function useBookLinks(): Map<string, string> {
  const { data } = useSiteIndex();
  return useMemo(() => new Map((data?.books ?? []).map((b) => [b.id, libraryPath(bookHref(b))])), [data]);
}

export function ReadingStatsPage() {
  useDocumentTitle("Statistiche di lettura");
  const [state, reload] = useReadingStats();
  const [syncing, setSyncing] = useState(false);
  const ereader = useEreaderSlot();

  const syncNow = async () => {
    setSyncing(true);
    try {
      const response = await fetch(SYNC_URL, { method: "POST" });
      const body = (await response.json()) as { status?: string; readingStats?: string };
      if (!response.ok) toast.error("Sincronizzazione non riuscita.");
      else if (body.status === "asleep")
        toast.info("Il Kobo è spento o senza SSH: accendilo e premi di nuovo «Sincronizza ora».");
      else if (body.readingStats === "missing")
        toast.info("Sul Kobo non ci sono statistiche: attiva il plugin «Statistiche di lettura» di KOReader.");
      else toast.success("Statistiche aggiornate dal Kobo.");
    } catch {
      toast.error("Non riesco a raggiungere il server.");
    } finally {
      setSyncing(false);
      reload();
    }
  };

  // Only the Kobo has statistics (KOReader): with a Kindle the page does not exist.
  if (ereader === "kindle") return <Navigate to={libraryPath()} replace />;

  const stats = state.status === "ready" ? state.stats : null;
  const syncButton = __ELIB_ADMIN__ ? (
    <Button variant="outline" size="sm" onClick={() => void syncNow()} disabled={syncing}>
      <RefreshCwIcon className={syncing ? "animate-spin" : undefined} />
      Sincronizza ora
    </Button>
  ) : null;

  return (
    <Container className="pb-16">
      <PageHeader
        compact
        title="Statistiche di lettura"
        description={
          stats ? (
            <>Dal Kobo · aggiornate il {new Date(stats.syncedAt).toLocaleString("it-IT", { dateStyle: "long", timeStyle: "short" })}</>
          ) : (
            "Dal Kobo, con KOReader"
          )
        }
        actions={syncButton}
      />
      {state.status === "loading" ? (
        <StatsSkeleton />
      ) : state.status === "error" ? (
        <ErrorState title="Non riesco a caricare le statistiche" error={state.error} onRetry={reload} />
      ) : readBooks(stats).length === 0 ? (
        <MessageState title="Nessuna statistica ancora">
          <p>
            Accendi il Kobo e premi «Sincronizza ora»: insieme alle sottolineature arrivano il tempo e le pagine che
            KOReader registra mentre leggi (plugin «Statistiche di lettura», attivo di default).
          </p>
        </MessageState>
      ) : (
        <StatsContent stats={stats!} />
      )}
    </Container>
  );
}

function StatsSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-20" />
        ))}
      </div>
      <Skeleton className="h-40" />
      <Skeleton className="h-56" />
    </div>
  );
}

function StatsContent({ stats }: { stats: ReadingStats }) {
  const books = useMemo(() => readBooks(stats), [stats]);
  const days = useMemo(() => dailyTotals(books), [books]);
  const today = todayKey();
  const [selected, setSelected] = useState<string | null>(null);
  const selectedDay = selected ? (days.find((d) => d.date === selected) ?? { date: selected, seconds: 0, pages: 0, books: [] }) : null;

  return (
    <div className="flex flex-col gap-10">
      <Tiles days={days} today={today} />
      <Section title="Calendario" description="Ogni quadrato è un giorno: più è scuro, più hai letto. Tocca un giorno per vedere i libri.">
        <Calendar days={days} today={today} selected={selected} onSelect={(d) => setSelected(d === selected ? null : d)} />
        {selectedDay ? <DayDetail day={selectedDay} onClose={() => setSelected(null)} /> : null}
      </Section>
      <TimeCharts days={days} books={books} today={today} />
      <Section title="Ore del giorno" description="Quando leggi: il tempo totale per fascia oraria.">
        <HoursChart hours={hourTotals(books)} />
      </Section>
      <Section title="Lingue" description="In che lingua leggi: il tempo per lingua del libro.">
        <LanguageChart books={books} />
      </Section>
      <Section title="Libri" description="Tempo e pagine per libro, dall'ultimo letto.">
        <BooksTable books={books} />
      </Section>
    </div>
  );
}

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <div>
        <h2 className="font-serif text-xl font-semibold tracking-tight">{title}</h2>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}

// ---------------------------------------------------------------------------------------------
// Tiles
// ---------------------------------------------------------------------------------------------

function Tiles({ days, today }: { days: DayTotal[]; today: string }) {
  const todaySeconds = secondsBetween(days, today, today);
  const week = secondsBetween(days, addDays(today, -6), today);
  const month = secondsBetween(days, `${today.slice(0, 8)}01`, today);
  const total = days.reduce((s, d) => s + d.seconds, 0);
  const { current, longest } = streaks(days, today);
  const tiles: { label: string; value: string; note?: string }[] = [
    { label: "Oggi", value: formatDuration(todaySeconds) },
    { label: "Ultimi 7 giorni", value: formatDuration(week), note: `media ${formatDuration(week / 7)} al giorno` },
    { label: "Questo mese", value: formatDuration(month) },
    {
      label: "Serie",
      value: current === 1 ? "1 giorno" : `${current} giorni`,
      note: `record ${longest === 1 ? "1 giorno" : `${longest} giorni`} · totale ${formatDuration(total)}`,
    },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {tiles.map((t) => (
        <div key={t.label} className="rounded-xl border bg-card px-4 py-3">
          <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{t.label}</dt>
          <dd className="mt-1 font-serif text-2xl font-semibold tabular-nums">{t.value}</dd>
          {t.note ? <dd className="mt-0.5 text-xs text-muted-foreground">{t.note}</dd> : null}
        </div>
      ))}
    </dl>
  );
}

// ---------------------------------------------------------------------------------------------
// Calendar heatmap
// ---------------------------------------------------------------------------------------------

/** Minutes at which a day gets the next shade. */
const LEVELS = [1, 15, 30, 60];
const SHADES = [
  "var(--muted)",
  "color-mix(in oklch, var(--brand) 25%, var(--card))",
  "color-mix(in oklch, var(--brand) 50%, var(--card))",
  "color-mix(in oklch, var(--brand) 75%, var(--card))",
  "var(--brand)",
];

function shade(seconds: number): string {
  const minutes = seconds / 60;
  let level = 0;
  for (const [i, threshold] of LEVELS.entries()) if (minutes >= threshold) level = i + 1;
  return SHADES[level]!;
}

const WEEKDAYS = ["lun", "", "mer", "", "ven", "", "dom"];

function Calendar({
  days,
  today,
  selected,
  onSelect,
}: {
  days: DayTotal[];
  today: string;
  selected: string | null;
  onSelect: (date: string) => void;
}) {
  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  // At least 26 weeks; more when the history is longer.
  const first = days[0]?.date ?? today;
  const start = weekStart(first < addDays(today, -7 * 25) ? first : addDays(today, -7 * 25));
  const weeks: string[][] = [];
  for (let w = start; w <= today; w = addDays(w, 7)) weeks.push(dayRange(w, addDays(w, 6)));
  const [hover, setHover] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scroller.current?.scrollTo({ left: scroller.current.scrollWidth });
  }, []);
  const shown = hover ?? selected;
  const shownDay = shown ? byDate.get(shown) : undefined;

  return (
    <div className="flex flex-col gap-2">
      <p className="min-h-5 text-sm" aria-live="polite">
        {shown ? (
          <>
            <span className="font-medium">{formatDayLong(shown)}</span>
            {": "}
            {shownDay ? (
              <>
                {formatDuration(shownDay.seconds)} · {shownDay.pages} pagine · {shownDay.books.map((b) => b.title).join(", ")}
              </>
            ) : (
              <span className="text-muted-foreground">nessuna lettura</span>
            )}
          </>
        ) : (
          <span className="text-muted-foreground">Passa sopra un giorno per i dettagli.</span>
        )}
      </p>
      <div ref={scroller} className="overflow-x-auto pb-1">
        <div className="inline-flex gap-[3px]" onMouseLeave={() => setHover(null)}>
          <div className="mr-1 grid grid-rows-[14px_repeat(7,13px)] gap-[3px] text-[10px] leading-[13px] text-muted-foreground">
            <span />
            {WEEKDAYS.map((d, i) => (
              <span key={i}>{d}</span>
            ))}
          </div>
          {weeks.map((week, wi) => {
            const monthStart = week.find((d) => d.endsWith("-01"));
            return (
              <div key={week[0]} className="grid grid-rows-[14px_repeat(7,13px)] gap-[3px]">
                <span className="text-[10px] leading-[14px] whitespace-nowrap text-muted-foreground">
                  {monthStart || wi === 0 ? formatMonthShort(monthStart ?? week[0]!) : ""}
                </span>
                {week.map((date) => {
                  if (date > today) return <span key={date} />;
                  const day = byDate.get(date);
                  return (
                    <button
                      key={date}
                      type="button"
                      className={cn(
                        "size-[13px] rounded-[3px] outline-offset-1 focus-visible:outline-2 focus-visible:outline-ring",
                        selected === date && "outline-2 outline-foreground",
                        date === today && selected !== date && "outline-1 outline-muted-foreground",
                      )}
                      style={{ background: shade(day?.seconds ?? 0) }}
                      aria-label={`${formatDayLong(date)}: ${day ? formatDuration(day.seconds) : "nessuna lettura"}`}
                      aria-pressed={selected === date}
                      onMouseEnter={() => setHover(date)}
                      onFocus={() => setHover(date)}
                      onBlur={() => setHover(null)}
                      onClick={() => onSelect(date)}
                    />
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground" aria-hidden>
        meno
        {SHADES.map((s) => (
          <span key={s} className="size-[11px] rounded-[3px]" style={{ background: s }} />
        ))}
        più <span className="ml-2">(1, 15, 30, 60 minuti)</span>
      </div>
    </div>
  );
}

function DayDetail({ day, onClose }: { day: DayTotal; onClose: () => void }) {
  const links = useBookLinks();
  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="font-medium">{formatDayLong(day.date)}</h3>
        <button type="button" className="text-sm text-muted-foreground hover:text-foreground" onClick={onClose}>
          Chiudi
        </button>
      </div>
      {day.books.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">Nessuna lettura in questo giorno.</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-1.5 text-sm">
          {day.books.map((b) => {
            const href = b.bookId ? links.get(b.bookId) : undefined;
            return (
              <li key={b.key} className="flex items-baseline justify-between gap-4">
                {href ? (
                  <Link to={href} className="truncate underline-offset-4 hover:underline">
                    {b.title}
                  </Link>
                ) : (
                  <span className="truncate">{b.title}</span>
                )}
                <span className="shrink-0 text-muted-foreground tabular-nums">
                  {formatDuration(b.seconds)} · {b.pages} pag.
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Time per day and cumulative
// ---------------------------------------------------------------------------------------------

type Range = "30" | "90" | "365" | "all";
const RANGE_LABELS: Record<Range, string> = { "30": "30 giorni", "90": "3 mesi", "365": "1 anno", all: "Tutto" };

function TimeCharts({ days, books, today }: { days: DayTotal[]; books: ReadingStatsBook[]; today: string }) {
  const [range, setRange] = useState<Range>("30");
  const first = days[0]?.date ?? today;
  const from = range === "all" ? first : addDays(today, -(Number(range) - 1));
  const series = useMemo(() => cumulativeSeries(days, from, today), [days, from, today]);
  const inRange = series.reduce((s, p) => s + p.seconds, 0);
  const offset = series[0] ? series[0].cumulative - series[0].seconds : 0;
  const readDays = series.filter((p) => p.seconds > 0).length;

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-serif text-xl font-semibold tracking-tight">Tempo di lettura</h2>
          <p className="text-sm text-muted-foreground">
            {formatDuration(inRange)} in {readDays === 1 ? "1 giorno" : `${readDays} giorni`} di lettura
            {readDays > 0 ? ` · ${formatDuration(inRange / readDays)} nei giorni in cui leggi` : ""}
          </p>
        </div>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          value={range}
          onValueChange={(v) => v && setRange(v as Range)}
          aria-label="Periodo"
        >
          {(Object.keys(RANGE_LABELS) as Range[]).map((r) => (
            <ToggleGroupItem key={r} value={r}>
              {RANGE_LABELS[r]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard title="Al giorno">
          <BarChart
            points={series.map((p) => ({ key: p.date, value: p.seconds }))}
            label={(p) => `${formatDayLong(p.key)}: ${formatDuration(p.value)}`}
            xLabel={(k) => formatDayShort(k)}
          />
        </ChartCard>
        <ChartCard title="Cumulato nel periodo">
          {/* Cumulative within the period: it starts from 0 on the first day shown. */}
          <AreaChart points={series.map((p) => ({ key: p.date, value: p.cumulative - offset }))} />
        </ChartCard>
      </div>
      <ChartCard title="Al giorno, per libro">
        <StackedBooksChart days={days} books={books} dates={series.map((p) => p.date)} />
      </ChartCard>
    </section>
  );
}

function ChartCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <h3 className="mb-2 text-sm font-medium text-muted-foreground">{title}</h3>
      {children}
    </div>
  );
}

const W = 600;
const H = 200;
const PAD = { top: 10, right: 8, bottom: 22, left: 40 };

/** A "nice" top for the y axis and its ticks (in seconds: steps of 15 min, 30 min, 1 h…). */
function niceTicks(max: number): number[] {
  const steps = [300, 900, 1800, 3600, 7200, 18000, 36000, 72000, 180000, 360000, 720000];
  const step = steps.find((s) => max / s <= 4) ?? steps.at(-1)!;
  const top = Math.max(step, Math.ceil(max / step) * step);
  const ticks: number[] = [];
  for (let t = 0; t <= top; t += step) ticks.push(t);
  return ticks;
}

/** Up to ~6 evenly spaced labels on the x axis. */
function xTicks<T>(items: readonly T[]): number[] {
  if (items.length <= 1) return items.length ? [0] : [];
  const every = Math.max(1, Math.ceil(items.length / 6));
  const ticks: number[] = [];
  for (let i = items.length - 1; i >= 0; i -= every) ticks.unshift(i);
  return ticks;
}

function Axes({ ticks, y }: { ticks: number[]; y: (v: number) => number }) {
  return (
    <g>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeWidth={1} />
          <text x={PAD.left - 6} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-[11px]">
            {formatDurationShort(t)}
          </text>
        </g>
      ))}
    </g>
  );
}

interface Point {
  key: string;
  value: number;
}

function Tooltip({ x, children }: { x: number; children: ReactNode }) {
  // x in viewBox units → percentage of the width; kept inside the card.
  const left = Math.min(85, Math.max(15, (x / W) * 100));
  return (
    <div
      className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-md border bg-popover px-2 py-1 text-xs whitespace-nowrap text-popover-foreground shadow-sm"
      style={{ left: `${left}%` }}
    >
      {children}
    </div>
  );
}

function BarChart({
  points,
  label,
  xLabel,
}: {
  points: Point[];
  label: (p: Point) => string;
  xLabel: (key: string) => string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const ticks = niceTicks(Math.max(0, ...points.map((p) => p.value)));
  const top = ticks.at(-1)!;
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const slot = innerW / Math.max(1, points.length);
  const gap = slot > 6 ? 2 : slot > 3 ? 1 : 0;
  const barW = Math.max(1, slot - gap);
  const y = (v: number) => PAD.top + innerH - (v / top) * innerH;
  const hovered = hover !== null ? points[hover] : undefined;

  return (
    <div className="relative">
      {hovered ? (
        <Tooltip x={PAD.left + slot * (hover! + 0.5)}>{label(hovered)}</Tooltip>
      ) : null}
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Tempo di lettura al giorno" onMouseLeave={() => setHover(null)}>
        <Axes ticks={ticks} y={y} />
        {points.map((p, i) => {
          const x = PAD.left + slot * i + gap / 2;
          const h = (p.value / top) * innerH;
          return (
            <g key={p.key} onMouseEnter={() => setHover(i)}>
              {/* hit target: the whole column */}
              <rect x={PAD.left + slot * i} y={PAD.top} width={slot} height={innerH} fill="transparent" />
              {p.value > 0 ? (
                <rect
                  x={x}
                  y={y(p.value)}
                  width={barW}
                  height={Math.max(1, h)}
                  rx={Math.min(2, barW / 2)}
                  fill="var(--brand)"
                  opacity={hover === null || hover === i ? 1 : 0.55}
                />
              ) : null}
            </g>
          );
        })}
        {xTicks(points).map((i) => (
          <text
            key={i}
            x={PAD.left + slot * (i + 0.5)}
            y={H - 6}
            textAnchor="middle"
            className="fill-muted-foreground text-[11px]"
          >
            {xLabel(points[i]!.key)}
          </text>
        ))}
      </svg>
    </div>
  );
}

function AreaChart({ points }: { points: Point[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const max = points.at(-1)?.value ?? 0;
  const base = 0;
  const ticks = niceTicks(Math.max(1, max));
  const top = ticks.at(-1)!;
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (points.length <= 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
  const y = (v: number) => PAD.top + innerH - ((v - base) / Math.max(1, top - base)) * innerH;
  const line = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join("");
  const area = points.length ? `${line}L${x(points.length - 1)},${y(base)}L${x(0)},${y(base)}Z` : "";
  const hovered = hover !== null ? points[hover] : undefined;

  const onMove = (event: React.MouseEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg || points.length === 0) return;
    const rect = svg.getBoundingClientRect();
    const vx = ((event.clientX - rect.left) / rect.width) * W;
    const i = Math.round(((vx - PAD.left) / innerW) * (points.length - 1));
    setHover(Math.min(points.length - 1, Math.max(0, i)));
  };

  return (
    <div className="relative">
      {hovered ? (
        <Tooltip x={x(hover!)}>
          {formatDayLong(hovered.key)}: {formatDuration(hovered.value)} in totale
        </Tooltip>
      ) : null}
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label={`Tempo di lettura cumulato: ${formatDuration(max)}`}
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
      >
        <Axes ticks={ticks} y={y} />
        <path d={area} fill="var(--brand)" opacity={0.12} />
        <path d={line} fill="none" stroke="var(--brand)" strokeWidth={2} strokeLinejoin="round" />
        {hovered ? (
          <g>
            <line x1={x(hover!)} x2={x(hover!)} y1={PAD.top} y2={PAD.top + innerH} stroke="var(--muted-foreground)" strokeDasharray="3 3" />
            <circle cx={x(hover!)} cy={y(hovered.value)} r={4.5} fill="var(--brand)" stroke="var(--card)" strokeWidth={2} />
          </g>
        ) : null}
        {xTicks(points).map((i) => (
          <text
            key={i}
            x={x(i)}
            y={H - 6}
            // The line reaches the edges: the first and last labels align inward so they are not cut.
            textAnchor={i === points.length - 1 ? "end" : i === 0 ? "start" : "middle"}
            className="fill-muted-foreground text-[11px]"
          >
            {formatDayShort(points[i]!.key)}
          </text>
        ))}
      </svg>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Time per day, stacked by book
// ---------------------------------------------------------------------------------------------

/**
 * Categorical palette (dataviz reference, validated on this theme's card in light and dark: adjacent CVD ΔE ≥ 10,
 * normal-vision ΔE ≥ 20). Fixed order, never cycled: books past the last slot are "Altri", in neutral gray.
 * Some light hues are under 3:1 on the card: the legend names every book and the hover lists them (relief rule).
 */
const SERIES_VARS =
  "[--series-0:#257de0] [--series-1:#f47230] [--series-2:#00b894] [--series-3:#f2a600] [--series-4:#ee7fac] " +
  "[--series-5:#008a17] [--series-6:#6a4ce2] dark:[--series-0:#338ced] dark:[--series-1:#e76624] " +
  "dark:[--series-2:#00a888] dark:[--series-3:#d28e05] dark:[--series-4:#e24d8b] dark:[--series-5:#0aac23] " +
  "dark:[--series-6:#9887ef]";
const OTHER = "altri";
const seriesColor = (slot: number | undefined) =>
  slot === undefined ? "var(--muted-foreground)" : `var(--series-${slot})`;

/** A bar segment with only its top corners rounded (the data end). */
function topRoundedRect(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

function StackedBooksChart({
  days,
  books,
  dates,
}: {
  days: DayTotal[];
  books: ReadingStatsBook[];
  dates: string[];
}) {
  const [hover, setHover] = useState<number | null>(null);
  const slots = useMemo(() => bookSlots(books), [books]);
  const titles = useMemo(() => new Map(books.map((b) => [b.key, b.title])), [books]);
  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);

  // Per day: one segment per colored book (slot order, bottom up) and one "Altri" on top.
  const columns = dates.map((date) => {
    const day = byDate.get(date);
    const segments = new Map<string, number>();
    for (const b of day?.books ?? []) {
      const id = slots.has(b.key) ? b.key : OTHER;
      segments.set(id, (segments.get(id) ?? 0) + b.seconds);
    }
    const ordered = [...segments.entries()].sort(
      ([a], [b]) => (slots.get(a) ?? BOOK_SLOTS) - (slots.get(b) ?? BOOK_SLOTS),
    );
    return { date, total: day?.seconds ?? 0, segments: ordered, books: day?.books ?? [] };
  });
  // Legend: only the books read in the period, in slot order.
  const present = new Set(columns.flatMap((c) => c.segments.map(([id]) => id)));
  const legend = [...present].sort((a, b) => (slots.get(a) ?? BOOK_SLOTS) - (slots.get(b) ?? BOOK_SLOTS));

  const ticks = niceTicks(Math.max(0, ...columns.map((c) => c.total)));
  const top = ticks.at(-1)!;
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const slot = innerW / Math.max(1, columns.length);
  const gap = slot > 6 ? 2 : slot > 3 ? 1 : 0;
  const barW = Math.max(1, slot - gap);
  const y = (v: number) => PAD.top + innerH - (v / top) * innerH;
  const hovered = hover !== null ? columns[hover] : undefined;

  if (legend.length === 0) {
    return <p className="py-8 text-center text-sm text-muted-foreground">Nessuna lettura in questo periodo.</p>;
  }

  return (
    <div className={cn("flex flex-col gap-3", SERIES_VARS)}>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Legenda">
        {legend.map((id) => (
          <li key={id} className="flex min-w-0 items-center gap-1.5">
            <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: seriesColor(slots.get(id)) }} />
            <span className="max-w-[16rem] truncate">{id === OTHER ? "Altri libri" : titles.get(id)}</span>
          </li>
        ))}
      </ul>
      <div className="relative">
        {hovered && hovered.total > 0 ? (
          <Tooltip x={PAD.left + slot * (hover! + 0.5)}>
            <div className="font-medium">
              {formatDayLong(hovered.date)} · {formatDuration(hovered.total)}
            </div>
            <ul className="mt-1 flex flex-col gap-0.5">
              {hovered.books.map((b) => (
                <li key={b.key} className="flex items-center gap-1.5">
                  <span
                    className="size-2 shrink-0 rounded-[2px]"
                    style={{ background: seriesColor(slots.get(b.key)) }}
                  />
                  <span className="max-w-[14rem] truncate">{b.title}</span>
                  <span className="ml-auto pl-3 text-muted-foreground tabular-nums">{formatDuration(b.seconds)}</span>
                </li>
              ))}
            </ul>
          </Tooltip>
        ) : null}
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full"
          role="img"
          aria-label="Tempo di lettura al giorno, diviso per libro"
          onMouseLeave={() => setHover(null)}
        >
          <Axes ticks={ticks} y={y} />
          {columns.map((c, i) => {
            const x = PAD.left + slot * i + gap / 2;
            let base = 0;
            return (
              <g key={c.date} onMouseEnter={() => setHover(i)} opacity={hover === null || hover === i ? 1 : 0.55}>
                <rect x={PAD.left + slot * i} y={PAD.top} width={slot} height={innerH} fill="transparent" />
                {c.segments.map(([id, seconds], k) => {
                  const y0 = y(base);
                  base += seconds;
                  const y1 = y(base);
                  const h = Math.max(1, y0 - y1);
                  const isTop = k === c.segments.length - 1;
                  const fill = seriesColor(slots.get(id));
                  // 1 px card-colored stroke on each segment = a 2 px gap between neighbours.
                  return isTop ? (
                    <path
                      key={id}
                      d={topRoundedRect(x, y0 - h, barW, h, 3)}
                      fill={fill}
                      stroke="var(--card)"
                      strokeWidth={barW > 4 ? 1 : 0}
                    />
                  ) : (
                    <rect
                      key={id}
                      x={x}
                      y={y0 - h}
                      width={barW}
                      height={h}
                      fill={fill}
                      stroke="var(--card)"
                      strokeWidth={barW > 4 ? 1 : 0}
                    />
                  );
                })}
              </g>
            );
          })}
          {xTicks(columns).map((i) => (
            <text key={i} x={PAD.left + slot * (i + 0.5)} y={H - 6} textAnchor="middle" className="fill-muted-foreground text-[11px]">
              {formatDayShort(columns[i]!.date)}
            </text>
          ))}
        </svg>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Hours of the day
// ---------------------------------------------------------------------------------------------

function HoursChart({ hours }: { hours: number[] }) {
  const points = hours.map((value, h) => ({ key: String(h), value }));
  return (
    <ChartCard title="Tempo per ora del giorno">
      <BarChart
        points={points}
        label={(p) => `${p.key.padStart(2, "0")}:00–${String(Number(p.key) + 1).padStart(2, "0")}:00: ${formatDuration(p.value)}`}
        xLabel={(k) => `${k.padStart(2, "0")}`}
      />
    </ChartCard>
  );
}

// ---------------------------------------------------------------------------------------------
// Languages
// ---------------------------------------------------------------------------------------------

/** One labeled bar per language (few categories: names and values written out, one hue). */
function LanguageChart({ books }: { books: ReadingStatsBook[] }) {
  const rows = languageTotals(books);
  const total = Math.max(1, rows.reduce((s, r) => s + r.seconds, 0));
  const max = Math.max(1, ...rows.map((r) => r.seconds));
  return (
    <div className="rounded-xl border bg-card p-4">
      <h3 className="mb-3 text-sm font-medium text-muted-foreground">Tempo per lingua del libro</h3>
      <ul className="flex flex-col gap-4">
        {rows.map((row) => {
          const share = Math.round((row.seconds / total) * 100);
          const name = row.language ? formatLanguage(row.language) : "Lingua sconosciuta";
          return (
            <li key={row.language ?? "?"} className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-4 text-sm">
                <span className="font-medium">{name}</span>
                <span className="text-muted-foreground tabular-nums">
                  {formatDuration(row.seconds)} · {share}%
                </span>
              </div>
              <div
                className="h-2.5 rounded-full bg-muted"
                role="img"
                aria-label={`${name}: ${formatDuration(row.seconds)}, ${share}% del tempo`}
              >
                <div
                  className={cn("h-full rounded-full", row.language ? "bg-brand" : "bg-muted-foreground")}
                  style={{ width: `${Math.max(1, (row.seconds / max) * 100)}%` }}
                />
              </div>
              <p className="truncate text-xs text-muted-foreground" title={row.titles.join(" · ")}>
                {row.titles.length === 1 ? "1 libro" : `${row.titles.length} libri`} · {row.pages} pagine ·{" "}
                {row.titles.join(", ")}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Books
// ---------------------------------------------------------------------------------------------

function BooksTable({ books }: { books: ReadingStatsBook[] }) {
  const links = useBookLinks();
  const max = Math.max(1, ...books.map((b) => b.seconds));
  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-muted-foreground">
          <tr className="border-b">
            <th scope="col" className="px-4 py-2 font-medium">Libro</th>
            <th scope="col" className="px-4 py-2 font-medium">Tempo</th>
            <th scope="col" className="px-4 py-2 text-right font-medium">Pagine</th>
            <th scope="col" className="hidden px-4 py-2 text-right font-medium sm:table-cell">Giorni</th>
            <th scope="col" className="hidden px-4 py-2 text-right font-medium md:table-cell">Pag./ora</th>
            <th scope="col" className="hidden px-4 py-2 text-right font-medium sm:table-cell">Ultima lettura</th>
          </tr>
        </thead>
        <tbody>
          {books.map((b) => {
            const href = b.bookId ? links.get(b.bookId) : undefined;
            const speed = pagesPerHour(b);
            const progress = b.totalPages ? Math.min(100, Math.round((b.pages / b.totalPages) * 100)) : null;
            return (
              <tr key={b.key} className="border-b last:border-b-0">
                <td className="max-w-[18rem] px-4 py-2.5">
                  {href ? (
                    <Link to={href} className="font-medium underline decoration-border underline-offset-4 hover:decoration-foreground">
                      {b.title}
                    </Link>
                  ) : (
                    <span className="font-medium">{b.title}</span>
                  )}
                  {b.authors ? <div className="truncate text-xs text-muted-foreground">{b.authors}</div> : null}
                </td>
                <td className="min-w-[9rem] px-4 py-2.5">
                  <div className="tabular-nums">{formatDuration(b.seconds)}</div>
                  <div className="mt-1 h-1.5 rounded-full bg-muted" aria-hidden>
                    <div className="h-full rounded-full bg-brand" style={{ width: `${(b.seconds / max) * 100}%` }} />
                  </div>
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums">
                  {b.pages}
                  {b.totalPages ? <span className="text-muted-foreground"> / {b.totalPages}</span> : null}
                  {progress !== null ? <div className="text-xs text-muted-foreground">{progress}%</div> : null}
                </td>
                <td className="hidden px-4 py-2.5 text-right tabular-nums sm:table-cell">{b.days.length}</td>
                <td className="hidden px-4 py-2.5 text-right tabular-nums md:table-cell">{speed ?? "—"}</td>
                <td className="hidden px-4 py-2.5 text-right whitespace-nowrap text-muted-foreground sm:table-cell">
                  {b.lastReadAt ? formatDayShort(todayKey(new Date(b.lastReadAt))) : "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
