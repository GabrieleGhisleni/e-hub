import { Loader2Icon } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { Ereader, SettingsResponse } from "@shared/settings";
import { Alert, AlertDescription } from "@ehub/ui/components/alert";
import { Button } from "@ehub/ui/components/button";
import { Input } from "@ehub/ui/components/input";
import { Label } from "@ehub/ui/components/label";
import { ToggleGroup, ToggleGroupItem } from "@ehub/ui/components/toggle-group";
import { adminApi } from "./api";
import { publishEreader } from "./ereader";
import { friendlyMessage } from "./lib/errors";

/**
 * The user's e-reader. Kobo: the books go to the Kobo over SSH (only for the Kobo's owner). Kindle: every new book is
 * mailed to the Kindle's address (Send to Kindle) and the Kobo features are off.
 */
export function EreaderSettingsCard() {
  const [state, setState] = useState<SettingsResponse["reader"] | null>(null);
  const [ereader, setEreader] = useState<Ereader>("kobo");
  const [kindleEmail, setKindleEmail] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const apply = useCallback((next: SettingsResponse) => {
    setState(next.reader);
    setEreader(next.reader.ereader);
    setKindleEmail(next.reader.kindleEmail ?? "");
  }, []);

  useEffect(() => {
    adminApi.settings().then(apply, (error: unknown) => setLoadError(friendlyMessage(error)));
  }, [apply]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const next = await adminApi.saveSettings(
        ereader === "kindle" ? { ereader, kindleEmail: kindleEmail.trim() } : { ereader },
      );
      apply(next);
      publishEreader(next.reader.ereader);
      setMessage({ ok: true, text: "Salvato." });
    } catch (error) {
      setMessage({ ok: false, text: friendlyMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  let body;
  if (loadError) {
    body = (
      <Alert variant="destructive">
        <AlertDescription>{loadError}</AlertDescription>
      </Alert>
    );
  } else if (!state) {
    body = <Loader2Icon className="animate-spin text-muted-foreground" aria-label="Caricamento" />;
  } else {
    const dirty = ereader !== state.ereader || (ereader === "kindle" && kindleEmail.trim() !== (state.kindleEmail ?? ""));
    body = (
      <form onSubmit={save} className="flex max-w-md flex-col gap-4">
        <ToggleGroup
          type="single"
          variant="outline"
          value={ereader}
          onValueChange={(value) => {
            if (value === "kobo" || value === "kindle") setEreader(value);
          }}
          aria-label="Lettore di ebook"
          className="self-start"
        >
          <ToggleGroupItem value="kobo" className="px-4">
            Kobo
          </ToggleGroupItem>
          <ToggleGroupItem value="kindle" className="px-4">
            Kindle
          </ToggleGroupItem>
        </ToggleGroup>

        {ereader === "kindle" ? (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="kindle-email">Indirizzo del Kindle</Label>
              <Input
                id="kindle-email"
                type="email"
                required
                value={kindleEmail}
                onChange={(e) => setKindleEmail(e.target.value)}
                placeholder="nome_abc123@kindle.com"
                autoComplete="off"
              />
              <p className="text-xs text-muted-foreground">
                Lo trovi su Amazon in «Gestisci contenuti e dispositivi» → Preferenze → Impostazioni documenti personali.
              </p>
            </div>
            {state.kindleFrom ? (
              <p className="text-sm">
                Nella stessa pagina aggiungi <strong className="break-all">{state.kindleFrom}</strong> agli indirizzi
                e-mail approvati, altrimenti Amazon scarta i libri.
              </p>
            ) : (
              <Alert>
                <AlertDescription>
                  L’invio al Kindle non è ancora configurato sul server: puoi salvare la scelta, ma i libri non partiranno
                  finché non viene configurato.
                </AlertDescription>
              </Alert>
            )}
            <p className="text-xs text-muted-foreground">
              Con il Kindle ogni libro che aggiungi parte per email e Amazon lo converte. Sincronizzazione, sottolineature,
              argomenti come serie, rinomina e cancellazione sul dispositivo non sono disponibili: un libro si toglie dal
              Kindle da Amazon.
            </p>
          </div>
        ) : null}

        <div className="flex items-center gap-3">
          <Button type="submit" variant="outline" disabled={busy || !dirty}>
            {busy ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
            Salva
          </Button>
          {message ? (
            <p role="status" className={message.ok ? "text-sm text-muted-foreground" : "text-sm text-destructive"}>
              {message.text}
            </p>
          ) : null}
        </div>
      </form>
    );
  }

  return (
    <section className="rounded-lg border border-border p-5" aria-labelledby="settings-ereader">
      <h2 id="settings-ereader" className="font-serif text-lg font-medium">
        Lettore di ebook
      </h2>
      <p className="mt-1 mb-4 text-sm text-muted-foreground">
        Dove finiscono i libri che aggiungi alla libreria.
      </p>
      {body}
    </section>
  );
}
