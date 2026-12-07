/**
 * "Sottolineature": the passages highlighted on the Kobo (pulled by `elib sync`), in the order of the book, grouped by
 * chapter. Each passage is a quote with its page; the comment typed on the Kobo, when there is one, sits under it.
 */
import { MessageSquareTextIcon } from "lucide-react";
import type { PublicHighlight } from "@shared/schema";
import { CollapsibleBox } from "./collapsible-box";

export const HIGHLIGHTS_SECTION_ID = "sottolineature";
export const HIGHLIGHTS_SECTION_TITLE = "Sottolineature";

interface ChapterGroup {
  chapter: string | undefined;
  items: PublicHighlight[];
}

/** Consecutive highlights of the same chapter, in the given (reading) order. */
export function groupByChapter(highlights: readonly PublicHighlight[]): ChapterGroup[] {
  const groups: ChapterGroup[] = [];
  for (const highlight of highlights) {
    const last = groups.at(-1);
    if (last && last.chapter === highlight.chapter) last.items.push(highlight);
    else groups.push({ chapter: highlight.chapter, items: [highlight] });
  }
  return groups;
}

/** A label that is only a number: arabic, or roman up to 99 (uppercase, so words like "mix" are left alone). */
const BARE_NUMBER = /^(?:\d+|(?=[IVXL])(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3}))\.?$/;

/**
 * Heading of a group of highlights. The e-reader often gives just "II": then the chapter title that starts with that
 * number ("II. Il tempo", from the summary) when there is one, else "Capitolo II". Other labels are titles already.
 */
export function chapterHeading(label: string, chapterTitles: readonly string[] = []): string {
  const trimmed = label.trim();
  if (!BARE_NUMBER.test(trimmed)) return trimmed;
  const number = trimmed.replace(/\.$/, "");
  // After a roman number only punctuation counts: "I tempi" is a title that starts with an article.
  const separator = /^\d/.test(number) ? String.raw`(?:\s*[.:)\-–—]|\s)` : String.raw`\s*[.:)\-–—]`;
  const titled = new RegExp(String.raw`^${number}${separator}\s*\p{L}`, "u");
  return chapterTitles.find((title) => titled.test(title.trim()))?.trim() ?? `Capitolo ${number}`;
}

export function BookHighlightsSection({
  highlights,
  chapterTitles,
}: {
  highlights: readonly PublicHighlight[];
  /** Chapter titles of the book (from its summary), to name the groups the e-reader only numbers. */
  chapterTitles?: readonly string[];
}) {
  if (highlights.length === 0) return null;
  const groups = groupByChapter(highlights);
  return (
    <CollapsibleBox
      id={HIGHLIGHTS_SECTION_ID}
      title={HIGHLIGHTS_SECTION_TITLE}
      count={highlights.length}
      defaultOpen={false}
    >
      <div className="flex flex-col gap-8 pt-5">
        {groups.map((group, g) => {
          const heading = group.chapter ? chapterHeading(group.chapter, chapterTitles) : undefined;
          return (
          <section key={g} aria-label={heading ?? "Senza capitolo"}>
            {heading ? (
              <h3 className="flex items-center gap-3 text-xl font-semibold tracking-tight">
                {heading}
                <span aria-hidden className="h-px min-w-6 flex-1 bg-border" />
              </h3>
            ) : null}
            <ol className="mt-3 flex max-w-2xl flex-col gap-3">
              {group.items.map((h, i) => (
                <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4">
                  <figure className="min-w-0 border-l-2 border-brand/50 pl-4">
                    <blockquote className="font-serif whitespace-pre-line wrap-break-word text-[1.0625rem] leading-relaxed text-foreground/90 sm:text-lg">
                      {h.text}
                    </blockquote>
                    {h.note ? (
                      <figcaption className="mt-2 flex gap-2 rounded-lg bg-brand-soft/60 px-3 py-2 text-sm leading-relaxed text-foreground">
                        <MessageSquareTextIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" />
                        <span className="min-w-0 whitespace-pre-wrap wrap-break-word">{h.note}</span>
                      </figcaption>
                    ) : null}
                  </figure>
                  {h.page ? (
                    <span
                      className="pt-1 text-xs text-muted-foreground tabular-nums"
                      title="Pagina sul Kobo (cambia con carattere e impaginazione)"
                    >
                      p. {h.page}
                    </span>
                  ) : (
                    <span />
                  )}
                </li>
              ))}
            </ol>
          </section>
          );
        })}
      </div>
    </CollapsibleBox>
  );
}
