/** "In questa pagina": the sections of the book page, sticky on wide screens. */

export interface PageSection {
  /** DOM id of the section (or of its heading). */
  id: string;
  title: string;
  /** Number of things in it, shown next to the title. */
  count?: number;
}

function scrollToSection(id: string) {
  const target = document.getElementById(id);
  if (!target) return;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
  target.focus({ preventScroll: true });
}

export function PageNav({ sections }: { sections: readonly PageSection[] }) {
  if (sections.length === 0) return null;
  return (
    <nav
      aria-label="In questa pagina"
      className="mt-5 flex items-center gap-x-1.5 border-y border-border/80 bg-background/95 py-1.5 text-sm backdrop-blur lg:sticky lg:top-[var(--site-header-height,4rem)] lg:z-30"
    >
      {/* On phones the links alone: the label would cost a line (the nav is named for screen readers). */}
      <span aria-hidden className="hidden shrink-0 text-muted-foreground sm:inline">
        In questa pagina:
      </span>
      {/* The pills' padding hangs out on the left, so their text lines up with the page. */}
      <div className="-ml-2.5 flex min-w-0 flex-wrap gap-1 sm:ml-0">
        {sections.map((section) => (
          <a
            key={section.id}
            href={`#${section.id}`}
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              scrollToSection(section.id);
            }}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-full px-2.5 py-1 font-medium text-brand outline-none transition-colors hover:bg-brand-soft focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            {section.title}
            {section.count ? (
              <span className="text-xs font-normal text-muted-foreground tabular-nums">{section.count}</span>
            ) : null}
          </a>
        ))}
      </div>
    </nav>
  );
}
