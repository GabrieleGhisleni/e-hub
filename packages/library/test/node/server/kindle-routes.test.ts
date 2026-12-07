/** E-reader settings over HTTP, and the Kobo switched off for a Kindle user's requests. */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { KindleMailer } from "../../../src/node/kindle/index.ts";
import { enqueueBooks } from "../../../src/node/kobo/index.ts";
import { createApp } from "../../../src/node/server/app.ts";
import { createServices } from "../../../src/node/services/index.ts";
import { SettingsResponseSchema, settingsPaths } from "../../../src/shared/settings.ts";
import { type ServicesTestEnv, setupServices } from "../services/setup.ts";

const HEADERS = { host: "127.0.0.1:5173", origin: "http://127.0.0.1:5173", "sec-fetch-site": "same-origin" };
const mailer: KindleMailer = { from: "ehub@example.com", send: async () => {} };

describe("e-reader settings", () => {
  let t: ServicesTestEnv;
  let app: ReturnType<typeof createApp>;
  beforeEach(async () => {
    t = await setupServices({ kindle: mailer });
    // The keys file of the settings routes follows ELIB_CACHE_DIR of process.env: keep it in the test folder.
    vi.stubEnv("ELIB_CACHE_DIR", t.env.env.ELIB_CACHE_DIR);
    app = createApp(createServices(t.ctx), t.config);
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    await t.cleanup();
  });

  const call = (method: string, path: string, body?: unknown) =>
    app.request(`http://127.0.0.1:8787${path}`, {
      method,
      headers: { ...HEADERS, ...(body === undefined ? {} : { "content-type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });

  it("defaults to the Kobo and tells which sender to approve", async () => {
    const res = await call("GET", settingsPaths.keys);
    expect(SettingsResponseSchema.parse(await res.json()).reader).toEqual({
      ereader: "kobo",
      kindleEmail: null,
      kindleFrom: "ehub@example.com",
    });
  });

  it("accepts only a Kindle address", async () => {
    let res = await call("PUT", settingsPaths.keys, { ereader: "kindle", kindleEmail: "io@gmail.com" });
    expect(res.status).toBe(400);
    res = await call("PUT", settingsPaths.keys, { ereader: "kindle", kindleEmail: " Lettore_ABC@Kindle.com " });
    expect(res.status).toBe(200);
    expect(SettingsResponseSchema.parse(await res.json()).reader).toMatchObject({
      ereader: "kindle",
      kindleEmail: "lettore_abc@kindle.com",
    });
    // With the user's data (reader.json → Turso row user_settings/reader in the hosted setup).
    expect(JSON.parse(await readFile(path.join(t.ctx.dataDir, "reader.json"), "utf8"))).toEqual({
      ereader: "kindle",
      kindleEmail: "lettore_abc@kindle.com",
    });
    expect(await t.ctx.readerSettings()).toEqual({ ereader: "kindle", kindleEmail: "lettore_abc@kindle.com" });
    // Not in the keys file: a change of e-reader alone does not write it.
    await expect(readFile(path.join(t.env.env.ELIB_CACHE_DIR!, "settings.json"), "utf8")).rejects.toThrow();
    // Back to the Kobo: the address stays for later.
    res = await call("PUT", settingsPaths.keys, { ereader: "kobo" });
    expect(SettingsResponseSchema.parse(await res.json()).reader).toMatchObject({
      ereader: "kobo",
      kindleEmail: "lettore_abc@kindle.com",
    });
  });

  it("hides the Kobo queue from a Kindle user", async () => {
    await enqueueBooks(t.ctx.dataDir, ["abcd1234"], "asleep");
    let res = await call("GET", "/api/library/kobo/queue");
    expect(await res.json()).toEqual({ pending: ["abcd1234"] });
    await call("PUT", settingsPaths.keys, { ereader: "kindle", kindleEmail: "lettore_abc@kindle.com" });
    res = await call("GET", "/api/library/kobo/queue");
    expect(await res.json()).toEqual({ pending: [] });
    res = await call("POST", "/api/library/kobo/sync");
    expect(await res.json()).toEqual({ status: "empty", pending: 0 });
  });
});
