import { useEffect, useRef, useState } from "react";
import { Button } from "@ehub/ui/components/button";
import { GOOGLE_CLIENT_ID, completeLogin } from "../session";

interface GoogleIdentity {
  accounts: {
    id: {
      initialize(config: { client_id: string; callback: (response: { credential: string }) => void }): void;
      renderButton(element: HTMLElement, options: Record<string, unknown>): void;
    };
  };
}

const GIS_SRC = "https://accounts.google.com/gsi/client";
const UNAVAILABLE_MESSAGE = "Accesso con Google temporaneamente non disponibile.";
let googleScript: Promise<GoogleIdentity> | undefined;

function loadGoogleScript(): Promise<GoogleIdentity> {
  const existing = (window as { google?: GoogleIdentity }).google;
  if (existing?.accounts?.id) return Promise.resolve(existing);
  googleScript ??= new Promise<GoogleIdentity>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = GIS_SRC;
    script.async = true;
    const fail = () => {
      script.remove();
      reject(new Error(UNAVAILABLE_MESSAGE));
    };
    script.onload = () => {
      const google = (window as { google?: GoogleIdentity }).google;
      if (google?.accounts?.id) resolve(google);
      else fail();
    };
    script.onerror = fail;
    document.head.append(script);
  }).catch((error: unknown) => {
    googleScript = undefined;
    throw error;
  });
  return googleScript;
}

type SignInState =
  | { status: "loading" | "ready" | "signing-in" | "unavailable" }
  | { status: "rejected"; message: string };

/** The "Sign in with Google" button of Google Identity Services. */
export function GoogleSignIn() {
  const holder = useRef<HTMLDivElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<SignInState>({ status: "loading" });

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    let active = true;
    let signingIn = false;
    loadGoogleScript()
      .then((google) => {
        if (!active || !holder.current) return;
        const element = holder.current;
        element.replaceChildren();
        google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (response) => {
            if (!active || signingIn) return;
            signingIn = true;
            setState({ status: "signing-in" });
            completeLogin(response.credential).catch((error: unknown) => {
              signingIn = false;
              if (!active) return;
              setState({
                status: "rejected",
                message: error instanceof Error ? error.message : "Accesso non riuscito.",
              });
            });
          },
        });
        google.accounts.id.renderButton(element, {
          type: "standard",
          size: "medium",
          theme: "outline",
          text: "signin",
        });
        setState({ status: "ready" });
      })
      .catch(() => {
        if (!active) return;
        holder.current?.replaceChildren();
        setState({ status: "unavailable" });
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  if (!GOOGLE_CLIENT_ID) return null;

  return (
    <div className="flex min-h-8 flex-col items-start gap-2">
      {state.status === "loading" || state.status === "signing-in" ? (
        <p role="status" className="text-sm text-muted-foreground">
          {state.status === "loading" ? "Caricamento dell’accesso…" : "Accesso in corso…"}
        </p>
      ) : null}
      {state.status === "unavailable" ? (
        <>
          <p role="alert" className="text-sm text-destructive">{UNAVAILABLE_MESSAGE}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setState({ status: "loading" });
              setAttempt((previous) => previous + 1);
            }}
          >
            Riprova
          </Button>
        </>
      ) : null}
      {state.status === "rejected" ? (
        <p role="alert" className="text-sm text-destructive">{state.message}</p>
      ) : null}
      <div ref={holder} />
    </div>
  );
}
