import { useEffect, useState } from "react";
import { Link } from "react-router";
import {
  EpisodeImage,
  episodeImageCandidates,
  episodePath,
  formatCalendarDate,
  formatInstant,
  loadRemoteSiteData,
} from "@ehub/podcasts/web";
import { Skeleton } from "@ehub/ui/components/skeleton";
import { HomeSection, SectionEmpty, SectionError } from "./home-section";

const LIMIT = 4;
/** A row (thumbnail + text) on phones, a tile from `sm` up. */
const GRID = "grid gap-4 sm:grid-cols-2 lg:grid-cols-4";
const ITEM = "grid grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-3 sm:flex sm:flex-col sm:items-stretch";

type Catalog = Awaited<ReturnType<typeof loadRemoteSiteData>>["catalog"];

/** The last catalog read: coming back to the home shows it at once while it is read again. */
let lastCatalog: Catalog | null = null;

function useCatalog() {
  const [catalog, setCatalog] = useState(lastCatalog);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setFailed(false);
    loadRemoteSiteData().then(
      (data) => {
        lastCatalog = data.catalog;
        if (active) setCatalog(data.catalog);
      },
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [attempt]);
  return { catalog, failed: failed && !catalog, retry: () => setAttempt((n) => n + 1) };
}

export function EpisodesSection() {
  const { catalog, failed, retry } = useCatalog();
  const loading = !catalog && !failed;
  // The catalog is already newest first (by date added).
  const latest = catalog?.episodes.slice(0, LIMIT) ?? [];

  return (
    <HomeSection title="Ultimi episodi" allHref="/podcasts" module="podcasts" busy={loading}>
      {loading ? (
        <div className={GRID} aria-hidden>
          {Array.from({ length: LIMIT }, (_, i) => (
            <div key={i} className={ITEM}>
              <Skeleton className="aspect-video w-full rounded-lg" />
              <div className="space-y-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : failed ? (
        <SectionError onRetry={retry}>Non riesco a caricare gli episodi.</SectionError>
      ) : latest.length === 0 ? (
        <SectionEmpty>Ancora nessun episodio: quelli aggiunti compariranno qui.</SectionEmpty>
      ) : (
        <ul className={GRID}>
          {latest.map((episode) => {
            const show = catalog?.showsBySlug.get(episode.show);
            return (
              <li key={episode.slug} className="min-w-0">
                <Link to={episodePath(episode.slug)} className={`group rounded-lg ${ITEM}`}>
                  <EpisodeImage
                    candidates={episodeImageCandidates(episode, show, "list")}
                    alt=""
                    className="rounded-lg ring-1 ring-foreground/5"
                  />
                  <div className="min-w-0">
                    <h3 className="line-clamp-3 text-base leading-snug font-medium group-hover:text-brand sm:line-clamp-2">
                      {episode.title}
                    </h3>
                    <p className="mt-1 line-clamp-1 text-sm text-muted-foreground">{show?.name ?? episode.show}</p>
                    <p className="text-xs text-muted-foreground">
                      {episode.publishedAt
                        ? formatCalendarDate(episode.publishedAt)
                        : `aggiunto ${formatInstant(episode.addedAt)}`}
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </HomeSection>
  );
}
