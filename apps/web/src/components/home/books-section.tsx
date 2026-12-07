import { useMemo } from "react";
import { Link } from "react-router";
import { BookCover, LIBRARY_BASE, bookHref, formatAuthors, useSiteIndex } from "@ehub/library/web";
import { cn, useManualOrder } from "@ehub/ui";
import { Skeleton } from "@ehub/ui/components/skeleton";
import { CARD, HomeSection, SectionEmpty, SectionError } from "./home-section";
import { pickShelf } from "./select";

/** Two rows on wide screens; phones get the first three. */
const LIMIT = 6;
const PHONE_LIMIT = 3;
const GRID = "grid gap-3 sm:grid-cols-2 lg:grid-cols-3";

export function BooksSection() {
  const { state, data, retry } = useSiteIndex();
  // The order the user gave the books in the library page (drag and drop).
  const [order] = useManualOrder("ehub:library-order");
  const shelf = useMemo(() => (data ? pickShelf(data.books, order) : null), [data, order]);
  const loading = !data && state.status !== "error";

  return (
    <HomeSection
      title={shelf?.title ?? "Continua a leggere"}
      allHref={shelf?.allHref ?? LIBRARY_BASE}
      module="library"
      busy={loading}
    >
      {loading ? (
        <div className={GRID} aria-hidden>
          {Array.from({ length: PHONE_LIMIT }, (_, i) => (
            <div key={i} className="flex gap-3 rounded-xl border bg-card p-3">
              <Skeleton className="aspect-[2/3] w-14 shrink-0 rounded-sm" />
              <div className="flex-1 space-y-2 self-center">
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : state.status === "error" ? (
        <SectionError onRetry={retry}>Non riesco a caricare la biblioteca.</SectionError>
      ) : !shelf ? (
        <SectionEmpty>La biblioteca è ancora vuota: i libri aggiunti compariranno qui.</SectionEmpty>
      ) : (
        <ul className={GRID}>
          {shelf.books.slice(0, LIMIT).map((book, i) => (
            <li key={book.id} className={cn("min-w-0", i >= PHONE_LIMIT && "hidden sm:block")}>
              <Link to={`${LIBRARY_BASE}${bookHref(book)}`} className={cn(CARD, "book-link group flex h-full items-center gap-3 p-3")}>
                <BookCover book={book} className="w-14 shrink-0" />
                <div className="min-w-0">
                  <h3 className="line-clamp-2 text-base leading-snug font-medium group-hover:text-brand">
                    {book.title}
                  </h3>
                  <p className="mt-1 line-clamp-1 text-sm text-muted-foreground">{formatAuthors(book.authors)}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </HomeSection>
  );
}
