import {
	createDrizzleClientInstance,
	workspaceMembers,
	workspaces,
	WorkspaceRolesList,
	type WorkspaceRole,
} from "@db";
import { and, eq, or } from "drizzle-orm";
import { cookies } from "next/headers";
import { currentSession, isSignedIn } from "@/lib/auth-internal";

export const getWorkspaceId = async () => {
	const cookieStore = await cookies();
	const id = cookieStore.get("workspaceId");
	return String(id?.value);
};

export const getWorkspacePublicId = async () => {
	const cookieStore = await cookies();
	const id = cookieStore.get("workspacePublicId");
	return String(id?.value);
};

export const getWorkspaceRole = async (): Promise<WorkspaceRole | null> => {
	const user = await isSignedIn();
	if (!user) return null;
	const workspaceId = await getWorkspaceId();
	const { db } = await import("@db");
	const [membership] = await db
		.select({ role: workspaceMembers.role })
		.from(workspaceMembers)
		.where(
			and(
				eq(workspaceMembers.workspaceId, workspaceId),
				eq(workspaceMembers.userId, user.id),
			),
		)
		.limit(1);
	return membership?.role ?? null;
};

export const rlsClient = async () => {
	const cookieStore = await cookies();
	const workspaceId = cookieStore.get("workspaceId")?.value;
	if (!workspaceId) throw new Error("No workspace selected");

	return rlsClientForWorkspace(workspaceId);
};

export const requireWorkspaceAccess = async (workspaceId: string) => {
	const session = await currentSession();
	const user = await isSignedIn();
	const userId = user?.id;
	if (!userId) throw new Error("Not authenticated");

	const { admin } = await createDrizzleClientInstance(session, {});

	const rows = await admin
		.select({ id: workspaces.id })
		.from(workspaces)
		.leftJoin(workspaceMembers, eq(workspaceMembers.workspaceId, workspaces.id))
		.where(
			and(
				eq(workspaces.id, workspaceId),
				or(eq(workspaces.ownerId, userId), eq(workspaceMembers.userId, userId)),
			),
		)
		.limit(1);

	if (!rows.length) throw new Error("Workspace not found or no access");

	return session;
};

export const rlsClientForWorkspace = async (workspaceId: string) => {
	const session = await requireWorkspaceAccess(workspaceId);
	const { rls } = await createDrizzleClientInstance(session, {
		workspaceId,
	});

	return rls;
};

// <<<<<<< HEAD
// import { createDrizzleClientInstance, workspaceMembers, workspaces } from "@db";
// import { and, eq, or } from "drizzle-orm";
// import { cookies } from "next/headers";
// import { currentSession, isSignedIn } from "@/lib/auth-internal";
// =======
// import {currentSession, isSignedIn} from "@/lib/auth-internal";
// import {createDrizzleClientInstance, workspaceMembers, workspaces, WorkspaceRolesList} from "@db";
// import type {WorkspaceRole} from "@db";
// import {cookies} from "next/headers";
// import {and, eq, or} from "drizzle-orm";
//
// >>>>>>> main
//
// export const getWorkspaceId = async () => {
// 	const cookieStore = await cookies();
// 	const id = cookieStore.get("workspaceId");
// 	return String(id?.value);
// };
//
// export const getWorkspacePublicId = async () => {
// 	const cookieStore = await cookies();
// 	const id = cookieStore.get("workspacePublicId");
// 	return String(id?.value);
// };
//
// <<<<<<< HEAD
// export const getWorkspaceRole = async () => {
// 	const cookieStore = await cookies();
// 	const id = cookieStore.get("workspaceRole");
// 	return String(id?.value);
// =======
// export const getWorkspaceRole = async (): Promise<WorkspaceRole | null> => {
// 	const cookieStore = await cookies()
// 	const role = cookieStore.get('workspaceRole')?.value;
// 	return WorkspaceRolesList.find((r) => r === role) ?? null;
// >>>>>>> main
// };
//
// export const rlsClient = async () => {
// 	const cookieStore = await cookies();
// 	const workspaceId = cookieStore.get("workspaceId")?.value;
// 	if (!workspaceId) throw new Error("No workspace selected");
//
// 	return rlsClientForWorkspace(workspaceId);
// };
//
// export const requireWorkspaceAccess = async (workspaceId: string) => {
// 	const session = await currentSession();
// 	const user = await isSignedIn();
// 	const userId = user?.id;
// 	if (!userId) throw new Error("Not authenticated");
//
// 	const { admin } = await createDrizzleClientInstance(session, {});
//
// 	const rows = await admin
// 		.select({ id: workspaces.id })
// 		.from(workspaces)
// 		.leftJoin(workspaceMembers, eq(workspaceMembers.workspaceId, workspaces.id))
// 		.where(
// 			and(
// 				eq(workspaces.id, workspaceId),
// 				or(eq(workspaces.ownerId, userId), eq(workspaceMembers.userId, userId)),
// 			),
// 		)
// 		.limit(1);
//
// 	if (!rows.length) throw new Error("Workspace not found or no access");
//
// 	return session;
// };
//
// export const rlsClientForWorkspace = async (workspaceId: string) => {
// 	const session = await requireWorkspaceAccess(workspaceId);
// 	const { rls } = await createDrizzleClientInstance(session, {
// 		workspaceId,
// 	});
//
// 	return rls;
// };
