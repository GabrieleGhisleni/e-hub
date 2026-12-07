/** Kindle users: the EPUB goes out by email (fake mailer, no network), the Kobo is never touched. */
import { readdir, stat } from "node:fs/promises";
import { afterEach, describe, expect, it } from "vitest";
import { cachedKepubPath, isNonEmptyFile } from "../../../src/node/cache/index.ts";
import {
  type KindleMailer,
  type KindleMessage,
  type ReaderSettings,
  kindleFileName,
  kindleSender,
  noKindleMailer,
} from "../../../src/node/kindle/index.ts";
import { koboAllowed, withoutKobo } from "../../../src/node/kobo/index.ts";
import { ServiceError, analyzeUpload, createBook, sendToKindle } from "../../../src/node/services/index.ts";
import type { NewBook } from "../../../src/shared/api.ts";
import { buildEpub } from "../../helpers/epub.ts";
import { type ServicesTestEnv, setupServices } from "./setup.ts";

const NEW_BOOK: NewBook = {
  title: "Il giardino delle prove",
  authors: ["Ada Esempio"],
  topic: "narrativa",
  status: "to-read",
};
const KINDLE: ReaderSettings = { ereader: "kindle", kindleEmail: "lettore_abc@kindle.com" };

function fakeMailer(options: { fail?: string; from?: string | null } = {}) {
  const sent: (KindleMessage & { size: number })[] = [];
  const mailer: KindleMailer = {
    from: options.from === undefined ? "ehub@example.com" : options.from,
    async send(message) {
      if (options.fail) throw new Error(options.fail);
      sent.push({ ...message, size: (await stat(message.file)).size });
    },
  };
  return { mailer, sent };
}

async function create(t: ServicesTestEnv) {
  const analysis = await analyzeUpload(t.ctx, { fileName: "libro.epub", bytes: await buildEpub() });
  return createBook(t.ctx, { uploadId: analysis.uploadId, book: NEW_BOOK, cover: "epub" });
}

async function serviceError(promise: Promise<unknown>): Promise<ServiceError> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ServiceError);
  return error as ServiceError;
}

describe("Kindle helpers", () => {
  it("names the attachment after author and title, without unsafe characters", () => {
    expect(kindleFileName({ title: "Uno: due/tre?", authors: ["Ada Esempio"] })).toBe("Ada Esempio - Uno due tre.epub");
    expect(kindleFileName({ title: "Solo titolo", authors: [] })).toBe("Solo titolo.epub");
  });

  it("takes the sender from KINDLE_FROM, else from the user of the SMTP URL", () => {
    expect(kindleSender({ KINDLE_FROM: "a@b.it", KINDLE_SMTP_URL: "smtps://x%40y.it:p@h:465" })).toBe("a@b.it");
    expect(kindleSender({ KINDLE_SMTP_URL: "smtps://x%40y.it:p@h:465" })).toBe("x@y.it");
    expect(kindleSender({ KINDLE_SMTP_URL: "smtps://utente:p@h:465" })).toBeNull();
    expect(kindleSender({})).toBeNull();
  });

  it("withoutKobo switches the Kobo off only inside", async () => {
    expect(koboAllowed()).toBe(true);
    expect(await withoutKobo(async () => koboAllowed())).toBe(false);
    expect(koboAllowed()).toBe(true);
  });
});

describe("Kindle user", () => {
  let t: ServicesTestEnv;
  afterEach(async () => {
    await t.cleanup();
  });

  it("mails the EPUB of a new book and leaves the Kobo alone (no KEPUB either)", async () => {
    const { mailer, sent } = fakeMailer();
    t = await setupServices({ kindle: mailer, readerSettings: async () => KINDLE });
    const { book, report } = await create(t);
    expect(report.errors).toEqual([]);
    expect(report.actions).toEqual([
      { type: "send", status: "done", bookId: book.id, from: "Ada Esempio - Il giardino delle prove.epub", to: KINDLE.kindleEmail },
    ]);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.to).toBe(KINDLE.kindleEmail);
    expect(sent[0]!.size).toBeGreaterThan(0);
    expect(await isNonEmptyFile(cachedKepubPath(t.ctx.cacheDir, book.id))).toBe(false);
    expect(await readdir(t.env.koboDir).catch(() => [])).toEqual([]);
  });

  it("keeps the book when the address is missing, the server cannot send or the send fails", async () => {
    t = await setupServices({ kindle: fakeMailer().mailer, readerSettings: async () => ({ ...KINDLE, kindleEmail: null }) });
    let result = await create(t);
    expect(result.report.errors.map((e) => e.code)).toEqual(["kindle-no-address"]);
    await t.cleanup();

    t = await setupServices({ kindle: noKindleMailer, readerSettings: async () => KINDLE });
    result = await create(t);
    expect(result.report.errors.map((e) => e.code)).toEqual(["kindle-not-configured"]);
    await t.cleanup();

    t = await setupServices({ kindle: fakeMailer({ fail: "535 auth failed" }).mailer, readerSettings: async () => KINDLE });
    result = await create(t);
    expect(result.report.errors.map((e) => e.code)).toEqual(["kindle-failed"]);
    expect(result.report.errors[0]!.message).toContain("535 auth failed");
    expect(result.report.actions.map((a) => a.status)).toEqual(["failed"]);
  });

  it("«Invia al Kindle» sends again, and fails with kindle-failed when it cannot", async () => {
    const ok = fakeMailer();
    t = await setupServices({ kindle: ok.mailer, readerSettings: async () => KINDLE });
    const { book } = await create(t);
    const again = await sendToKindle(t.ctx, book.id);
    expect(again.report.actions[0]).toMatchObject({ type: "send", status: "done" });
    expect(ok.sent).toHaveLength(2);

    const broken = t.makeCtx({ kindle: fakeMailer({ fail: "timeout" }).mailer, readerSettings: async () => KINDLE });
    const error = await serviceError(sendToKindle(broken, book.id));
    expect(error.status).toBe(502);
    expect(error.code).toBe("kindle-failed");
  });

  it("refuses «Invia al Kindle» to a Kobo user", async () => {
    t = await setupServices({ kindle: fakeMailer().mailer, readerSettings: async () => ({ ereader: "kobo", kindleEmail: null }) });
    const error = await serviceError(sendToKindle(t.ctx, "abcd1234"));
    expect(error.status).toBe(400);
    expect(error.code).toBe("not-kindle");
  });
});

describe("reader settings", () => {
  it("fall back to the Kobo when the read fails or the file is not valid", async () => {
    const { mkdtemp, writeFile, rm } = await import("node:fs/promises");
    const os = await import("node:os");
    const { readReaderSettings, writeReaderSettings } = await import("../../../src/node/kindle/index.ts");
    const dir = await mkdtemp(`${os.tmpdir()}/ehub-reader-`);
    try {
      expect(await readReaderSettings(dir)).toEqual({ ereader: "kobo", kindleEmail: null });
      await writeReaderSettings(dir, { ereader: "kindle", kindleEmail: "a@kindle.com" });
      expect(await readReaderSettings(dir)).toEqual({ ereader: "kindle", kindleEmail: "a@kindle.com" });
      await writeFile(`${dir}/reader.json`, "{ non json");
      expect(await readReaderSettings(dir)).toEqual({ ereader: "kobo", kindleEmail: null });
      // A data dir that cannot be read (a file where the folder should be).
      expect(await readReaderSettings(`${dir}/reader.json/sotto`)).toEqual({ ereader: "kobo", kindleEmail: null });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
