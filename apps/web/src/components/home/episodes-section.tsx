import { Headphones } from "lucide-react";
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
import { cn } from "@ehub/ui";
import { Skeleton } from "@ehub/ui/components/skeleton";
import { HomeSection, ROW_GROUP, ROW_LINK, SectionEmpty, SectionError } from "./home-section";

const LIMIT = 4;
const ITEM = "grid grid-cols-[4.75rem_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[6rem_minmax(0,1fr)]";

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

export function EpisodesSection({ canEdit }: { canEdit: boolean }) {
  const { catalog, failed, retry } = useCatalog();
  const loading = !catalog && !failed;
  // The catalog is already newest first (by date added).
  const latest = catalog?.episodes.slice(0, LIMIT) ?? [];

  return (
    <HomeSection
      title="Ultimi episodi"
      icon={Headphones}
      action={latest.length > 0 ? { href: "/podcasts", label: "Tutti gli episodi" } : undefined}
      module="podcasts"
      busy={loading}
    >
      {loading ? (
        <div className={ROW_GROUP} aria-hidden>
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className={cn(ITEM, "px-4 py-3")}>
              <Skeleton className="aspect-video w-full rounded-md" />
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
        <SectionEmpty action={{ href: "/podcasts", label: "Apri Podcast" }}>
          {canEdit ? "Per aggiungere il primo episodio, ti basta il suo link." : "Ancora nessun episodio in questa raccolta."}
        </SectionEmpty>
      ) : (
        <ul className={ROW_GROUP}>
          {latest.map((episode) => {
            const show = catalog?.showsBySlug.get(episode.show);
            return (
              <li key={episode.slug} className="min-w-0">
                <Link to={episodePath(episode.slug)} className={cn(ROW_LINK, ITEM)}>
                  <EpisodeImage
                    candidates={episodeImageCandidates(episode, show, "list")}
                    alt=""
                    className="rounded-md ring-1 ring-foreground/5"
                  />
                  <div className="min-w-0">
                    <h3 className="line-clamp-2 text-left text-base leading-snug font-medium wrap-anywhere group-hover:text-brand">
                      {episode.title}
                    </h3>
                    <p className="line-clamp-1 text-sm text-muted-foreground">{show?.name ?? episode.show}</p>
                    <time dateTime={episode.publishedAt ?? episode.addedAt} className="block text-xs text-muted-foreground">
                      {episode.publishedAt
                        ? formatCalendarDate(episode.publishedAt)
                        : `Aggiunto il ${formatInstant(episode.addedAt)}`}
                    </time>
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
