// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Conversation } from "@core/schema";
import { podcastsRoutes } from "@podcasts/entry";
import type { SiteData } from "@podcasts/site-data";
import { makeEpisode, makeShow, makeSiteData } from "@podcasts/testing/fixtures";

beforeEach(() => {
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
});
afterEach(cleanup);

const shows = [
  makeShow({ slug: "alpha", name: "Alpha Show" }),
  makeShow({ slug: "beta", name: "Beta Pod" }),
];
const episodes = [
  makeEpisode({
    slug: "alpha-sleep",
    title: "Master Your Sleep",
    show: "alpha",
    guests: ["Matt Walker", "Alex Rossi"],
    guestDescriptions: { "Matt Walker": "Ricercatore che studia il sonno." },
    youtubeId: "abcdefghijk",
    transcriptSource: "lex-official",
    transcriptTimebase: "youtube",
    publishedAt: "2024-11-11",
    tags: ["sleep", "light"],
    summary: ["Light in the morning.", "No caffeine late."],
    notes: "## Light\n\nSee [01:02:03].",
    addedAt: "2026-03-01T10:00:00.000Z",
  }),
  makeEpisode({
    slug: "beta-ai",
    title: "Scaling Laws",
    show: "beta",
    tags: ["ai"],
    summary: ["Compute keeps paying off."],
    addedAt: "2026-04-01T10:00:00.000Z",
  }),
];
const conversations: Record<string, Conversation[]> = {
  "alpha-sleep": [
    {
      date: "2026-03-02T00:00:00.000Z",
      agent: "claude.ai",
      markdown: "**Me:** what about [00:10]?",
    },
  ],
};

/** Renders the module at `/podcasts<path>`; `path` is relative to the module. */
function renderAt(path: string, data: SiteData = makeSiteData(shows, episodes, conversations)) {
  const [route] = podcastsRoutes(data);
  // Shows the current location next to the module (the router's view of the URL).
  const router = createMemoryRouter(
    [
      {
        ...route!,
        element: (
          <>
            <LocationOutput />
            {route!.element}
          </>
        ),
      },
    ],
    { initialEntries: [`/podcasts${path}`] },
  );
  return render(<RouterProvider router={router} />);
}

function LocationOutput() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname + location.search}</output>;
}

const rowTitles = () =>
  screen.queryAllByRole("article").map((row) => within(row).getByRole("heading").textContent);

