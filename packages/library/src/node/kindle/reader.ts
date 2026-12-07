/**
 * The e-reader of the current user: the Kobo unless they chose a Kindle (Impostazioni → Lettore di ebook).
 * It lives with the user's data: `<dataDir>/reader.json`, which the hosted backend maps to the Turso row
 * `user_settings(user_id, 'reader')`. Not a secret, so not in the API's settings file.
 */
import path from "node:path";
import { z } from "zod";
import { EreaderSchema, KindleEmailSchema } from "../../shared/settings.ts";
import { formatJson, readTextIfExists, writeFileAtomic } from "../repo/fs.ts";

export const READER_FILE = "reader.json";

export const ReaderSettingsSchema = z.object({
  ereader: EreaderSchema,
  /** The Kindle's `…@kindle.com` address, when set (kept when going back to the Kobo). */
  kindleEmail: KindleEmailSchema.nullable(),
});
export type ReaderSettings = z.infer<typeof ReaderSettingsSchema>;

export const DEFAULT_READER: ReaderSettings = { ereader: "kobo", kindleEmail: null };

/**
 * Never throws: every library request asks for it (the Kobo switch in the server), so a read that fails (the
 * `user_settings` table not migrated yet, Turso unreachable) means the default, the Kobo, instead of a broken library.
 */
export async function readReaderSettings(dataDir: string): Promise<ReaderSettings> {
  try {
    const text = await readTextIfExists(path.join(dataDir, READER_FILE));
    if (!text) return { ...DEFAULT_READER };
    const parsed = ReaderSettingsSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : { ...DEFAULT_READER };
  } catch {
    return { ...DEFAULT_READER };
  }
}

export async function writeReaderSettings(dataDir: string, settings: ReaderSettings): Promise<void> {
  await writeFileAtomic(path.join(dataDir, READER_FILE), formatJson(ReaderSettingsSchema.parse(settings)));
}
