import { defineEventHandler, getRouterParam, readBody } from "h3";
import {
	apiSuccess,
	apiError,
	validateApiKey,
	validateIdentityOwnership,
} from "../../../../../lib/api-helpers";
import {
	db,
	identities,
	smtpAccounts,
	providers,
	IdentityCreate,
	IdentityUpdateSchema,
} from "@db";
import { and, eq } from "drizzle-orm";

export default defineEventHandler(async (event) => {
	const { ownerId } = await validateApiKey(event);
	const id = getRouterParam(event, "id");
	if (!id) {
		return apiError(400, "INVALID_IDENTITY_ID", "Identity id is required");
	}
	const body = await readBody(event).catch(() => ({}));
	const parsed = IdentityUpdateSchema.safeParse(body);
	if (!parsed.success) {
		const issues = parsed.error.issues.map((issue) => ({
			path: issue.path.join("."),
			message: issue.message,
			code: issue.code,
		}));
		return apiError(
			400,
			"INVALID_REQUEST_BODY",
			"Invalid request body",
			issues,
		);
	}
	const identity = await validateIdentityOwnership({
		identityId: String(id),
		ownerId,
	});
	const update = parsed.data as IdentityCreate;
	if (
		(update.ownerId && update.ownerId !== ownerId) ||
		(update.workspaceId && update.workspaceId !== identity.workspaceId)
	) {
		return apiError(403, "FORBIDDEN", "Cannot reassign identity ownership");
	}
	for (const [id, table] of [
		[update.smtpAccountId, smtpAccounts],
		[update.providerId, providers],
	] as const) {
		if (!id) continue;
		const [account] = await db
			.select({ id: table.id })
			.from(table)
			.where(
				and(
					eq(table.id, id),
					eq(table.ownerId, ownerId),
					eq(table.workspaceId, identity.workspaceId),
				),
			)
			.limit(1);
		if (!account)
			return apiError(403, "FORBIDDEN", "Account not found or access denied");
	}
	const [updated] = await db
		.update(identities)
		.set(parsed.data as IdentityCreate)
		.where(eq(identities.id, String(id)))
		.returning();
	return apiSuccess(updated);
});
