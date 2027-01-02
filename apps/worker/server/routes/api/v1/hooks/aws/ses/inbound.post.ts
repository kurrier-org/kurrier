import { defineEventHandler, readRawBody } from "h3";
import {
	db,
	decryptAdminSecrets,
	mailboxes,
	providers,
	providerSecrets,
} from "@db";
import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";

import { simpleParser } from "mailparser";
import { eq } from "drizzle-orm";
import { parseAndStoreEmail } from "../../../../../../../lib/message-payload-parser";
import MessageValidator from "sns-validator";
const snsValidator = new MessageValidator();
async function verifySnsMessage(message: unknown): Promise<void> {
	await new Promise<void>((resolve, reject) => {
		snsValidator.validate(message as object, (error: Error | null) =>
			error ? reject(error) : resolve(),
		);
	});
}
function isSafeSnsSubscribeUrl(value: unknown): value is string {
	if (typeof value !== "string") return false;
	try {
		const url = new URL(value);
		if (url.protocol !== "https:") {
			return false;
		}
		return (
			/^sns\.[a-z0-9-]+\.amazonaws\.com$/.test(url.hostname) ||
			/^sns\.[a-z0-9-]+\.amazonaws\.com\.cn$/.test(url.hostname)
		);
	} catch {
		return false;
	}
}

export default defineEventHandler(async (event) => {
	try {
		const raw = (await readRawBody(event)) || "";
		const sns = JSON.parse(raw as string);

		await verifySnsMessage(sns);

		// 1) One-time SNS handshake
		if (sns?.Type === "SubscriptionConfirmation" && sns.SubscribeURL) {
			if (!isSafeSnsSubscribeUrl(sns.SubscribeURL)) {
				throw new Error("Invalid SNS SubscribeURL");
			}
			await $fetch(sns.SubscribeURL, {
				method: "GET",
				redirect: "error",
			});
			console.log("[Webhook] SNS subscription confirmed");
			return { ok: true };
		}

		// 2) Normal notifications (S3 → SNS). We expect Message to be the S3 event JSON
		if (sns?.Type === "Notification" && sns?.Message) {
			const msg =
				typeof sns.Message === "string" ? JSON.parse(sns.Message) : sns.Message;
			const rec = msg?.Records?.[0];
			if (!rec || rec.eventSource !== "aws:s3") {
				console.log("[Webhook] Non-S3 notification, ignoring.");
				return { ok: true };
			}

			const bucket: string = rec.s3?.bucket?.name;
			const key: string = decodeURIComponent(rec.s3?.object?.key || "");
			// const size: number = rec.s3?.object?.size ?? 0;

			const [, ownerId, providerId, identityId, emlId] = key.split("/");
			const [secrets] = await decryptAdminSecrets({
				linkTable: providerSecrets,
				foreignCol: providerSecrets.providerId,
				secretIdCol: providerSecrets.secretId,
				ownerId,
				parentId: providerId,
			});

			const vaultValues = secrets?.vault?.decrypted_secret
				? JSON.parse(secrets.vault.decrypted_secret)
				: {};

			const s3 = new S3Client({
				region: vaultValues.SES_REGION,
				credentials: {
					accessKeyId: vaultValues.SES_ACCESS_KEY_ID,
					secretAccessKey: vaultValues.SES_SECRET_ACCESS_KEY,
				},
			});

			const getObj = await s3.send(
				new GetObjectCommand({ Bucket: bucket, Key: key }),
			);
			const rawEmail = (await getObj?.Body?.transformToString("utf-8")) || "";

			const parsed = await simpleParser(rawEmail);
			const headers = parsed.headers as Map<string, any>;

			const userMailboxes = await db
				.select()
				.from(mailboxes)
				.where(eq(mailboxes.identityId, identityId));

			const inbox = userMailboxes.find((m) => m.kind === "inbox");
			const spamMb = userMailboxes.find((m) => m.kind === "spam");
			// const junkMb = userMailboxes.find(m => m.kind === "junk");
			const [provider] = await db
				.select()
				.from(providers)
				.where(eq(providers.id, providerId));

			if (!inbox)
				// throw new Error("No inbox mailbox found for identity " + identityId);
				return;
			if (!spamMb)
				// throw new Error("No spam mailbox found for identity " + identityId);
				return;
			if (!provider) throw new Error("No provider found for id " + providerId);

			let providerSaysSpam = false;
			if (provider?.type === "ses") {
				const spamVerdict = String(headers.get("x-ses-spam-verdict") ?? "")
					.trim()
					.toUpperCase();
				const virusVerdict = String(headers.get("x-ses-virus-verdict") ?? "")
					.trim()
					.toUpperCase();
				// mark as spam if either is not PASS
				providerSaysSpam =
					(spamVerdict !== "" && spamVerdict !== "PASS") ||
					(virusVerdict !== "" && virusVerdict !== "PASS");
			}

			const authRes = String(headers.get("authentication-results") ?? "");
			const spfFail = /spf=\s*fail/i.test(authRes);
			const dkimFail = /dkim=\s*fail/i.test(authRes);
			const dmarcFail = /dmarc=\s*fail/i.test(authRes);
			const authSaysJunk = (spfFail && dkimFail && dmarcFail) || dmarcFail;

			console.log("providerSaysSpam", providerSaysSpam);
			console.log("authSaysJunk", authSaysJunk);

			let targetMailboxId = inbox.id;
			if (providerSaysSpam && spamMb) {
				targetMailboxId = spamMb.id;
			}

			await parseAndStoreEmail(rawEmail, {
				ownerId,
				workspaceId: provider.workspaceId,
				mailboxId: targetMailboxId,
				rawStorageKey: key, // S3 key
				emlKey: emlId,
			});

			// Optional: fetch the raw RFC822 now (you can move this to a worker if preferred)
			// const obj = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
			// const rawEmail = await obj.Body?.transformToString(); // Node 18+ SDK helper
			// TODO: enqueue or parse with `mailparser` here

			// TODO: insert a lightweight row to your DB linking to {bucket, key}
			// (so the UI can list messages immediately while a worker parses content)

			return { ok: true };
		}

		// 3) Anything else
		console.log("[Webhook] Ignored payload shape.");
		return { ok: true };
	} catch (err) {
		console.error("[Webhook] Error:", err);
		return { ok: true };
	}
});
