import { Compass } from "lucide-react";
import { Link } from "react-router";
import { explorationHref, exploreStore, useExplorations, useExploreMeta } from "@ehub/explore";
import { Skeleton } from "@ehub/ui/components/skeleton";
import { HomeSection, ROW_GROUP, ROW_LINK, SectionEmpty, SectionError } from "./home-section";
import { openExplorations } from "./select";

export function ExplorationsSection({ canEdit }: { canEdit: boolean }) {
  const explorations = useExplorations();
  const { status } = useExploreMeta();
  const open = openExplorations(explorations);
  const loading = status === "loading" && explorations.length === 0;

  return (
    <HomeSection
      title="Esplorazioni aperte"
      icon={Compass}
      action={open.length > 0 ? { href: "/explore", label: "Vai a Esplorazioni" } : undefined}
      module="library"
      busy={loading}
    >
      {loading ? (
        <div className={ROW_GROUP} aria-hidden>
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="space-y-2.5 px-4 py-3">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-1/4" />
            </div>
          ))}
        </div>
      ) : status === "error" && explorations.length === 0 ? (
        <SectionError onRetry={() => void exploreStore.reload()}>Non riesco a caricare le esplorazioni.</SectionError>
      ) : open.length === 0 ? (
        <SectionEmpty
          action={explorations.length > 0
            ? { href: "/explore?status=closed", label: "Vedi le esplorazioni concluse" }
            : canEdit
              ? { href: "/explore/new", label: "Nuova esplorazione" }
              : { href: "/explore", label: "Vai a Esplorazioni" }}
        >
          Nessuna esplorazione aperta.
        </SectionEmpty>
      ) : (
        <ul className={ROW_GROUP}>
          {open.map((exploration) => (
            <li key={exploration.id}>
              <Link to={explorationHref(exploration.id)} className={ROW_LINK}>
                <h3 className="line-clamp-2 text-left text-base leading-snug font-medium wrap-anywhere group-hover:text-brand">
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
