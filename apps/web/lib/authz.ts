import "server-only";

import {
	identities,
	mailboxes,
	mailboxThreads,
	messageAttachments,
	messages,
	smtpAccounts,
} from "@db";
import { and, eq, inArray } from "drizzle-orm";
import { getWorkspaceRole, rlsClient } from "@/lib/actions/clients";
import { isSignedIn } from "@/lib/auth-internal";

export async function assertIdentityAccess(id: string, publicId = false) {
	const rls = await rlsClient();
	const [identity] = await rls((tx) =>
		tx
			.select()
			.from(identities)
			.where(eq(publicId ? identities.publicId : identities.id, id))
			.limit(1),
	);
	if (!identity) throw new Error("Identity not found or access denied");
	return identity;
}

export async function assertMailboxAccess(id: string) {
	const rls = await rlsClient();
	const [row] = await rls((tx) =>
		tx
			.select({ mailbox: mailboxes })
			.from(mailboxes)
			.innerJoin(identities, eq(identities.id, mailboxes.identityId))
			.where(eq(mailboxes.id, id))
			.limit(1),
	);
	if (!row) throw new Error("Mailbox not found or access denied");
	return row.mailbox;
}

export async function assertThreadsInMailbox(ids: string[], mailboxId: string) {
	await assertMailboxAccess(mailboxId);
	const requested = [...new Set(ids)];
	if (!requested.length) throw new Error("No threads selected");
	const rls = await rlsClient();
	const rows = await rls((tx) =>
		tx
			.select({ id: mailboxThreads.threadId })
			.from(mailboxThreads)
			.where(
				and(
					eq(mailboxThreads.mailboxId, mailboxId),
					inArray(mailboxThreads.threadId, requested),
				),
			),
	);
	if (new Set(rows.map((row) => row.id)).size !== requested.length) {
		throw new Error("Thread not found or access denied");
	}
}

export async function assertMessageAccess(id: string) {
	const rls = await rlsClient();
	const [row] = await rls((tx) =>
		tx
			.select({ message: messages })
			.from(messages)
			.innerJoin(mailboxes, eq(mailboxes.id, messages.mailboxId))
			.innerJoin(identities, eq(identities.id, mailboxes.identityId))
			.where(eq(messages.id, id))
			.limit(1),
	);
	if (!row) throw new Error("Message not found or access denied");
	return row.message;
}

export async function assertOwnedSmtpAccount(id: string) {
	const user = await isSignedIn();
	if (!user) throw new Error("Not authenticated");
	const rls = await rlsClient();
	const [account] = await rls((tx) =>
		tx
			.select()
			.from(smtpAccounts)
			.where(and(eq(smtpAccounts.id, id), eq(smtpAccounts.ownerId, user.id)))
			.limit(1),
	);
	if (!account) throw new Error("SMTP account not found or access denied");
	return account;
}

export async function assertStorageKeyAccess(key: string) {
	const user = await isSignedIn();
	if (!user) throw new Error("Not authenticated");
	const rls = await rlsClient();
	if (
		typeof key !== "string" ||
		key.split("/").some((part) => part === "." || part === "..") ||
		key.includes("\\")
	) {
		throw new Error("Invalid storage key");
	}
	if (key.startsWith(`private/${user.id}/`)) return;
	const [attachment] = await rls((tx) =>
		tx
			.select({ messageId: messageAttachments.messageId })
			.from(messageAttachments)
			.where(eq(messageAttachments.path, key))
			.limit(1),
	);
	if (!attachment) throw new Error("Attachment not found or access denied");
	await assertMessageAccess(attachment.messageId);
}

export async function assertIdentityManagement(id: string) {
	const identity = await assertIdentityAccess(id);
	const user = await isSignedIn();
	const role = await getWorkspaceRole();
	if (
		!user ||
		(identity.ownerId !== user.id && role !== "owner" && role !== "admin")
	) {
		throw new Error("Identity management access denied");
	}
	return identity;
}
