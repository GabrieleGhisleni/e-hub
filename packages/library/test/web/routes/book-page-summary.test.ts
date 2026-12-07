import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router";
import { describe, expect, it, vi } from "vitest";
import type { BookDetail, SiteIndex } from "@shared/schema.ts";

// Admin code is not part of this test: the book page only reads the flag.
vi.hoisted(() => {
  (globalThis as { __ELIB_ADMIN__?: boolean }).__ELIB_ADMIN__ = false;
});

const detail = { value: null as BookDetail | null };
const index = { value: null as SiteIndex | null };

// The page reads its data from the site-data store (fetch + effects): serve it from the test instead.
vi.mock("@library/data/site-data.ts", () => ({
  useBookDetail: () => {
    const data = detail.value ?? undefined;
    return {
      state: data ? { status: "ready", data, refreshing: false } : { status: "loading" },
      data,
      retry: () => undefined,
    };
  },
  useSiteIndex: () => {
    const data = index.value ?? undefined;
    return {
      state: data ? { status: "ready", data, refreshing: false } : { status: "loading" },
      data,
      retry: () => undefined,
    };
  },
  findCard: (idx: SiteIndex | undefined, id: string) => idx?.books.find((b) => b.id === id),
  topicLabel: (idx: SiteIndex, topic: string) =>
    idx.topics.find((t) => t.id === topic)?.label ?? topic,
  prefetchBook: () => undefined,
}));

const { BookPage } = await import("@library/routes/book-page.tsx");
const { createMemoryNotesStore, setNotesStore } = await import("@ehub/notes");

const ID = "eec5cpre";
const SLUG = "libro-di-prova";

function baseBook(extra: Partial<BookDetail> = {}): BookDetail {
  return {
    id: ID,
    slug: SLUG,
    title: "Libro di prova",
    authors: ["Autore Uno"],
    topic: "unsorted",
    status: "read",
    tags: [],
    coverUrl: null,
    notesHtml: null,
    recallHtml: null,
    studyHtml: null,
    summary: null,
    ...extra,
  } as BookDetail;
}

const idx: SiteIndex = {
  topics: [{ id: "unsorted", label: "Da smistare" }],
  books: [
    {
      id: ID,
      slug: SLUG,
      title: "Libro di prova",
      authors: ["Autore Uno"],
      topic: "unsorted",
      status: "read",
      tags: [],
      coverUrl: null,
    },
  ],
};

function render(book: BookDetail): string {
  detail.value = book;
  index.value = idx;
  return renderToStaticMarkup(
    createElement(
      MemoryRouter,
      { initialEntries: [`/book/${ID}/${SLUG}`] },
      createElement(
        Routes,
        null,
        createElement(Route, { path: "/book/:id/:slug", element: createElement(BookPage) }),
      ),
    ),
  );
}

describe("book page: Sintesi section", () => {
  const summary = {
    language: "it",
    model: "smart",
    generatedAt: "2026-11-12T10:00:00.000Z",
    book: "Primo paragrafo della sintesi.\n\nSecondo paragrafo del libro.",
    chapters: [
      { n: 1, title: "Introduzione", summary: "Riassunto dell'introduzione." },
      { n: 2, title: "Copertina", summary: null },
      { n: 3, title: "Il metodo", summary: "Riassunto del metodo." },
    ],
  };

  it("renders the book summary, the summarized chapters and the footer line", () => {
    const html = render(baseBook({ summary }));

    expect(html).toContain('id="sintesi"');
    expect(html).toContain("Primo paragrafo della sintesi.");
    expect(html).toContain("Secondo paragrafo del libro.");
    expect(html).toContain("Introduzione");
    expect(html).toContain("Riassunto dell&#x27;introduzione.");
    expect(html).toContain("Il metodo");
    expect(html).toContain("Sintesi generata da smart il 12 novembre 2026</p>");
  });

  it("hides chapters without a summary", () => {
    const html = render(baseBook({ summary }));
    expect(html).not.toContain(">Copertina<");
    expect(html).toContain(">Introduzione<");
  });

  it("lists the section in the in-page navigation, before the other sections", () => {
    const html = render(
      baseBook({ summary, notesHtml: "<p>Appunto qui.</p>", studyHtml: "<p>Studio.</p>" }),
    );
    const nav = html.slice(html.indexOf('aria-label="In questa pagina"'));
    const sintesiAt = nav.indexOf('href="#sintesi"');
    expect(sintesiAt).toBeGreaterThan(-1);
    expect(sintesiAt).toBeLessThan(nav.indexOf('href="#appunti"'));
    expect(nav.indexOf('href="#appunti"')).toBeLessThan(nav.indexOf('href="#studio"'));
    // "Appunti" comes right under the cover and summary.
    expect(html.indexOf('id="sintesi"')).toBeLessThan(html.indexOf("Appunto qui."));
  });

  it("uses a native collapsible per chapter, closed by default", () => {
    const html = render(baseBook({ summary }));
    const details = html.match(/<details[^>]*>/g) ?? [];
    expect(details).toHaveLength(2);
    for (const tag of details) expect(tag).not.toContain("open");
    // Two chapters: no expand-all toggle.
    expect(html).not.toContain("Espandi tutto");
  });

  it("keeps the expand-all toggle hidden while the chapters box is folded (default)", () => {
    const many = {
      ...summary,
      chapters: [1, 2, 3, 4].map((n) => ({ n, title: `Capitolo ${n}`, summary: `Testo ${n}.` })),
    };
    const html = render(baseBook({ summary: many }));
    expect(html).not.toContain("Espandi tutto");
    expect(html).toContain("Capitolo 4");
  });

  it("adds the language when it is not Italian", () => {
    const html = render(baseBook({ summary: { ...summary, language: "en" } }));
    expect(html).toContain("Sintesi generata da smart il 12 novembre 2026 in Inglese</p>");
  });

  it("renders no section when the book has no summary", () => {
    const html = render(baseBook({ summary: null, notesHtml: "<p>Appunto.</p>" }));
    expect(html).not.toContain('id="sintesi"');
    expect(html).not.toContain("Sintesi generata");
    expect(html).not.toContain('href="#sintesi"');
    expect(html).toContain("Appunto.");
  });
});