describe("home", () => {
  it("lists episodes newest first with their details", async () => {
    renderAt("/");
    expect(rowTitles()).toEqual(["Scaling Laws", "Master Your Sleep"]);
    const row = screen.getAllByRole("article")[1]!;
    expect(within(row).getByRole("link", { name: "Master Your Sleep" })).toHaveAttribute(
      "href",
      "/podcasts/episode/alpha-sleep/",
    );
    expect(row).toHaveTextContent("Matt Walker");
    expect(row).toHaveTextContent("Alpha Show");
    expect(row).toHaveTextContent("11 nov 2024");
    expect(row).toHaveTextContent("Light in the morning.");
    expect(row.querySelector("img")).toHaveAttribute(
      "src",
      "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg",
    );
    expect(
      await screen.findByRole("button", { name: "Aggiungi podcast" }, { timeout: 4_000 }),
    ).toBeVisible();
  });

  it("heads each group with the month the episodes were added, and titles the tab", () => {
    renderAt("/");
    expect(
      screen.getAllByRole("heading", { level: 2, name: /^Aggiunti/ }).map((h) => h.textContent),
    ).toEqual(["Aggiunti ad aprile 2026· 1 episodio", "Aggiunti a marzo 2026· 1 episodio"]);
    expect(document.title).toBe("Podcast · e-hub");
  });

  it('offers the "Filtri" button only when the filter column is hidden', () => {
    renderAt("/");
    expect(screen.queryByRole("button", { name: "Filtri" })).toBeNull();
    cleanup();
    window.localStorage.setItem("ehub:side-panel", "collapsed");
    try {
      renderAt("/");
      expect(screen.getAllByRole("button", { name: "Filtri" })).toHaveLength(1);
    } finally {
      window.localStorage.removeItem("ehub:side-panel");
    }
  });

  it("applies filters from the URL and offers to clear them", () => {
    renderAt("/?tag=sleep");
    expect(rowTitles()).toEqual(["Master Your Sleep"]);
    expect(screen.getByText("1 episodio su 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Azzera filtri" }));
    expect(rowTitles()).toEqual(["Scaling Laws", "Master Your Sleep"]);
    expect(screen.getByTestId("location")).toHaveTextContent(/^\/podcasts\/$/);
  });

  it("filters by publication month and clears it", () => {
    renderAt("/?month=2024-11");
    expect(rowTitles()).toEqual(["Master Your Sleep"]);
    fireEvent.click(screen.getByRole("button", { name: "Azzera filtri" }));
    expect(rowTitles()).toEqual(["Scaling Laws", "Master Your Sleep"]);
    expect(screen.getByTestId("location")).toHaveTextContent(/^\/podcasts\/$/);
  });

  it("searches as you type and keeps the query in the URL", () => {
    renderAt("/");
    fireEvent.change(screen.getByRole("searchbox", { name: "Cerca negli episodi" }), {
      target: { value: "scal" },
    });
    expect(rowTitles()).toEqual(["Scaling Laws"]);
    expect(screen.getByTestId("location")).toHaveTextContent("/podcasts/?q=scal");
  });

  it("toggles a tag filter from a row", () => {
    renderAt("/");
    fireEvent.click(screen.getAllByRole("button", { name: "ai" })[0]!);
    expect(screen.getByTestId("location")).toHaveTextContent("/podcasts/?tag=ai");
    expect(rowTitles()).toEqual(["Scaling Laws"]);
  });

  it("shows an empty state when nothing matches", () => {
    renderAt("/?q=zzzzzz");
    expect(rowTitles()).toEqual([]);
    expect(screen.getByRole("heading", { name: "Nessun episodio trovato" })).toBeInTheDocument();
  });

  it("invites to add the first episode when the catalog is empty (dev)", () => {
    renderAt("/", makeSiteData(shows, []));
    expect(screen.getByRole("heading", { name: "Aggiungi il primo episodio" })).toBeInTheDocument();
    expect(screen.queryByRole("searchbox")).toBeNull();
  });
});

