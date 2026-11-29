import type { Providers } from "@schema";
import { Mailer, StorageProvider } from "./core";
import { SmtpMailer } from "./mail/smtp";
import { SesMailer } from "./mail/ses";
import { SendgridMailer } from "./mail/sendgrid";
import { MailgunMailer } from "./mail/mailgun";
import { PostmarkMailer } from "./mail/postmark";
import { MailkubeMailer } from "./mail/mailkube";
import { GoogleMailer } from "./mail/google";

import { S3Store } from "./store/s3";
import { JmapMailer } from "./mail/jmap";

export function createMailer(provider: Providers, config: unknown): Mailer {
	switch (provider) {
		case "google":
			return GoogleMailer.from(config);
		case "jmap":
			return JmapMailer.from(config);
		case "smtp":
			return SmtpMailer.from(config);
		case "ses":
			return SesMailer.from(config);
		case "sendgrid":
			return SendgridMailer.from(config);
		case "mailgun":
			return MailgunMailer.from(config);
		case "postmark":
			return PostmarkMailer.from(config);
		case "mailkube":
			return MailkubeMailer.from(config);
		default:
			throw new Error(`Provider not implemented: ${provider}`);
	}
}

export function createStore(
	provider: Providers,
	config: unknown,
): StorageProvider {
	switch (provider) {
		case "s3":
			return S3Store.from(config);
		default:
			throw new Error(`Provider not implemented: ${provider}`);
	}
}

export * from "./core";
export * from "./mail/google-client";
export * from "./mail/microsoft-client";
export * from "./mailbox/resolve";
export { MailboxService } from "./mailbox/service";
export { MailboxStore } from "./mailbox/store";
export { SesMailer } from "./mail/ses";
