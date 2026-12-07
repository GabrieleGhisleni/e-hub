import { describe, expect, it } from "vitest";
import { chapterHeading } from "@library/components/book/book-highlights-section.tsx";

describe("chapterHeading", () => {
  it("names a bare number as a chapter", () => {
    expect(chapterHeading("I")).toBe("Capitolo I");
    expect(chapterHeading("XVII.")).toBe("Capitolo XVII");
    expect(chapterHeading("3")).toBe("Capitolo 3");
  });

  it("uses the title that starts with the number, when the book has one", () => {
    const titles = ["Prefazione", "II. Il tempo", "III - L'ozio", "4 Gli altri", "I tempi moderni"];
    expect(chapterHeading("II", titles)).toBe("II. Il tempo");
    expect(chapterHeading("III", titles)).toBe("III - L'ozio");
    expect(chapterHeading("4", titles)).toBe("4 Gli altri");
    // "I tempi moderni" starts with an article, not with the number I.
    expect(chapterHeading("I", titles)).toBe("Capitolo I");
  });

  it("leaves real titles as they are", () => {
    expect(chapterHeading("2 Getting Started")).toBe("2 Getting Started");
    expect(chapterHeading("Introduzione")).toBe("Introduzione");
    expect(chapterHeading("MIX")).toBe("MIX");
  });
});
