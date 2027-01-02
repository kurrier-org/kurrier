import { PgDatabase } from "drizzle-orm/pg-core";
import { and, eq, or, sql } from "drizzle-orm";
import { jwtDecode, JwtPayload } from "jwt-decode";
import { db, db_rls } from "./init-db";
import { jwtVerify } from "jose";
import { workspaceMembers, workspaces } from "./schema";

export function decode(accessToken: string) {
	try {
		return jwtDecode<JwtPayload & { role: string }>(accessToken);
	} catch {
		return { role: "anon" } as JwtPayload & { role: string };
	}
}

type Token = {
	sub?: string;
	iat?: number;
	workspace_id?: string;
};

export function createDrizzle<Database extends PgDatabase<any, any, any>>(
	token: Token,
	ctx: { workspaceId?: string },
	{ admin, client }: { admin: Database; client: Database },
) {
	return {
		admin,
		rls: (async (transaction, ...rest) => {
			return client.transaction(
				async (tx) => {
					const claims: Token = {
						...token,
						workspace_id: ctx.workspaceId ?? token.workspace_id,
					};

					if (claims.sub) {
						await tx.execute(
							sql`select set_config('request.jwt.claim.sub', ${claims.sub}, true)`,
						);
					}

					if (claims.workspace_id) {
						await tx.execute(
							sql`select set_config('request.jwt.claim.workspace_id', ${claims.workspace_id}, true)`,
						);
					}

					return transaction(tx);
				},
				...rest,
			);
		}) as typeof client.transaction,
	};
}

export async function createDrizzleClientInstance(
	session: string,
	ctx: { workspaceId?: string },
) {
	const secret = process.env.JWT_SECRET;
	if (!secret || !session) throw new Error("Not authenticated");
	const { payload } = await jwtVerify(
		session,
		new TextEncoder().encode(secret),
		{ algorithms: ["HS256"] },
	);
	if (!payload.sub) throw new Error("Not authenticated");
	if (ctx.workspaceId) {
		const [workspace] = await db
			.select({ id: workspaces.id })
			.from(workspaces)
			.leftJoin(
				workspaceMembers,
				eq(workspaceMembers.workspaceId, workspaces.id),
			)
			.where(
				and(
					eq(workspaces.id, ctx.workspaceId),
					or(
						eq(workspaces.ownerId, payload.sub),
						eq(workspaceMembers.userId, payload.sub),
					),
				),
			)
			.limit(1);
		if (!workspace) throw new Error("Workspace not found or access denied");
	}
	return createDrizzle({ sub: payload.sub }, ctx, {
		admin: db,
		client: db_rls,
	});
}
