import { sanitizeFilename } from "@common/mail-client";
import { KURRIER_VERSION } from "@distribution/version";
import { ApiError, Mailkube } from "@mailkube/mailkube-node";
import {
	type DomainIdentity,
	type EmailIdentity,
	type Mailer,
	type MailkubeConfig,
	RawMailkubeConfigSchema,
	type VerifyResult,
} from "../core";

// Mailkube rejects a header value longer than 998 characters.
const MAX_HEADER_LENGTH = 998;

export class MailkubeMailer implements Mailer {
	private readonly client: Mailkube;

	private constructor(cfg: MailkubeConfig) {
		this.client = new Mailkube({
			apiKey: cfg.mailkubeApiKey,
			// An empty MAILKUBE_USER_AGENT_SUFFIX sends the SDK's own token alone.
			userAgentSuffix:
				process.env.MAILKUBE_USER_AGENT_SUFFIX ?? `kurrier/${KURRIER_VERSION}`,
		});
	}

	static from(raw: unknown): MailkubeMailer {
		const cfg = RawMailkubeConfigSchema.parse(raw);
		return new MailkubeMailer(cfg);
	}

	async verify(): Promise<VerifyResult> {
		try {
			const key = await this.client.credential.info();

			return {
				ok: true,
				message: "Mailkube API key verified",
				meta: {
					provider: "mailkube",
					send: true,
					keyId: key.keyId,
					domain: key.domain.name,
				},
			};
		} catch (err) {
			return {
				ok: false,
				message: messageOf(err, "Mailkube verify failed"),
				meta:
					err instanceof ApiError
						? {
								status: err.statusCode,
								errorName: err.errorName,
								requestId: err.requestId,
							}
						: undefined,
			};
		}
	}

	async sendTestEmail(
		to: string,
		opts?: { subject?: string; body?: string; from?: string },
	): Promise<boolean> {
		try {
			const result = await this.sendEmail([to], {
				from: opts?.from ?? `no-reply@${await this.keyDomain()}`,
				subject: opts?.subject ?? "Test email",
				text: opts?.body ?? "This is a test email from your Mailkube provider.",
				html: "",
				inReplyTo: "",
				references: [],
			});

			return result.success;
		} catch (err) {
			console.error("Mailkube sendTestEmail error", err);
			return false;
		}
	}

	async sendEmail(
		to: string[],
		opts: {
			cc?: string[];
			bcc?: string[];
			subject: string;
			text: string;
			html: string;
			from: string;
			inReplyTo: string;
			references: string[];
			headers?: Record<string, string>;
			attachments?: { name: string; content: Blob; contentType: string }[];
		},
	): Promise<{ success: boolean; MessageId?: string; error?: string }> {
		try {
			const headers: Record<string, string> = { ...opts.headers };
			if (opts.inReplyTo) headers["In-Reply-To"] = opts.inReplyTo;
			const references = fitReferences(opts.references);
			if (references) headers.References = references;

			const attachments = await Promise.all(
				(opts.attachments ?? []).map(async (a) => ({
					filename: sanitizeFilename(a.name),
					content: new Uint8Array(await a.content.arrayBuffer()),
					contentType: a.contentType || undefined,
				})),
			);

			const email = await this.client.emails.send({
				from: opts.from,
				to,
				cc: opts.cc?.length ? opts.cc : undefined,
				bcc: opts.bcc?.length ? opts.bcc : undefined,
				subject: opts.subject,
				text: opts.text || undefined,
				html: opts.html || undefined,
				headers: Object.keys(headers).length ? headers : undefined,
				attachments: attachments.length ? attachments : undefined,
			});

			return { success: true, MessageId: email.messageId ?? email.id };
		} catch (err) {
			console.error("Mailkube sendEmail error", err);
			return { success: false, error: messageOf(err, "Mailkube send failed") };
		}
	}

	async addDomain(domain: string): Promise<DomainIdentity> {
		const keyDomain = await this.keyDomain();

		if (!sameDomain(keyDomain, domain)) {
			throw new Error(`This Mailkube API key sends for ${keyDomain}`);
		}

		return verifiedDomain(keyDomain);
	}

	async verifyDomain(domain: string): Promise<DomainIdentity> {
		try {
			const keyDomain = await this.keyDomain();

			if (!sameDomain(keyDomain, domain)) {
				return {
					domain,
					status: "failed",
					dns: [],
					meta: { error: `This Mailkube API key sends for ${keyDomain}` },
				};
			}

			return verifiedDomain(domain);
		} catch (err) {
			return {
				domain,
				status: "failed",
				dns: [],
				meta: { error: messageOf(err, "Mailkube domain check failed") },
			};
		}
	}

	async removeDomain(domain: string): Promise<DomainIdentity> {
		return {
			domain,
			status: "unverified",
			dns: [],
			meta: { info: "Mailkube domains are managed in the Mailkube dashboard" },
		};
	}

	async addEmail(email: string): Promise<EmailIdentity> {
		return {
			address: email,
			ruleName: "",
			ruleSetName: "",
			created: false,
			slug: "",
		};
	}

	async removeEmail(): Promise<{ removed: boolean }> {
		return { removed: false };
	}

	private async keyDomain(): Promise<string> {
		const key = await this.client.credential.info();
		return key.domain.name;
	}
}

function sameDomain(keyDomain: string, domain: string): boolean {
	return keyDomain.toLowerCase() === domain.trim().toLowerCase();
}

function verifiedDomain(domain: string): DomainIdentity {
	return {
		domain,
		status: "verified",
		dns: [],
		meta: { info: "DNS for this domain is managed in Mailkube" },
	};
}

function fitReferences(references: string[]): string | undefined {
	const kept = [...references];
	while (kept.join(" ").length > MAX_HEADER_LENGTH) kept.shift();
	return kept.length ? kept.join(" ") : undefined;
}

function messageOf(err: unknown, fallback: string): string {
	return err instanceof Error ? err.message : fallback;
}
