import { describe, expect, it } from "vitest";
import { sourcesLabel } from "./notes-page";
import type { Note, NoteModule } from "./types";

const note = (module: NoteModule, id: string): Pick<Note, "item"> => ({
  item: { module, id, title: id, href: `/${module}/${id}` },
});

describe("sourcesLabel", () => {
  it("counts books and episodes once each, by kind", () => {
    expect(sourcesLabel([note("library", "a"), note("library", "a"), note("library", "b")])).toBe("2 libri");
    expect(sourcesLabel([note("podcasts", "e")])).toBe("1 episodio");
    expect(sourcesLabel([note("library", "a"), note("podcasts", "e"), note("podcasts", "f")])).toBe(
      "1 libro e 2 episodi",
    );
  });
});
