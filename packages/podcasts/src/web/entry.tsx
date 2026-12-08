/**
 * Feature-module entry, mounted by the shell under `PODCASTS_BASE`.
 *
 * The shell owns the document: global header/footer, `<main id="main">` and
 * the router (and its basename). This module contributes one route subtree.
 */
import { useEffect, useState } from "react";
import type { RouteObject } from "react-router";
import { Container } from "@ehub/ui";
import { Button } from "@ehub/ui/components/button";
import { ModuleLayout } from "@podcasts/components/site-layout";
import { EpisodeRoute } from "@podcasts/pages/episode";
import { HomePage } from "@podcasts/pages/home";
import { NotFoundPage } from "@podcasts/pages/not-found";
import { loadRemoteSiteData } from "@podcasts/data";
import { SiteDataProvider, type SiteData } from "@podcasts/site-data";

export { PODCASTS_BASE } from "@podcasts/lib/paths";
// Used by the shell's home page (the latest episodes).
export { EpisodeImage } from "@podcasts/components/episode-image";
export { loadRemoteSiteData } from "@podcasts/data";
export { formatCalendarDate, formatInstant } from "@podcasts/lib/format";
export { episodeImageCandidates } from "@podcasts/lib/images";
export { episodePath } from "@podcasts/lib/paths";

/** The catalog arrives from the API before the pages render. */
function RemotePodcastsLayout() {
  const [state, setState] = useState<SiteData | "error" | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    loadRemoteSiteData().then(
      (data) => active && setState(data),
      () => active && setState("error"),
    );
    return () => {
      active = false;
    };
  }, [attempt]);
  if (!state) {
    return (
      <p role="status" className="px-6 py-16 text-center text-muted-foreground">
        Caricamento del catalogo…
      </p>
    );
  }
  if (state === "error") {
    return (
      <Container className="py-16">
        <div className="mx-auto max-w-lg rounded-2xl border bg-card px-6 py-8 text-center">
          <div role="alert">
            <h1 className="font-serif text-2xl font-semibold">Catalogo non disponibile</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Non è stato possibile caricare gli episodi.
            </p>
          </div>
          <Button
            variant="outline"
            className="mt-4"
            onClick={() => {
              setState(null);
              setAttempt((previous) => previous + 1);
            }}
          >
            Riprova
          </Button>
        </div>
      </Container>
    );
  }
  return <PodcastsLayout data={state} />;
}

function PodcastsLayout({ data }: { data: SiteData }) {
  return (
    <SiteDataProvider data={data}>
      <ModuleLayout />
    </SiteDataProvider>
  );
}

/**
 * The module's routes, to be spread into the shell's router. `data` defaults
 * to the catalog fetched from the API; tests pass synthetic data.
 */
export function podcastsRoutes(data?: SiteData): RouteObject[] {
  return [
    {
      path: "podcasts",
      element: data ? <PodcastsLayout data={data} /> : <RemotePodcastsLayout />,
      children: [
        { index: true, element: <HomePage /> },
        { path: "episode/:slug", element: <EpisodeRoute /> },
        { path: "*", element: <NotFoundPage /> },
      ],
    },
  ];
}
