import { ArrowRight, BookOpen } from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router";
import type { BookCard } from "@ehub/library/schema";
import { BookCover, LIBRARY_BASE, bookHref, formatAuthors, useSiteIndex } from "@ehub/library/web";
import { cn, useManualOrder } from "@ehub/ui";
import { Skeleton } from "@ehub/ui/components/skeleton";
import { HomeSection, ROW_LINK, SectionEmpty, SectionError } from "./home-section";
import { pickShelf } from "./select";

const LIMIT = 6;
const PHONE_LIMIT = 3;
const FEATURE_LAYOUT = "flex items-center gap-4 rounded-2xl border p-4 sm:gap-6 sm:p-5";
const FEATURE_COVER = "w-[4.5rem] shrink-0 sm:w-24";

function FeaturedBook({ book }: { book: BookCard }) {
  return (
    <Link
      to={`${LIBRARY_BASE}${bookHref(book)}`}
      className={cn(
        FEATURE_LAYOUT,
        "group bg-linear-to-br from-brand-soft via-card to-card transition-colors hover:border-brand/50",
      )}
    >
      <BookCover book={book} eager className={FEATURE_COVER} />
      <div className="min-w-0">
        <h3 className="line-clamp-3 text-left text-xl leading-tight font-semibold wrap-anywhere sm:text-2xl">
          {book.title}
        </h3>
        <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{formatAuthors(book.authors)}</p>
        <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-brand underline-offset-4 group-hover:underline">
          Apri il libro <ArrowRight className="size-4 shrink-0" aria-hidden />
        </span>
      </div>
    </Link>
  );
}

export function BooksSection({ canEdit }: { canEdit: boolean }) {
  const { state, data, retry } = useSiteIndex();
  // The order the user gave the books in the library page (drag and drop).
  const [order] = useManualOrder("ehub:library-order");
  const shelf = useMemo(() => (data ? pickShelf(data.books, order) : null), [data, order]);
  const loading = !data && state.status !== "error";
  const [featured, ...more] = shelf?.books.slice(0, LIMIT) ?? [];

  return (
    <HomeSection
      title={shelf?.title ?? "Libreria"}
      icon={BookOpen}
      action={shelf ? { href: shelf.allHref, label: shelf.allLabel } : undefined}
      module="library"
      busy={loading}
    >
      {loading ? (
        <div className={cn(FEATURE_LAYOUT, "bg-card")} aria-hidden>
          <Skeleton className={cn(FEATURE_COVER, "aspect-[2/3] rounded-sm")} />
          <div className="flex-1 space-y-3">
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-4 w-1/3" />
          </div>
        </div>
      ) : state.status === "error" ? (
        <SectionError onRetry={retry}>Non riesco a caricare la libreria.</SectionError>
      ) : !featured ? (
        <SectionEmpty
          action={canEdit
            ? { href: `${LIBRARY_BASE}/admin/upload`, label: "Aggiungi un libro" }
            : { href: LIBRARY_BASE, label: "Apri la libreria" }}
        >
          La libreria è ancora vuota.
        </SectionEmpty>
      ) : (
        <>
          <FeaturedBook book={featured} />
          {more.length > 0 ? (
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {more.map((book, index) => (
                <li key={book.id} className={cn(index >= PHONE_LIMIT - 1 && "hidden sm:block")}>
                  <Link
                    to={`${LIBRARY_BASE}${bookHref(book)}`}
                    className={cn(ROW_LINK, "flex h-full items-center gap-3 rounded-xl border bg-card")}
                  >
                    <BookCover book={book} className="w-8 shrink-0" />
                    <div className="min-w-0">
                      <h3 className="line-clamp-2 leading-snug font-medium wrap-anywhere group-hover:text-brand">
                        {book.title}
                      </h3>
                      <p className="line-clamp-1 text-sm text-muted-foreground">{formatAuthors(book.authors)}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}
    </HomeSection>
  );
}
