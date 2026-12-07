// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router";
import { ThemeProvider } from "@ehub/ui";
import { ExplorationListPage } from "../../src/web/exploration-list-page.tsx";
import { ExplorationPage } from "../../src/web/exploration-page.tsx";
import { createMemoryExploreStore, type ExploreStore } from "../../src/web/store.ts";
import { EXPLORATION_ID, otherExploration, sampleExploration } from "./fixtures.ts";

afterEach(cleanup);

describe("exploration list, selection mode (local dev)", () => {
  it("shows checkboxes and bulk actions only after «Seleziona», and «Annulla» leaves the mode", async () => {
    const store = createMemoryExploreStore([sampleExploration(), otherExploration()]);
    render(
      <MemoryRouter>
        <ExplorationListPage store={store} devTools />
      </MemoryRouter>,
    );
    const title = otherExploration().title;
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.queryByRole("button", { name: /Aggiungi alla libreria/ })).toBeNull();
    expect(screen.getByRole("link", { name: new RegExp(title) })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Seleziona" }));
    const box = await screen.findByRole("checkbox", { name: `Seleziona «${title}»` });
    const add = await screen.findByRole("button", { name: "Aggiungi alla libreria" });
    expect((add as HTMLButtonElement).disabled).toBe(true);

    // A click on the card picks it instead of opening it.
    expect(screen.queryByRole("link", { name: new RegExp(title) })).toBeNull();
    fireEvent.click(screen.getByRole("heading", { name: title }));
    expect(box.getAttribute("aria-checked")).toBe("true");
    expect(screen.getByText("1 selezionata")).toBeTruthy();
    expect((add as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Annulla" }));
    expect(screen.queryByRole("checkbox")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Seleziona" }));
    expect(screen.getByText("0 selezionate")).toBeTruthy();
  });

  it("has no selection on the read-only site", () => {
    render(
      <MemoryRouter>
        <ExplorationListPage store={createMemoryExploreStore([sampleExploration()])} devTools={false} />
      </MemoryRouter>,
    );
    expect(screen.queryByRole("button", { name: "Seleziona" })).toBeNull();
  });
});

function renderDetail(store: ExploreStore) {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[`/explore/${EXPLORATION_ID}`]}>
        <Routes>
          <Route path="/explore/:id" element={<ExplorationPage store={store} devTools />} />
        </Routes>
      </MemoryRouter>
    </ThemeProvider>,
  );
}

const noteField = () => screen.findByRole("textbox", { name: "Nuova nota" }) as Promise<HTMLTextAreaElement>;

describe("exploration detail (local dev)", () => {
  it("labels the actions and lists the sections with their counts", async () => {
    renderDetail(createMemoryExploreStore([sampleExploration()]));

    expect(await screen.findByRole("button", { name: "Aggiungi una fonte" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Chatta" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Aggiungi alla libreria" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Chiudi esplorazione" })).toBeTruthy();
    expect(await screen.findByRole("button", { name: "Modifica verdetto di «Genealogia della morale»" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Rimuovi la fonte «Genealogia della morale»" })).toBeTruthy();

    const index = screen.getByRole("navigation", { name: "Sezioni" });
    expect(within(index).getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Fonti2",
      "Quaderno",
      "Sintesi",
      "Note0",
      "Diario0",
    ]);
  });

  it("adds a note about the whole exploration with Ctrl+Invio", async () => {
    const store = createMemoryExploreStore([sampleExploration()]);
    renderDetail(store);
    const field = await noteField();
    expect(screen.getByRole("combobox", { name: "Libro della nota" }).textContent).toContain(
      "Su tutta l’esplorazione",
    );

    fireEvent.change(field, { target: { value: "Da rileggere" } });
    await act(async () => {
      fireEvent.keyDown(field, { key: "Enter", ctrlKey: true });
    });

    const notes = store.get(EXPLORATION_ID)?.notes ?? [];
    expect(notes.map((note) => [note.body, note.book])).toEqual([["Da rileggere", undefined]]);
    expect(field.value).toBe("");
  });

  it("gives the text back when the note is not saved", async () => {
    const store: ExploreStore = {
      ...createMemoryExploreStore([sampleExploration()]),
      addNote: async () => {
        throw new Error("Server non raggiungibile.");
      },
    };
    renderDetail(store);
    const field = await noteField();

    fireEvent.change(field, { target: { value: "Testo da non perdere" } });
    fireEvent.click(screen.getByRole("button", { name: "Aggiungi nota" }));

    await waitFor(() => expect(field.value).toBe("Testo da non perdere"));
  });
});
