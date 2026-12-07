import { useEffect } from "react";
import { Container } from "@ehub/ui";
import { BooksSection } from "../components/home/books-section";
import { EpisodesSection } from "../components/home/episodes-section";
import { ExplorationsSection } from "../components/home/explorations-section";
import { NotesSection } from "../components/home/notes-section";
import { QuickLinks } from "../components/home/quick-links";

/**
 * The personal overview: quick access to the four modules, then what to pick up again. Every block reads its own data
 * with its module's client, so a slow or failing one never holds back the others. Read-only, so the same page serves
 * the owner and the demo visitor.
 */
export function HomePage() {
  useEffect(() => {
    document.title = "e-hub";
  }, []);

  return (
    <Container className="max-w-7xl py-6 sm:py-10">
      <h1 className="mb-5 text-3xl leading-tight font-semibold tracking-tight sm:text-4xl">
        Leggi, ascolta, esplora.
      </h1>
      <QuickLinks />
      <div className="mt-8 flex flex-col gap-10 sm:mt-10">
        <BooksSection />
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-8">
          <NotesSection />
          <ExplorationsSection />
        </div>
        <EpisodesSection />
      </div>
    </Container>
  );
}