describe("book page: layout, chapters and highlights", () => {
  const summary = {
    language: "it",
    model: "smart",
    generatedAt: "2026-11-12T10:00:00.000Z",
    book: "Sintesi del libro.",
    chapters: [{ n: 1, title: "Introduzione", summary: "Riassunto." }],
  };
  const highlights = [
    { text: "Primo passo.", chapter: "I", page: 15 },
    { text: "Secondo passo.", chapter: "I", page: 16, note: "Da rileggere" },
    { text: "Terzo passo.", chapter: "II", page: 21 },
  ];

  it("puts chapters and highlights in boxes after the summary, in the navigation order", () => {
    const html = render(baseBook({ summary, highlights }));
    const at = (needle: string) => html.indexOf(needle);
    expect(at('id="sintesi"')).toBeLessThan(at('id="capitoli"'));
    expect(at('id="capitoli"')).toBeLessThan(at('id="sottolineature"'));
    const nav = html.slice(at('aria-label="In questa pagina"'));
    expect(nav.indexOf('href="#capitoli"')).toBeLessThan(nav.indexOf('href="#sottolineature"'));
    expect(html).toMatch(/aria-expanded="false"[^>]*>.*Capitoli/);
  });

  it("shows the highlights grouped by chapter, in order, with page and note", () => {
    const html = render(baseBook({ highlights }));
    expect(html.indexOf("Primo passo.")).toBeLessThan(html.indexOf("Terzo passo."));
    expect(html.match(/aria-label="Capitolo I"/g)).toHaveLength(1);
    expect(html).toContain('aria-label="Capitolo II"');
    expect(html).toMatch(/<h3[^>]*>Capitolo II</);
    expect(html).toContain("p. 16");
    expect(html).toContain("Da rileggere");
  });

  it("renders no highlights box when there are none", () => {
    const html = render(baseBook({ summary }));
    expect(html).not.toContain('id="sottolineature"');
  });

  it("folds the publisher description under the summary, and shows it in full without one", () => {
    const withSummary = render(baseBook({ summary, description: "Testo dell'editore." }));
    expect(withSummary).toContain("Descrizione dell&#x27;editore");
    const without = render(baseBook({ description: "Testo dell'editore." }));
    expect(without).toContain('id="descrizione"');
    expect(without).not.toContain("Descrizione dell&#x27;editore");
  });
});

describe("book page: header, status and navigation", () => {
  const note = {
    id: "11111111-1111-4111-8111-111111111111",
    item: { module: "library" as const, id: ID, title: "Libro di prova", href: `/library/book/${ID}/${SLUG}` },
    body: "Una mia nota.",
    pinned: false,
    createdAt: "2026-11-20T10:00:00.000Z",
    updatedAt: "2026-11-20T10:00:00.000Z",
  };

  it("puts the navigation under the header, with my notes and their count", () => {
    setNotesStore(createMemoryNotesStore([note]));
    const html = render(baseBook({ notesHtml: "<p>Appunto.</p>" }));
    const navAt = html.indexOf('aria-label="In questa pagina"');
    expect(navAt).toBeGreaterThan(html.indexOf("<h1"));
    expect(navAt).toBeLessThan(html.indexOf(">Scheda"));
    const nav = html.slice(navAt, html.indexOf("</nav>", navAt));
    expect(nav).toContain('href="#le-mie-note"');
    expect(nav).toMatch(/Le mie note<span[^>]*>1<\/span>/);
    expect(nav.indexOf('href="#appunti"')).toBeLessThan(nav.indexOf('href="#le-mie-note"'));
    setNotesStore(createMemoryNotesStore());
  });

  it("keeps the status static for who cannot edit, and links back to the libreria", () => {
    const html = render(baseBook({ status: "reading" }));
    expect(html).toContain("In lettura");
    expect(html).not.toContain("Stato di lettura");
    expect(html).toContain("Torna alla libreria");
  });
});
