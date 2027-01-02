import nodemailer, { type Transporter } from "nodemailer";
import {
	DomainIdentity,
	Mailer,
	RawSmtpConfigSchema,
	SmtpVerifyInput,
	VerifyResult,
} from "../core";
import { ImapFlow } from "imapflow";
import SMTPTransport from "nodemailer/lib/smtp-transport";

export class SmtpMailer implements Mailer {
	private transporter: Transporter;
	private imapClient: ImapFlow | null;

	private constructor(cfg: SmtpVerifyInput) {
		this.transporter = nodemailer.createTransport({
			host: cfg.host,
			port: cfg.port,
			secure: cfg.secure ?? cfg.port === 465,
			auth: cfg.auth,
			pool: cfg.pool ?? false,
		} as SMTPTransport.Options);

		this.imapClient = cfg.imap
			? new ImapFlow({
					host: cfg.imap.host,
					port: cfg.imap.port,
					secure: cfg.imap.secure,
					auth: {
						user: cfg.imap.user,
						pass: cfg.imap.pass,
					},
				})
			: null;
	}

	static from(raw: unknown): SmtpMailer {
		const cfg = RawSmtpConfigSchema.parse(raw);
		return new SmtpMailer(cfg);
	}

	async verify(): Promise<VerifyResult> {
		const meta: Record<string, unknown> = {
			send: false,
			receive: undefined,
		};

		try {
			const ok = await this.transporter.verify();
			meta.send = !!ok;

			if (this.imapClient) {
				try {
					await this.imapClient.connect();
					await this.imapClient.noop();

					meta.receive = true;
				} catch (err: any) {
					meta.receive = false;
					meta.response = err?.message ?? String(err);
				} finally {
					if (this.imapClient?.authenticated) {
						try {
							await this.imapClient.logout();
						} catch {}
					} else {
						try {
							await this.imapClient?.close();
						} catch {}
					}
				}
			}

			return {
				ok: true,
				message: "OK",
				meta,
			};
		} catch (err: any) {
			return {
				ok: false,
				message: err?.message ?? "SMTP verify failed",
				meta: {
					code: err?.code,
					response: err?.response || err?.responseText,
				},
			};
		} finally {
			try {
				(this.transporter as any).close?.();
			} catch {}
		}
	}

	async sendTestEmail(
		to: string,
		opts?: {
			subject?: string;
			body?: string;
		},
	): Promise<boolean> {
		try {
			await this.transporter.sendMail({
				from: (this.transporter.options as any).auth.user,
				to,
				subject: opts?.subject ?? "Test email",
				text:
					opts?.body ?? "This is a test email from your configured provider.",
			});

			return true;
		} catch (err) {
			console.error("sendTestEmail error", err);

			return false;
		}
	}

	async addDomain(): Promise<DomainIdentity> {
		return {
			domain: "",
			status: "unverified",
			dns: [],
			meta: {
				info: "SMTP does not support domain identities",
			},
		};
	}

	async removeDomain(): Promise<DomainIdentity> {
		return {
			domain: "",
			status: "unverified",
			dns: [],
			meta: {
				info: "SMTP does not support domain identities",
			},
		};
	}

	async verifyDomain(): Promise<DomainIdentity> {
		return {
			domain: "",
			status: "unverified",
			dns: [],
			meta: {
				info: "SMTP does not support domain identities",
			},
		};
	}

	async addEmail() {
		return {} as any;
	}

	async removeEmail() {
		return {} as any;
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
			attachments?: {
				name: string;
				content: Blob;
				contentType: string;
			}[];
		},
	): Promise<{
		success: boolean;
		MessageId?: string;
		error?: string;
	}> {
		try {
			const headerValues = [
				opts.from,
				...to,
				...(opts.cc ?? []),
				...(opts.bcc ?? []),
				opts.subject,
				opts.inReplyTo,
				...(opts.references ?? []),
				...Object.keys(opts.headers ?? {}),
				...Object.values(opts.headers ?? {}),
				...(opts.attachments ?? []).map((item) => item.name),
			];
			if (
				headerValues.some(
					(value) => typeof value === "string" && /[\r\n]/.test(value),
				)
			) {
				throw new Error("Invalid newline in mail header");
			}
			const attachments = await Promise.all(
				(opts.attachments ?? []).map(async (attachment) => ({
					filename: attachment.name,
					content: Buffer.from(await attachment.content.arrayBuffer()),
					contentType: attachment.contentType || "application/octet-stream",
				})),
			);

			const headers: Record<string, string> = { ...opts.headers };

			if (opts.inReplyTo) {
				headers["In-Reply-To"] = opts.inReplyTo;
			}

			if (opts.references?.length) {
				headers["References"] = opts.references.join(" ");
			}

			const info = await this.transporter.sendMail({
				from: opts.from,
				to,
				cc: opts.cc?.length ? opts.cc : undefined,
				bcc: opts.bcc?.length ? opts.bcc : undefined,
				subject: opts.subject,
				text: opts.text || undefined,
				html: opts.html || undefined,
				headers,
				attachments,
			});

			return {
				success: true,
				MessageId: String(info.messageId || ""),
			};
		} catch (error) {
			console.error("[smtp-mailer] sendEmail error", error);

			return {
				success: false,
				error:
					error &&
					typeof error === "object" &&
					"code" in error &&
					typeof error.code === "string"
						? error.code
						: "SmtpSendFailed",
			};
		}
	}
}
