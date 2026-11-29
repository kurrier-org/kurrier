import { db, identities, mailboxes, providers } from "@db";
import { and, eq, sql } from "drizzle-orm";
import {
	defineEventHandler,
	getHeader,
	readBody,
	readMultipartFormData,
	setResponseStatus,
} from "h3";
import { simpleParser } from "mailparser";
import { v4 as uuidv4 } from "uuid";
import { parseAndStoreEmail } from "../../../../../../lib/message-payload-parser";
import { resolveMailgunRecipient } from "../../../../../../lib/vacation/mailgun-recipient";
import { validMailgunSignature } from "../../../../../../lib/vacation/mailgun-signature";

export default defineEventHandler(async (event) => {
	try {
		const multipart = getHeader(event, "content-type")?.startsWith(
			"multipart/form-data",
		);
		const body = multipart
			? Object.fromEntries(
					((await readMultipartFormData(event)) ?? [])
						.filter((part) => part.name)
						.map((part) => [part.name!, part.data.toString("utf8")]),
				)
			: await readBody(event);
		const trusted = validMailgunSignature(
			body,
			process.env.MAILGUN_WEBHOOK_SIGNING_KEY,
		);
		const rawMime = body["body-mime"];
		if (typeof rawMime !== "string" || !rawMime) {
			setResponseStatus(event, 406);
			return { ok: false, error: "Missing MIME message" };
		}
		const parsed = await simpleParser(rawMime);

		const identity = await resolveMailgunRecipient(
			body.recipient,
			async (address) => {
				const rows = await db
					.select({ identity: identities })
					.from(identities)
					.innerJoin(
						providers,
						and(
							eq(providers.id, identities.providerId),
							eq(providers.workspaceId, identities.workspaceId),
						),
					)
					.where(
						and(
							sql`lower(${identities.value}) = ${address}`,
							eq(identities.kind, "email"),
							eq(providers.type, "mailgun"),
						),
					)
					.limit(2);
				return rows.map((row) => row.identity);
			},
		);

		if (!identity) {
			// Mailgun treats 406 as a permanent rejection, unlike retryable failures.
			setResponseStatus(event, 406);
			return {
				ok: false,
				error: "No unique Mailgun identity for envelope recipient",
			};
		}

		const emlId = uuidv4();

		// Define your raw storage key directly
		const rawStorageKey = `eml/${identity.ownerId}/${emlId}`;

		const headers = parsed.headers as Map<string, any>;

		const userMailboxes = await db
			.select()
			.from(mailboxes)
			.where(
				and(
					eq(mailboxes.identityId, identity.id),
					eq(mailboxes.workspaceId, identity.workspaceId),
				),
			);

		const inbox = userMailboxes.find((m) => m.kind === "inbox");
		const spamMb = userMailboxes.find((m) => m.kind === "spam");

		const mailgunFlag: string = String(
			headers.get("x-mailgun-sflag") ?? "",
		).toLowerCase();
		const mailgunSaysSpam: boolean = mailgunFlag === "yes";

		const authRes: string = String(headers.get("authentication-results") ?? "");
		const spfFail: boolean = /spf=\s*fail/i.test(authRes);
		const dkimFail: boolean = /dkim=\s*fail/i.test(authRes);
		const dmarcFail: boolean = /dmarc=\s*fail/i.test(authRes);

		const authSaysJunk: boolean =
			mailgunSaysSpam || (spfFail && dkimFail && dmarcFail) || dmarcFail;

		const receivingMailbox = authSaysJunk ? spamMb : inbox;
		if (!receivingMailbox) {
			setResponseStatus(event, 503);
			return { ok: false, error: "Receiving mailbox not found" };
		}

		await parseAndStoreEmail(rawMime, {
			vacationSource: {
				trusted,
				envelopeSender:
					typeof body.sender === "string" ? body.sender : undefined,
			},
			ownerId: identity.ownerId,
			workspaceId: identity.workspaceId,
			mailboxId: receivingMailbox.id,
			rawStorageKey,
			emlKey: emlId,
		});

		return { ok: true };
	} catch (err) {
		console.error("[Webhook] Mailgun inbound error", err);
		setResponseStatus(event, 503);
		return { ok: false };
	}
});
