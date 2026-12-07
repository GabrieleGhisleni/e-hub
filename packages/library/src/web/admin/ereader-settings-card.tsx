import { Loader2Icon } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { Ereader, SettingsResponse } from "@shared/settings";
import { Alert, AlertDescription } from "@ehub/ui/components/alert";
import { Button } from "@ehub/ui/components/button";
import { Input } from "@ehub/ui/components/input";
import { Label } from "@ehub/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@ehub/ui/components/radio-group";
import { cn } from "@library/lib/utils";
import { adminApi } from "./api";
import { publishEreader } from "./ereader";
import { friendlyMessage } from "./lib/errors";

const READERS: { value: Ereader; label: string; description: string }[] = [
  { value: "kobo", label: "Kobo", description: "Libri via SSH, con sincronizzazione e sottolineature." },
  { value: "kindle", label: "Kindle", description: "Invio per email con Send to Kindle." },
];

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
      <form onSubmit={save} className="flex flex-col gap-5">
        <RadioGroup
          value={ereader}
          onValueChange={(value) => {
            if (value === "kobo" || value === "kindle") setEreader(value);
          }}
          aria-label="Lettore di ebook"
          className="grid gap-3 sm:grid-cols-2"
        >
          {READERS.map((reader) => {
            const selected = ereader === reader.value;
            const id = `ereader-${reader.value}`;
            return (
              <label
                key={reader.value}
                htmlFor={id}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-lg border p-4 transition-colors",
                  selected ? "border-brand bg-brand-soft/40" : "border-border hover:bg-muted/60",
                )}
              >
                <RadioGroupItem id={id} value={reader.value} className="mt-0.5" />
                <span className="flex min-w-0 flex-col gap-1">
                  <span className={cn("text-sm font-medium", selected && "text-brand")}>{reader.label}</span>
                  <span className="text-sm text-muted-foreground">{reader.description}</span>
                </span>
              </label>
            );
          })}
        </RadioGroup>

        {ereader === "kindle" ? (
          <div className="flex flex-col gap-4 border-t border-border pt-5">
            <div className="flex max-w-md flex-col gap-1.5">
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
              <p className="text-sm text-muted-foreground">
                Nella stessa pagina aggiungi <strong className="break-all text-foreground">{state.kindleFrom}</strong> agli
                indirizzi e-mail approvati, altrimenti Amazon scarta i libri.
              </p>
            ) : (
              <Alert>
                <AlertDescription>
                  L’invio al Kindle non è ancora configurato sul server: puoi salvare la scelta, ma i libri non partiranno
                  finché non viene configurato.
                </AlertDescription>
              </Alert>
            )}
            <div className="rounded-md bg-muted/50 px-4 py-3">
              <p className="text-sm font-medium">Come funziona con il Kindle</p>
              <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-sm text-muted-foreground">
                <li>Ogni libro che aggiungi parte per email e Amazon lo converte.</li>
                <li>Sincronizzazione, sottolineature, serie, rinomina e cancellazione sul dispositivo non ci sono.</li>
                <li>Un libro si toglie dal Kindle da Amazon.</li>
              </ul>
            </div>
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
