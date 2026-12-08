import { useEffect } from "react";
import { Container } from "@ehub/ui";
import { BooksSection } from "../components/home/books-section";
import { EpisodesSection } from "../components/home/episodes-section";
import { ExplorationsSection } from "../components/home/explorations-section";
import { NotesSection } from "../components/home/notes-section";
import { currentSession } from "../session";

/** Each section loads independently so the dashboard is useful even if one module is slow or unavailable. */
export function HomePage() {
  useEffect(() => {
    document.title = "e-hub";
  }, []);
  const canEdit = currentSession !== null;

  return (
    <Container className="max-w-7xl pt-7 pb-12 sm:pt-10 sm:pb-16">
      <h1 className="display mb-6 sm:mb-8">
        {canEdit ? "La tua raccolta" : "La raccolta"}
      </h1>
      <div className="grid items-start gap-x-8 gap-y-7 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-y-9">
        <BooksSection canEdit={canEdit} />
        <NotesSection canEdit={canEdit} />
        <ExplorationsSection canEdit={canEdit} />
        <EpisodesSection canEdit={canEdit} />
      </div>
    </Container>
  );
}
