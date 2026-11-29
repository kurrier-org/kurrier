import {
	deliverVacation,
	dispatchVacation,
	vacationHeaders,
} from "../../lib/vacation/delivery";
import { defineNitroPlugin } from "nitropack/runtime";
import {
	AddressObjectJSON,
	ComposeMode,
	getServerEnv,
	MailComposeInput,
	MailSendInput,
} from "@schema";
import { getMessageAddress, getMessageName } from "@common/mail-client";
import { generateSnippet, upsertMailboxThreadItem } from "@common";
const serverConfig = getServerEnv();
import { Worker } from "bullmq";
import {
	db,
	decryptAdminSecrets,
	draftMessages,
	identities,
	mailboxes,
	MessageAttachmentInsertSchema,
	messageAttachments,
	MessageCreate,
	MessageInsertSchema,
	messages,
	providers,
	providerSecrets,
	smtpAccounts,
	smtpAccountSecrets,
	threads,
	getSecretAdmin,
	jmapAccounts,
	microsoftAccounts,
} from "@db";
import { createMailer, getMicrosoftAccessToken } from "@providers";
import { and, eq } from "drizzle-orm";
import addressparser from "addressparser";
import { getRedis } from "../../lib/get-redis";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { s3 } from "../../lib/create-s3-client";
import MailComposer from "nodemailer/lib/mail-composer/index.js";
import { kurrierServer } from "@distribution/kurrier-server";
const connection = {
	maxRetriesPerRequest: null,
	password: serverConfig.REDIS_PASSWORD,
	host: serverConfig.REDIS_HOST || "redis",
	port: Number(serverConfig.REDIS_PORT || 6379),
};

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

type AttachmentDownload = {
	item: ReturnType<typeof MessageAttachmentInsertSchema.parse>;
	blob: Blob;
	name: string;
	sizeBytes: number;
	contentType?: string;
};

