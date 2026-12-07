/**
 * Send to Kindle by email: Amazon converts an EPUB mailed to the user's `…@kindle.com` address and delivers it to the
 * Kindle. The server sends from one mailbox (`KINDLE_SMTP_URL`, e.g. `smtps://user:app-password@smtp.gmail.com:465`);
 * each Kindle user must add its address (`KINDLE_FROM`, default: the user of the URL) to the approved senders on Amazon.
 * Tests inject a fake mailer: nothing here runs in tests.
 */
import nodemailer, { type Transporter } from "nodemailer";

export interface KindleMessage {
  /** The Kindle's address. */
  to: string;
  /** Attachment name (Amazon reads title and author from inside the EPUB). */
  fileName: string;
  /** Absolute path of the EPUB to attach. */
  file: string;
}

export interface KindleMailer {
  /** Sender the users must approve on Amazon; null when sending is not configured on this server. */
  readonly from: string | null;
  send(message: KindleMessage): Promise<void>;
}

export class KindleNotConfiguredError extends Error {
  constructor() {
    super("L'invio al Kindle non è configurato sul server (KINDLE_SMTP_URL).");
    this.name = "KindleNotConfiguredError";
  }
}

/** Sender address from `KINDLE_FROM`, else the user of the SMTP URL when it is an email address. */
export function kindleSender(env: NodeJS.ProcessEnv): string | null {
  const explicit = env.KINDLE_FROM?.trim();
  if (explicit) return explicit;
  const url = env.KINDLE_SMTP_URL?.trim();
  if (!url) return null;
  try {
    const user = decodeURIComponent(new URL(url).username);
    return user.includes("@") ? user : null;
  } catch {
    return null;
  }
}

/** The mailer of `env` (`KINDLE_SMTP_URL`, `KINDLE_FROM`); `from` is null when either is missing. */
export function kindleMailerFromEnv(env: NodeJS.ProcessEnv = process.env): KindleMailer {
  const url = env.KINDLE_SMTP_URL?.trim() ?? "";
  const from = url ? kindleSender(env) : null;
  let transport: Transporter | null = null;
  return {
    from,
    async send(message) {
      if (!from) throw new KindleNotConfiguredError();
      transport ??= nodemailer.createTransport(url);
      await transport.sendMail({
        from,
        to: message.to,
        subject: message.fileName,
        text: "Inviato da e-hub.",
        attachments: [{ filename: message.fileName, path: message.file, contentType: "application/epub+zip" }],
      });
    },
  };
}

/** A mailer that cannot send (`from: null`): the default where nothing is configured, and in tests. */
export const noKindleMailer: KindleMailer = {
  from: null,
  async send() {
    throw new KindleNotConfiguredError();
  },
};
