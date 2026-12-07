import { useState } from "react";
import { Loader2 } from "lucide-react";
import { useNavigate } from "react-router";
import type { Episode } from "@core/schema";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@ehub/ui/components/alert-dialog";
import { homePath } from "@podcasts/lib/paths";
import { api, describeError } from "./api";
import { flashAfterWrite } from "./storage";

/** Confirmation of "Rimuovi episodio": deletes the episode and its local files, then goes home. */
export function DeleteEpisodeDialog({
  episode,
  open,
  onOpenChange,
  onCloseAutoFocus,
}: {
  episode: Episode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus?: (event: Event) => void;
}) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const remove = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await api.remove(episode.slug);
      flashAfterWrite("success", "Episodio rimosso", episode.title);
      onOpenChange(false);
      // Vite reloads when the data file disappears; the flash is shown after the reload.
      void navigate(homePath());
    } catch (e) {
      setError(describeError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>Rimuovere l'episodio?</AlertDialogTitle>
          <AlertDialogDescription>
            «{episode.title}» sparisce dal catalogo, insieme alle conversazioni e alla trascrizione.
            Le note scritte sull'episodio restano nella pagina Note. Non si può annullare: per
            riaverlo bisogna aggiungere di nuovo l'episodio e rifare la trascrizione.
          </AlertDialogDescription>
          {error && (
            <p role="alert" className="text-sm whitespace-pre-line text-destructive">
              {error}
            </p>
          )}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Annulla</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={busy}
            onClick={(event) => {
              event.preventDefault();
              void remove();
            }}
          >
            {busy && <Loader2 className="animate-spin" aria-hidden />} Rimuovi
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