export default defineNitroPlugin(async (nitroApp) => {
	const worker = new Worker(
		"send-mail",
		async (job) => {
			switch (job.name) {
				case "send-vacation-reply":
					return deliverVacation(
						job.data.replyId,
						(payload, accepted, priorResponse) =>
							send(payload, accepted, priorResponse),
					);
				case "send-scheduled-draft":
					await processDraft(job.data);
					return { success: true };
				case "send-and-reconcile": {
					const result = await send(job.data);
					if (!result.success) {
						throw new Error(result.error ?? "Failed to send email");
					}
					return result;
				}
				default:
					return { success: true };
			}
		},
		{ connection },
	);

	worker.on("completed", (job) => {
		console.log(`[send-mail] ${job.id} completed`);
	});
	worker.on("failed", (job, err) => {
		console.error(`[send-mail] ${job?.id} failed: ${err?.message}`);
	});

	const getOriginalMessage = async (decodedForm: Record<any, any>) => {
		const [message] = await db
			.select({
				message: messages,
				mailbox: mailboxes,
				identity: identities,
				provider: providers,
				smtpAccount: smtpAccounts,
			})
			.from(messages)
			.leftJoin(mailboxes, eq(messages.mailboxId, mailboxes.id))
			.leftJoin(identities, eq(mailboxes.identityId, identities.id))
			.leftJoin(providers, eq(identities.providerId, providers.id))
			.leftJoin(smtpAccounts, eq(identities.smtpAccountId, smtpAccounts.id))
			.where(eq(messages.id, String(decodedForm.originalMessageId)));

		return message;
	};

	type GetOriginalMessageType = Awaited<ReturnType<typeof getOriginalMessage>>;

	async function ensureThreadId(
		ownerId: string,
		workspaceId: string,
		tx: DbTransaction,
	) {
		const [t] = await tx
			.insert(threads)
			.values({
				ownerId,
				workspaceId,
				lastMessageDate: new Date(),
			})
			.returning({ id: threads.id });
		return t.id;
	}

	function toAddressObj(
		input: string | string[] | null | undefined,
	): AddressObjectJSON {
		const str = Array.isArray(input) ? input.join(",") : input || "";
		const parsed = addressparser(str);
		const value = parsed.map((p) => ({
			address: p.address || null,
			name: p.name || "",
		}));
		const joined = value
			.map((v: { name: any; address: any }) =>
				v.name ? `${v.name} <${v.address ?? ""}>` : (v.address ?? ""),
			)
			.join(", ");
		return { value, html: joined, text: joined };
	}

	const processDraft = async ({
		draftMessageId,
	}: {
		draftMessageId: string;
	}) => {
		const [draft] = await db
			.select()
			.from(draftMessages)
			.where(eq(draftMessages.id, draftMessageId))
			.limit(1);

		if (!draft) throw new Error("Draft not found");

		const claimed = await db
			.update(draftMessages)
			.set({ status: "sending", updatedAt: new Date() })
			.where(
				and(
					eq(draftMessages.id, draft.id),
					eq(draftMessages.status, "scheduled"),
				),
			)
			.returning({ id: draftMessages.id });

		if (claimed.length === 0) return;

		try {
			const result = await send(draft.payload);
			if (!result.success) {
				throw new Error(result.error ?? "Failed to send email");
			}
			await db
				.update(draftMessages)
				.set({ status: "sent", updatedAt: new Date() })
				.where(eq(draftMessages.id, draft.id));
		} catch (err: any) {
			await db
				.update(draftMessages)
				.set({
					status: "failed",
					payload: {
						...draft.payload,
						__error: err?.message ? String(err.message) : String(err),
					},
					updatedAt: new Date(),
				})
				.where(eq(draftMessages.id, draft.id));

			throw err;
		}
	};

	const send = async (
		decodedForm: Record<any, unknown>,
		accepted?: (providerId?: string) => Promise<void>,
		priorResponse?: { success: boolean; error?: string; MessageId?: string },
	) => {
		let messageIdToIndex: string | undefined;

		const result = await db.transaction(async (tx) => {
			const [mailbox] = await tx
				.select({
					mailbox: mailboxes,
					identity: identities,
					provider: providers,
					smtp: smtpAccounts,
				})
				.from(mailboxes)
				.leftJoin(identities, eq(mailboxes.identityId, identities.id))
				.leftJoin(providers, eq(identities.providerId, providers.id))
				.leftJoin(smtpAccounts, eq(identities.smtpAccountId, smtpAccounts.id))
				.where(eq(mailboxes.id, String(decodedForm.sentMailboxId)));

			if (!mailbox || !mailbox.identity) {
				throw new Error("Mailbox or identity not found");
			}

			const sendWithConnectedProvider = async (input: MailSendInput) => {
				const providerType = mailbox.provider?.type ?? "smtp";
				let credentials: Record<string, unknown>;

				if (mailbox.identity.metaData?.provider === "microsoft") {
					const [account] = await tx
						.select()
						.from(microsoftAccounts)
						.where(eq(microsoftAccounts.identityId, mailbox.identity.id))
						.limit(1);

					if (!account) {
						throw new Error("Microsoft account not found");
					}

					const accessToken = await getMicrosoftAccessToken(account.id);

					return createMailer("smtp", {
						SMTP_HOST: "smtp.office365.com",
						SMTP_PORT: 587,
						SMTP_SECURE: "false",
						SMTP_USERNAME: mailbox.identity.value,
						SMTP_ACCESS_TOKEN: accessToken,
					}).sendEmail(input.to, input.opts);
				}

				if (providerType === "jmap") {
					const [jmapAccount] = await tx
						.select()
						.from(jmapAccounts)
						.where(
							and(
								eq(jmapAccounts.identityId, mailbox.identity.id),
								eq(jmapAccounts.workspaceId, mailbox.identity.workspaceId),
							),
						)
						.limit(1);

					if (!jmapAccount) {
						throw new Error("JMAP account not found for identity");
					}

					const { vault } = await getSecretAdmin(jmapAccount.tokenSecretId);

					credentials = {
						token: vault.decrypted_secret,
						sessionUrl: jmapAccount.sessionUrl,
						accountId: jmapAccount.accountId,
						username: jmapAccount.username,
					};
				} else {
					const [secrets] = mailbox.identity.providerId
						? await decryptAdminSecrets({
								linkTable: providerSecrets,
								foreignCol: providerSecrets.providerId,
								secretIdCol: providerSecrets.secretId,
								ownerId: mailbox.identity.ownerId,
								parentId: String(mailbox.identity.providerId),
							})
						: await decryptAdminSecrets({
								linkTable: smtpAccountSecrets,
								foreignCol: smtpAccountSecrets.accountId,
								secretIdCol: smtpAccountSecrets.secretId,
								ownerId: mailbox.identity.ownerId,
								parentId: String(mailbox.identity.smtpAccountId),
							});

					credentials = secrets?.vault?.decrypted_secret
						? JSON.parse(secrets.vault.decrypted_secret)
						: {};
				}

				return createMailer(providerType, credentials).sendEmail(
					input.to,
					input.opts,
				);
			};

			const attachmentBlobs = await fetchAttachmentBlobs(
				decodedForm.attachments as string,
			);

			function recipientArray(value: unknown, field: string): string[] {
				if (
					value === undefined ||
					value === null ||
					(typeof value === "string" && !value.trim())
				) {
					return [];
				}

				const entries = Array.isArray(value) ? value : [value];

				return entries.map((entry, index) => {
					if (typeof entry !== "string" || !entry.trim()) {
						throw new Error(`Invalid ${field} recipient at index ${index}`);
					}

					return entry.trim();
				});
			}

			const data: MailComposeInput = {
				messageId: String(decodedForm.messageId ?? ""),
				to: recipientArray(decodedForm.to, "To"),
				cc: recipientArray(decodedForm.cc, "Cc"),
				bcc: recipientArray(decodedForm.bcc, "Bcc"),
				subject: (decodedForm.subject as string) || undefined,
				text: (decodedForm.text as string) || undefined,
				html: (decodedForm.html as string) || undefined,
				mode: (decodedForm.mode as ComposeMode) || "new",
			};

			let origRow: GetOriginalMessageType | null = null;
			if (
				(data.mode === "reply" || data.mode === "forward") &&
				decodedForm.originalMessageId
			) {
				origRow = await getOriginalMessage(decodedForm);
			}

			// Accepted mail needs only a sent copy. If the original was deleted,
			// reconcile it as a standalone message without submitting it again.
			if (priorResponse && data.mode === "reply" && !origRow?.message) {
				data.mode = "new";
			}

			const attrs = await generateMailAttrs({
				data,
				orig: origRow,
			});

			const { subject, text, html } = accepted
				? {
						subject: String(decodedForm.subject),
						text: String(decodedForm.text),
						html: "",
					}
				: attrs;
			const mailboxIdForMessage = String(decodedForm.sentMailboxId);

			let threadIdForMessage: string;

			if (data.mode === "reply") {
				if (!origRow?.message) throw new Error("Original message not found");
				threadIdForMessage = origRow.message.threadId;
			} else {
				threadIdForMessage = await ensureThreadId(
					mailbox.identity.ownerId,
					mailbox.mailbox.workspaceId,
					tx,
				);
			}

			const inReplyTo =
				data.mode === "reply" && origRow?.message
					? origRow.message.messageId
					: null;

			const references =
				data.mode === "reply" && origRow?.message
					? Array.from(
							new Set(
								[
									...(Array.isArray(origRow.message.references)
										? origRow.message.references
										: []),
									origRow.message.messageId ?? null,
								].filter(Boolean),
							),
						).slice(-30)
					: [];

			const newMessageBody = MessageInsertSchema.parse({
				mailboxId: mailboxIdForMessage,
				workspaceId: mailbox.mailbox.workspaceId,
				threadId: threadIdForMessage,
				messageId: "PLACEHOLDER",
				inReplyTo: inReplyTo ?? undefined,
				references,
				hasAttachments: attachmentBlobs.length > 0,
				to: toAddressObj(data.to || []),
				from: mailbox.identity.value,
				cc: toAddressObj(data?.cc || []),
				bcc: toAddressObj(data.bcc || []),
				snippet: generateSnippet(text || html || ""),
				subject,
				text,
				html,
				ownerId: mailbox.identity.ownerId,
				seen: true,
				headersJson: accepted ? vacationHeaders : undefined,
			});
			if (decodedForm.apiMessageId) {
				newMessageBody.id = String(decodedForm.apiMessageId);
			}

			const input: MailSendInput = {
				to: data.to,
				opts: {
					from: mailbox.identity.value,
					cc: data.cc ?? [],
					bcc: data.bcc ?? [],
					headers: accepted ? vacationHeaders : undefined,
					subject: String(newMessageBody.subject),
					text: newMessageBody.text ?? "",
					html: newMessageBody.html ?? "",
					inReplyTo: inReplyTo ?? "",
					references,
					attachments: attachmentBlobs.map((attachment) => ({
						name: attachment.name,
						content: attachment.blob,
						contentType: String(attachment.item.contentType),
					})),
				},
			};

			const hookResult = priorResponse
				? undefined
				: await kurrierServer.hooks.run("mail.beforeSend", {
						workspaceId: mailbox.mailbox.workspaceId,
						identityId: mailbox.identity.id,
						input,
					});

			if (
				mailbox.identity.metaData?.provider === "kurrier-mail" &&
				hookResult === undefined
			) {
				throw new Error(
					"Kurrier Mail sending is unavailable for this identity",
				);
			}

			const mailerResponse =
				priorResponse ?? hookResult ?? (await sendWithConnectedProvider(input));

			if (mailerResponse.success) {
				if (accepted) await accepted(mailerResponse.MessageId);
				const messageId =
					(decodedForm.rfc822MessageId as string | undefined) ||
					String(mailerResponse.MessageId);

				const parsedMessage = MessageInsertSchema.parse({
					...newMessageBody,
					// messageId: String(mailerResponse.MessageId) || `msg-${Date.now()}`,
					messageId,
				});

				const [newMessage] = await tx
					.insert(messages)
					.values(parsedMessage as MessageCreate)
					.returning();

				const emlBuffer = await buildEmlBuffer({
					headers: accepted ? vacationHeaders : undefined,
					// messageId: String(mailerResponse.MessageId) || `msg-${Date.now()}`,
					messageId,
					from: mailbox.identity.value,
					to: data.to || [],
					cc: data.cc || [],
					bcc: data.bcc || [],
					subject: String(newMessage.subject || "(no subject)"),
					text: newMessage.text,
					html: newMessage.html,
					inReplyTo,
					references,
					attachments: attachmentBlobs,
				});
				const rawStorageKey = `eml/${newMessage.ownerId}/${newMessage.mailboxId}/${newMessage.id}.eml`;
				await s3.send(
					new PutObjectCommand({
						Bucket: serverConfig.S3_BUCKET,
						Key: rawStorageKey,
						Body: emlBuffer,
						ContentType: "message/rfc822",
					}),
				);
				await tx
					.update(messages)
					.set({
						rawStorageKey,
						sizeBytes: emlBuffer.length,
					})
					.where(eq(messages.id, newMessage.id));

				for (const attachmentBlob of attachmentBlobs) {
					await tx.insert(messageAttachments).values({
						...attachmentBlob.item,
						ownerId: newMessage.ownerId,
						workspaceId: mailbox.mailbox.workspaceId,
						messageId: newMessage.id,
					});
				}

				await upsertMailboxThreadItem(newMessage.id, tx);

				messageIdToIndex = newMessage.id;
			} else {
				return {
					success: false,
					error: `Failed to send email: ${mailerResponse.error ?? "Unknown error"}`,
				};
			}
			return { success: true };
		});

		if (
			result.success &&
			messageIdToIndex &&
			decodedForm.appendToSent === true
		) {
			try {
				const { smtpQueue } = await getRedis();

				await smtpQueue.add(
					"imap:append-sent",
					{ messageId: messageIdToIndex },
					{
						jobId: `append-sent-${messageIdToIndex}`,
						attempts: 3,
						backoff: {
							type: "exponential",
							delay: 2000,
						},
					},
				);
			} catch (error) {
				console.error(
					"[send-mail] Sent message saved, but IMAP APPEND could not be queued",
					{ messageId: messageIdToIndex, error },
				);
			}
		}

		if (result.success && messageIdToIndex) {
			try {
				const { searchIngestQueue } = await getRedis();
				await searchIngestQueue.add(
					"add",
					{ messageId: messageIdToIndex },
					{ removeOnComplete: true },
				);
			} catch (error) {
				console.error(
					"[send-mail] Message saved, but search indexing could not be queued",
					{ messageId: messageIdToIndex, error },
				);
			}
		}
		return result;
	};

	const generateMailAttrs = async ({
		data,
		orig,
	}: {
		data: MailComposeInput;
		orig: GetOriginalMessageType | null;
	}) => {
		if (!orig) {
			return {
				subject: data.subject ?? "(no subject)",
				text: data.text ?? "",
				html: data.html ?? "",
			};
		}
		const isReply = data.mode === "reply";
		const isForward = data.mode === "forward";
		const hasOrig = Boolean(orig?.message);

		const origMsg = orig?.message ?? null;

		const fromNameStr = hasOrig ? getMessageName(origMsg!, "from") || "" : "";
		const fromAddrStr = hasOrig
			? getMessageAddress(origMsg!, "from") || ""
			: "";

		// Prefer RFC822 Date, then createdAt, else empty
		const rawDate: Date | null =
			hasOrig && (origMsg!.date ?? origMsg!.createdAt)
				? (origMsg!.date ?? origMsg!.createdAt)!
				: null;

		// Human-friendly fallback
		const origDateLabel = rawDate
			? new Date(rawDate).toLocaleString(undefined, {
					year: "numeric",
					month: "short",
					day: "2-digit",
					hour: "2-digit",
					minute: "2-digit",
				})
			: "";

		const origHtml = hasOrig ? origMsg!.html || origMsg!.textAsHtml || "" : "";
		const origText = hasOrig ? origMsg!.text || "" : "";

		const baseSubj = (data.subject ?? "").trim();
		let subject = baseSubj;
		if (isReply && hasOrig) {
			const s = (origMsg!.subject ?? "").trim();
			subject = s.startsWith("Re:") ? s : `Re: ${s || "(no subject)"}`;
		} else if (isForward && hasOrig) {
			const s = (origMsg!.subject ?? "").trim();
			subject = s.startsWith("Fwd:") ? s : `Fwd: ${s || "(no subject)"}`;
		} else if (!baseSubj) {
			subject = "(no subject)";
		}

		// Quoted blocks (only with original)
		const quotedText = hasOrig
			? `On ${origDateLabel}, ${fromNameStr} <${fromAddrStr}> wrote:\n${origText}`
			: "";

		const quotedHtml = hasOrig
			? `<hr>
<p>On ${origDateLabel}, ${fromNameStr} &lt;${fromAddrStr}&gt; wrote:</p>
<blockquote style="border-left:2px solid #ccc;margin:0;padding-left:8px;">
  ${origHtml || `<pre style="white-space:pre-wrap;margin:0;">${origText}</pre>`}
</blockquote>`
			: "";

		const text = isReply
			? `${data.text ?? ""}${hasOrig ? `\n\n${quotedText}` : ""}`
			: isForward
				? `${data.text ?? ""}${hasOrig ? `\n\nForwarded message:\n${quotedText}` : ""}`
				: (data.text ?? "");

		const html = isReply
			? `${data.html ?? ""}${quotedHtml}`
			: isForward
				? `${data.html ?? ""}${hasOrig ? `<p>Forwarded message:</p>${quotedHtml}` : ""}`
				: (data.html ?? "");

		return { subject, text, html };
	};

	async function streamToBuffer(stream: any): Promise<Buffer> {
		return await new Promise((resolve, reject) => {
			const chunks: any[] = [];
			stream.on("data", (chunk: any) => chunks.push(chunk));
			stream.on("error", reject);
			stream.on("end", () => resolve(Buffer.concat(chunks)));
		});
	}

	async function fetchAttachmentBlobs(
		attachmentsString: string,
	): Promise<AttachmentDownload[]> {
		let attachments: unknown = [];
		try {
			attachments = attachmentsString ? JSON.parse(attachmentsString) : [];
		} catch (error) {
			console.error("fetchAttachmentBlobs error:", error);

			throw new Error(
				"Could not load email attachments. Email was not sent. Please try again.",
			);
		}

		const list = Array.isArray(attachments) ? attachments : [];
		const candidates = list.filter((a: any) => a && a.path);

		if (candidates.length === 0) return [];

		try {
			const downloads = await Promise.all(
				candidates.map(async (attachment: any): Promise<AttachmentDownload> => {
					const command = new GetObjectCommand({
						Bucket: serverConfig.S3_BUCKET,
						Key: String(attachment.path),
					});

					const response = await s3.send(command);

					if (!response.Body) {
						throw new Error(`Failed to download "${attachment.path}"`);
					}

					const buffer = await streamToBuffer(response.Body);

					const item = MessageAttachmentInsertSchema.parse(attachment);
					const uint8 = new Uint8Array(buffer);

					return {
						item,
						blob: new Blob([uint8], {
							type: String(
								attachment.contentType || "application/octet-stream",
							),
						}),
						name: String(attachment.filenameOriginal || "attachment"),
						sizeBytes: buffer.length,
					};
				}),
			);

			return downloads;
		} catch (error) {
			console.error("fetchAttachmentBlobs error:", error);
			throw new Error(
				"Could not load email attachments. Email was not sent. Please try again.",
			);
		}
	}

	async function blobToBuffer(blob: Blob) {
		return Buffer.from(await blob.arrayBuffer());
	}

	async function buildEmlBuffer(opts: {
		headers?: Record<string, string>;
		messageId: string;
		from: string;
		to: string[];
		cc?: string[];
		bcc?: string[];
		subject: string;
		text?: string | null;
		html?: string | null;
		inReplyTo?: string | null;
		references?: string[];
		attachments: AttachmentDownload[];
	}) {
		const composer = new MailComposer({
			headers: opts.headers,
			messageId: opts.messageId,
			from: opts.from,
			to: opts.to,
			cc: opts.cc,
			bcc: opts.bcc,
			subject: opts.subject,
			text: opts.text || "",
			html: opts.html || "",
			inReplyTo: opts.inReplyTo || undefined,
			references: opts.references?.length ? opts.references : undefined,
			attachments: await Promise.all(
				opts.attachments.map(async (att) => ({
					filename: att.name,
					content: await blobToBuffer(att.blob),
					contentType: String(
						att.item.contentType || "application/octet-stream",
					),
				})),
			),
		});

		return await new Promise<Buffer>((resolve, reject) => {
			composer.compile().build((err, message) => {
				if (err) reject(err);
				else resolve(message);
			});
		});
	}

	let dispatching = false;
	const dispatchTimer = setInterval(async () => {
		if (dispatching) return;
		dispatching = true;
		try {
			const { sendMailQueue } = await getRedis();
			await dispatchVacation(sendMailQueue);
		} catch (error) {
			console.error("[vacation] dispatch failed", error);
		} finally {
			dispatching = false;
		}
	}, 5000);
	nitroApp.hooks.hookOnce("close", () => clearInterval(dispatchTimer));

	nitroApp.hooks.hookOnce("close", async () => {
		console.log("Closing nitro server...");
		console.log("Task is done!");
		try {
			await worker.close();
		} catch (err: any) {
			console.error("Error closing send mail worker:", err?.message ?? err);
		}
	});
});
