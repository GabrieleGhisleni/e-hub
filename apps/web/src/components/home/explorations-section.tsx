import { Link } from "react-router";
import { explorationHref, exploreStore, useExplorations, useExploreMeta } from "@ehub/explore";
import { cn } from "@ehub/ui";
import { Skeleton } from "@ehub/ui/components/skeleton";
import { CARD, HomeSection, SectionEmpty, SectionError } from "./home-section";
import { openExplorations } from "./select";

export function ExplorationsSection() {
  const explorations = useExplorations();
  const { status } = useExploreMeta();
  const open = openExplorations(explorations);
  const loading = status === "loading" && explorations.length === 0;

  return (
    <HomeSection title="Esplorazioni aperte" allHref="/explore" module="library" busy={loading}>
      {loading ? (
        <div className="space-y-3" aria-hidden>
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="space-y-2.5 rounded-xl border bg-card p-4">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-1/4" />
            </div>
          ))}
        </div>
      ) : status === "error" && explorations.length === 0 ? (
        <SectionError onRetry={() => void exploreStore.reload()}>Non riesco a caricare le esplorazioni.</SectionError>
      ) : open.length === 0 ? (
        <SectionEmpty>Nessuna esplorazione aperta. Si parte da una domanda e da qualche libro da confrontare.</SectionEmpty>
      ) : (
        <ul className="space-y-3">
          {open.map((exploration) => (
            <li key={exploration.id}>
              <Link to={explorationHref(exploration.id)} className={cn(CARD, "group block p-4")}>
                <h3 className="line-clamp-2 text-base leading-snug font-medium group-hover:text-brand">
                  {exploration.title}
                </h3>
                <p className="mt-1 line-clamp-2 font-serif text-[0.9375rem] leading-snug text-foreground/75 italic">
                  {exploration.question}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {exploration.sources.length === 1 ? "1 fonte" : `${exploration.sources.length} fonti`}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </HomeSection>
  );
}