describe("episode page", () => {
  it("shows metadata, summary and notes with timestamp links", async () => {
    renderAt("/episode/alpha-sleep/");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Master Your Sleep");
    expect(screen.getByRole("link", { name: /Guarda su YouTube/ })).toHaveAttribute(
      "href",
      "https://www.youtube.com/watch?v=abcdefghijk",
    );
    expect(screen.getByRole("link", { name: /Episodio originale/ })).toHaveAttribute(
      "href",
      "https://example.com/alpha-sleep",
    );
    const episodeLinks = within(screen.getByRole("article")).getAllByRole("link");
    expect(
      episodeLinks.filter(
        (link) => link.getAttribute("href") === "https://www.youtube.com/watch?v=abcdefghijk",
      ),
    ).toHaveLength(1);
    expect(
      episodeLinks.filter(
        (link) => link.getAttribute("href") === "https://example.com/alpha-sleep",
      ),
    ).toHaveLength(1);
    const index = screen.getByRole("navigation", { name: "In questa pagina" });
    expect(within(index).getByRole("link", { name: "In breve" })).toHaveAttribute(
      "href",
      "#in-breve",
    );
    expect(within(index).getByRole("link", { name: "Appunti" })).toHaveAttribute(
      "href",
      "#appunti",
    );
    expect(screen.getByRole("link", { name: "Matt Walker" })).toHaveAttribute(
      "href",
      "/podcasts/?q=Matt+Walker",
    );
    expect(screen.getByRole("link", { name: "sleep" })).toHaveAttribute(
      "href",
      "/podcasts/?tag=sleep",
    );
    expect(screen.getByText("Light in the morning.")).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "[01:02:03]" })).toHaveAttribute(
      "href",
      "https://www.youtube.com/watch?v=abcdefghijk&t=3723s",
    );
    expect(document.title).toBe("Master Your Sleep · e-hub");
  });

  it('keeps edit and remove in the "…" menu, with remove set apart', async () => {
    renderAt("/episode/alpha-sleep/");
    const actions = screen.getByRole("group", { name: /Azioni per l.episodio/ });
    expect(await within(actions).findByRole("button", { name: "Trascrizione" })).toBeVisible();
    expect(within(actions).queryByRole("button", { name: /Modifica|Rimuovi/ })).toBeNull();

    fireEvent.keyDown(within(actions).getByRole("button", { name: "Altre azioni" }), {
      key: "Enter",
    });
    const menu = await screen.findByRole("menu");
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["Modifica", "Rimuovi episodio"]);
    expect(within(menu).getByRole("separator")).toBeInTheDocument();

    fireEvent.click(within(menu).getByRole("menuitem", { name: "Rimuovi episodio" }));
    const confirm = await screen.findByRole("alertdialog", { name: "Rimuovere l'episodio?" });
    fireEvent.click(within(confirm).getByRole("button", { name: "Annulla" }));
    await waitFor(() => expect(confirm).not.toBeInTheDocument());
    await waitFor(() =>
      expect(within(actions).getByRole("button", { name: "Altre azioni" })).toHaveFocus(),
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Master Your Sleep");
  });

  it("opens and closes the guest dialog, with a description where available", async () => {
    renderAt("/episode/alpha-sleep/");
    const trigger = screen.getByRole("button", { name: /Ospiti dell.episodio/ });
    fireEvent.click(trigger);
    const dialog = screen.getByRole("dialog", { name: /Ospiti dell.episodio/ });
    expect(within(dialog).getByText("Ricercatore che studia il sonno.")).toBeVisible();
    expect(within(dialog).getByText("Alex Rossi")).toBeVisible();
    expect(within(dialog).getByText("Una presentazione non è ancora disponibile.")).toBeVisible();
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it("omits the guest dialog when the episode has no guests", () => {
    renderAt("/episode/beta-ai/");
    expect(screen.queryByRole("button", { name: /Ospiti dell.episodio/ })).toBeNull();
  });

  it("loads conversations only when the section is opened", async () => {
    const load = vi.fn(async (slug: string) => conversations[slug] ?? []);
    renderAt("/episode/alpha-sleep/", makeSiteData(shows, episodes, conversations, load));
    expect(load).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Conversazioni/ }));
    expect(load).toHaveBeenCalledWith("alpha-sleep");
    expect(await screen.findByText("claude.ai")).toBeInTheDocument();
    expect(screen.getByText("2 marzo 2026")).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "[00:10]" })).toHaveAttribute(
      "href",
      "https://www.youtube.com/watch?v=abcdefghijk&t=10s",
    );
    // Closing and reopening does not fetch again.
    fireEvent.click(screen.getByRole("button", { name: /Conversazioni/ }));
    fireEvent.click(screen.getByRole("button", { name: /Conversazioni/ }));
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("reports a failed conversations load and retries", async () => {
    const load = vi
      .fn<(slug: string) => Promise<Conversation[]>>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(conversations["alpha-sleep"]!);
    vi.spyOn(console, "error").mockImplementation(() => {});
    renderAt("/episode/alpha-sleep/", makeSiteData(shows, episodes, conversations, load));
    fireEvent.click(screen.getByRole("button", { name: /Conversazioni/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Riprova/ }));
    expect(await screen.findByText("claude.ai")).toBeInTheDocument();
  });

  it("without YouTube, links the original episode and shows the empty-notes message", () => {
    renderAt("/episode/beta-ai/");
    expect(screen.queryByRole("link", { name: /YouTube/ })).toBeNull();
    expect(screen.getByRole("link", { name: /Episodio originale/ })).toBeInTheDocument();
    expect(screen.getByText("Compute keeps paying off.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /Appunti/ })).toBeNull();
    expect(screen.queryByRole("link", { name: "Appunti" })).toBeNull();
  });

  it("unknown episodes and unknown paths render the not-found page", () => {
    renderAt("/episode/nope/");
    expect(screen.getByRole("heading", { name: "Episodio non trovato" })).toBeInTheDocument();
    cleanup();
    renderAt("/some/where");
    expect(screen.getByRole("heading", { name: "Pagina non trovata" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Torna agli episodi/ })).toHaveAttribute(
      "href",
      "/podcasts",
    );
  });
});
