/** Personal settings of the current user (contract in src/shared/settings.ts): LLM router, Groq, Z-Library, e-reader. */
import type { Hono, MiddlewareHandler } from "hono";
import { currentUserId, readUserSettings, settingsBaseDir, writeUserSettings } from "@ehub/store";
import {
  SettingsUpdateSchema,
  settingsPaths,
  type SettingsResponse,
} from "../../shared/settings.ts";
import { readReaderSettings, writeReaderSettings } from "../kindle/index.ts";
import { zlibraryEnvFrom } from "../zlibrary/index.ts";
import { jsonBody } from "./http.ts";

/** Where the e-reader choice lives (the user's library data dir) and the sender of the Kindle mailer. */
export interface ReaderRouteOptions {
  dataDir: string;
  /** Null when sending to the Kindle is not configured. */
  kindleFrom: string | null;
}

async function snapshot(reader: ReaderRouteOptions): Promise<SettingsResponse> {
  const own = await readUserSettings();
  const choice = await readReaderSettings(reader.dataDir);
  // Without a user (local) `.env.local` is the fallback; in the hosted setup nothing is.
  const env = currentUserId() === null ? process.env : {};
  const source = (personal: boolean, fromEnv: boolean) => (personal ? "personal" : fromEnv ? "env" : null) as
    | "personal"
    | "env"
    | null;
  return {
    ai: {
      baseUrl: own.ai.baseUrl ?? null,
      model: own.ai.model ?? null,
      hasKey: Boolean(own.ai.apiKey ?? env.EHUB_AI_API_KEY?.trim()),
      source: source(Boolean(own.ai.apiKey), Boolean(env.EHUB_AI_API_KEY?.trim())),
    },
    groq: {
      hasKey: Boolean(own.groqApiKey ?? env.GROQ_API_KEY?.trim()),
      source: source(Boolean(own.groqApiKey), Boolean(env.GROQ_API_KEY?.trim())),
    },
    zlibrary: { baseUrl: own.zlibraryBaseUrl ?? null, defaultBaseUrl: zlibraryEnvFrom().baseUrl },
    reader: { ...choice, kindleFrom: reader.kindleFrom },
  };
}

export function registerSettingsRoutes(app: Hono, jsonLimit: MiddlewareHandler, reader: ReaderRouteOptions): void {
  app.get(settingsPaths.keys, async (c) => c.json(await snapshot(reader), 200, { "Cache-Control": "no-store" }));

  app.put(settingsPaths.keys, jsonLimit, async (c) => {
    const update = await jsonBody(c, SettingsUpdateSchema);
    const current = await readUserSettings();
    const apply = <T>(value: T | null | undefined, old: T | undefined): T | undefined =>
      value === undefined ? old : value === null ? undefined : value;
    const next = {
      ai: {
        baseUrl: apply(update.baseUrl, current.ai.baseUrl),
        apiKey: apply(update.apiKey, current.ai.apiKey),
        model: apply(update.model, current.ai.model),
      },
      groqApiKey: apply(update.groqApiKey, current.groqApiKey),
      zlibraryBaseUrl: apply(
        typeof update.zlibraryBaseUrl === "string" ? update.zlibraryBaseUrl.replace(/\/+$/, "") : update.zlibraryBaseUrl,
        current.zlibraryBaseUrl,
      ),
    };
    // The keys file is written only when a key changes (a change of e-reader alone does not touch it).
    const keys = [update.baseUrl, update.apiKey, update.model, update.groqApiKey, update.zlibraryBaseUrl];
    if (keys.some((value) => value !== undefined)) {
      await writeUserSettings(JSON.parse(JSON.stringify(next)), settingsBaseDir());
    }
    // The e-reader goes with the user's data (Turso), not in the keys file.
    if (update.ereader !== undefined || update.kindleEmail !== undefined) {
      const choice = await readReaderSettings(reader.dataDir);
      await writeReaderSettings(reader.dataDir, {
        ereader: apply(update.ereader, choice.ereader) ?? "kobo",
        kindleEmail: apply(update.kindleEmail, choice.kindleEmail ?? undefined) ?? null,
      });
    }
    return c.json(await snapshot(reader), 200, { "Cache-Control": "no-store" });
  });
}
