import { useRef, useState } from "react";
import { Ellipsis, Pencil, Trash2 } from "lucide-react";
import type { Episode } from "@core/schema";
import { Button } from "@ehub/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@ehub/ui/components/dropdown-menu";
import { DeleteEpisodeDialog } from "./delete-episode";
import { EpisodeEditorDialog, hasPendingDraft } from "./episode-editor";

/** Local-only "…" menu in the episode header: edit and, set apart, remove. */
export function EpisodeTools({ episode }: { episode: Episode }) {
  // A draft left by a reload reopens the editor straight away.
  const [editing, setEditing] = useState(() => hasPendingDraft(episode));
  const [removing, setRemoving] = useState(false);
  // The menu item that opened a dialog is gone when it closes: give the focus back to "…".
  const trigger = useRef<HTMLButtonElement>(null);
  const focusTrigger = (event: Event) => {
    event.preventDefault();
    trigger.current?.focus();
  };
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            ref={trigger}
            variant="outline"
            size="icon"
            aria-label="Altre azioni"
            title="Altre azioni"
          >
            <Ellipsis aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem onSelect={() => setEditing(true)}>
            <Pencil aria-hidden />
            Modifica
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setRemoving(true)}>
            <Trash2 aria-hidden />
            Rimuovi episodio
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <EpisodeEditorDialog
        episode={episode}
        open={editing}
        onOpenChange={setEditing}
        onCloseAutoFocus={focusTrigger}
      />
      <DeleteEpisodeDialog
        episode={episode}
        open={removing}
        onOpenChange={setRemoving}
        onCloseAutoFocus={focusTrigger}
      />
    </>
  );
}
