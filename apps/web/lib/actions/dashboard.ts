"use server";

import {
	assertIdentityAccess,
	assertIdentityManagement,
	assertOwnedSmtpAccount,
} from "@/lib/authz";

import {
	apiKeys,
	createSecret,
	davAccounts,
	db,
	deleteSecretAdmin,
	draftMessages,
	driveEntries,
	driveVolumes,
	getSecret,
	googleAccounts,
	identities,
	IdentityCreate,
	IdentityEntity,
	IdentityInsertSchema,
	mailboxes,
	messageAttachments,
	messages,
	microsoftAccounts,
	providers,
	providerSecrets,
	secretsMeta,
	smtpAccounts,
	smtpAccountSecrets,
	updateSecret,
	WebhookInsertEntity,
	webhooks,
	workspaceMembers,
} from "@db";
import {
	apiScopeList,
	CustomEmailProviderCredentialsSchema,
	CustomEmailProviderSchema,
	defaultImapQuota,
	DomainIdentityFormSchema,
	FormState,
	getCustomEmailProviders,
	getPublicEnv,
	handleAction,
	MailboxKindDisplay,
	materializeCustomEmailProvider,
	parseCustomEmailProvidersValue,
	ProviderAccountFormSchema,
	Providers,
	SmtpAccountFormSchema,
	SYSTEM_MAILBOXES,
} from "@schema";
import { currentSession, isSignedIn } from "@/lib/auth-internal";
import {
	and,
	count,
	eq,
	sql,
	gte,
	desc,
	sum,
	countDistinct,
	isNull,
} from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { decode } from "decode-formdata";
import { PgColumn, PgTable } from "drizzle-orm/pg-core";
import {
	createMailer,
	createStore,
	DomainIdentity,
	gmailClientForGoogleAccount,
	VerifyResult,
} from "@providers";
import { parseSecret } from "@/lib/utils";
import { z } from "zod";
import slugify from "@sindresorhus/slugify";
import {
	getWorkspaceId,
	getWorkspaceRole,
	rlsClient,
} from "@/lib/actions/clients";
import { v4 as uuidv4 } from "uuid";
import {
	backfillGoogleMailboxes,
	backfillMailboxes,
	clearImapClients,
} from "@/lib/actions/mailbox";
import { kvGet } from "@common";
import { nanoid } from "nanoid";
import { getRedis } from "@/lib/actions/get-redis";
import { checkDefaultWorkspaceIdentity } from "@/lib/actions/workspace";
import { workspaceIdentityMembers } from "@db";
import { DISTRIBUTION_CONFIG } from "@distribution/config";
import {
	createEmailIdentity,
	createSMTPAccount,
	updateSMTPAccount,
	verifySMTPAccount,
} from "@/lib/actions/email-identity";
import { access } from "@/lib/actions/shared";

const DASHBOARD_PATH = "/w/[workspaceId]/dashboard/providers";
const CURRENT_API_VERSION = 1;

export const syncProviders = async () => {
	const rls = await rlsClient();
	const rows = await rls((tx) => tx.select().from(providers));
	return rows;
};

export type SyncProvidersRow = Awaited<
	ReturnType<typeof syncProviders>
>[number];

export async function upsertProviderAccount(
	_prev: FormState,
	formData: FormData,
): Promise<FormState> {
	return handleAction(async () => {
		const session = await currentSession();
		const data = decode(formData);
		const workspaceId = await getWorkspaceId();

		const { canCreateProvider, reason } = await access("canCreateProvider");
		if (!canCreateProvider) {
			return {
				success: false,
				error: reason ?? "dashboard.providerCreationDisabled",
			};
		}

		const parsed = ProviderAccountFormSchema.parse(data);

		const rls = await rlsClient();
		if (!DISTRIBUTION_CONFIG.features.drive) {
			const [provider] = await rls((tx) =>
				tx
					.select({ type: providers.type })
					.from(providers)
					.where(eq(providers.id, String(parsed.providerId))),
			);
			if (provider?.type === "s3") {
				throw new Error("Drive is disabled");
			}
		}
		const [providerSecret] = await rls((tx) =>
			tx
				.select()
				.from(providerSecrets)
				.where(eq(providerSecrets.providerId, String(parsed.providerId))),
		);

		if (!providerSecret) {
			const newSecret = await createSecret(session, workspaceId, {
				name: String(parsed.ulid),
				value: JSON.stringify(parsed.required),
			});
			await rls((tx) =>
				tx.insert(providerSecrets).values({
					providerId: String(parsed.providerId),
					secretId: newSecret.id,
				}),
			);
		} else {
			await updateSecret(session, workspaceId, providerSecret.secretId, {
				name: String(parsed.ulid),
				value: JSON.stringify(parsed.required),
			});
		}

		revalidatePath(DASHBOARD_PATH);

		return {
			success: true,
			message: "dashboard.providerAccountUpdated",
		};
	});
}

export async function upsertSMTPAccount(
	_prev: FormState,
	formData: FormData,
): Promise<FormState> {
	return handleAction(async () => {
		const data = decode(formData);
		const parsed = SmtpAccountFormSchema.parse(data);

		const input = {
			label: parsed.label ? String(parsed.label) : undefined,
			ulid: String(parsed.ulid),
			required: parsed.required,
			optional: parsed.optional,
		};

		const result = parsed.accountId
			? await updateSMTPAccount({
					...input,
					accountId: String(parsed.accountId),
				})
			: await createSMTPAccount(input);

		if (!result.success) {
			return result;
		}

		revalidatePath(DASHBOARD_PATH);

		return {
			success: true,
			message: result.message || "dashboard.done",
		};
	});
}

export async function connectCustomEmailProvider(
	_prev: FormState,
	formData: FormData,
): Promise<FormState> {
	return handleAction(async () => {
		const credentials = CustomEmailProviderCredentialsSchema.parse(
			decode(formData),
		);
		const preset = (await fetchCustomEmailProviders()).find(
			(provider) => provider.id === credentials.presetId,
		);

		if (!preset) {
			throw new Error("dashboard.customProviderUnavailable");
		}

		const smtpConfig = materializeCustomEmailProvider(preset, credentials);
		const displayName = credentials.displayName ?? "";
		const workspaceId = await getWorkspaceId();
		const rls = await rlsClient();

		if (preset.imap) {
			if (!displayName) {
				throw new Error("dashboard.displayNameRequired");
			}

			const [existingIdentity] = await rls((tx) =>
				tx
					.select({
						publicId: identities.publicId,
						mailboxSlug: mailboxes.slug,
					})
					.from(identities)
					.leftJoin(
						mailboxes,
						and(
							eq(mailboxes.identityId, identities.id),
							eq(mailboxes.kind, "inbox"),
						),
					)
					.where(
						and(
							eq(identities.workspaceId, workspaceId),
							eq(identities.kind, "email"),
							eq(identities.value, smtpConfig.SMTP_USERNAME),
						),
					)
					.limit(1),
			);

			if (existingIdentity) {
				return {
					success: true,
					message: "dashboard.mailboxAlreadyConnected",
					data: {
						identityPublicId: existingIdentity.publicId,
						mailboxSlug: existingIdentity.mailboxSlug ?? undefined,
					},
				};
			}
		}

		const { label, ulid, ...connectionConfig } = smtpConfig;
		const accountResult = await createSMTPAccount({
			label,
			ulid,
			required: connectionConfig,
		});

		if (!accountResult.success || !accountResult.data?.accountId) {
			return accountResult;
		}
		const accountId = accountResult.data.accountId;

		if (!preset.imap) {
			revalidatePath(DASHBOARD_PATH);
			return {
				success: true,
				message: "dashboard.customProviderAccountAdded",
			};
		}

		const identityResult = await createEmailIdentity({
			dailyQuota: credentials.dailyQuota,
			displayName,
			email: smtpConfig.SMTP_USERNAME,
			smtpAccountId: accountId,
		});

		if (!identityResult.success) {
			await deleteSmtpAccount(accountId);
			return identityResult;
		}

		const [emailIdentity] = await rls((tx) =>
			tx
				.select({
					publicId: identities.publicId,
					mailboxSlug: mailboxes.slug,
				})
				.from(identities)
				.leftJoin(
					mailboxes,
					and(
						eq(mailboxes.identityId, identities.id),
						eq(mailboxes.kind, "inbox"),
					),
				)
				.where(eq(identities.smtpAccountId, accountId))
				.limit(1),
		);

		const mailboxSlug = emailIdentity?.mailboxSlug ?? undefined;
		revalidatePath(DASHBOARD_PATH);
		revalidatePath("/w/[wPublicId]/dashboard/mail", "layout");

		return {
			success: true,
			message: mailboxSlug
				? "dashboard.customProviderMailboxConnected"
				: "dashboard.customProviderMailboxSyncing",
			data: emailIdentity?.publicId
				? {
						identityPublicId: emailIdentity.publicId,
						mailboxSlug,
					}
				: undefined,
		};
	});
}

export async function fetchDecryptedSecrets({
	linkTable,
	foreignCol,
	secretIdCol,
	parentId,
}: {
	linkTable: PgTable;
	foreignCol: PgColumn;
	secretIdCol: PgColumn;
	parentId?: string;
}) {
	const rls = await rlsClient();
	const session = await currentSession();

	const rows = await rls((tx) => {
		let q = tx
			.select({
				linkRow: linkTable,
				metaId: secretsMeta.id,
				provider: providers,
				smtpAccount: smtpAccounts,
			})
			.from(linkTable)
			.leftJoin(secretsMeta, eq(secretIdCol, secretsMeta.id))
			.leftJoin(providers, eq(foreignCol, providers.id))
			.leftJoin(smtpAccounts, eq(foreignCol, smtpAccounts.id))
			.$dynamic();

		if (parentId) {
			q = q.where(eq(foreignCol, parentId));
		}

		return q;
	});

	return Promise.all(
		rows.map(async (r) => {
			const metaId = String(r.metaId);
			const workspaceId = await getWorkspaceId();
			const { vault } = await getSecret(session, metaId, workspaceId);

			const payload = {
				linkRow: r.linkRow,
				metaId,
				vault,
				providerId: r.linkRow?.providerId,
				accountId: r.linkRow?.accountId,
				provider: r.provider,
				smtpAccount: r.smtpAccount,
			};
			const parsedSecret = parseSecret(
				payload as FetchDecryptedSecretsResult[number],
			);
			return {
				...payload,
				parsedSecret: parsedSecret,
			};
		}),
	);
}

export type FetchDecryptedSecretsResult = Awaited<
	ReturnType<typeof fetchDecryptedSecrets>
>;

export type FetchDecryptedSecretsResultRow =
	FetchDecryptedSecretsResult[number];

export const deleteSmtpAccount = async (id: string): Promise<FormState> => {
	return handleAction(async () => {
		await assertOwnedSmtpAccount(id);
		const rls = await rlsClient();

		await rls(async (tx) => {
			const [accountSecret] = await tx
				.select()
				.from(smtpAccountSecrets)
				.where(eq(smtpAccountSecrets.accountId, id));
			if (accountSecret) {
				await deleteSecretAdmin(accountSecret.secretId);
				await tx.delete(smtpAccounts).where(eq(smtpAccounts.id, id));
			}
		});
		revalidatePath(DASHBOARD_PATH);
		return {
			success: true,
			message: "Deleted SMTP account",
		};
	});
};

export const verifySmtpAccount = async (
	smtpSecret: FetchDecryptedSecretsResultRow,
): Promise<FormState<VerifyResult>> => {
	const result = await verifySMTPAccount(String(smtpSecret.linkRow?.accountId));
	revalidatePath(DASHBOARD_PATH);
	return result;
};

export const getProviderById = async (providerId: string) => {
	const rls = await rlsClient();
	const [provider] = await rls((tx) =>
		tx.select().from(providers).where(eq(providers.id, providerId)),
	);
	return provider;
};

export const getIdentityById = async (identityId: string) => {
	const rls = await rlsClient();
	const [identity] = await rls((tx) =>
		tx.select().from(identities).where(eq(identities.id, identityId)),
	);
	return identity;
};

export async function initializeDomainIdentity(
	data: Record<string, unknown>,
): Promise<FormState<{ identity: DomainIdentity }>> {
	return handleAction(async () => {
		const [secret] = await fetchDecryptedSecrets({
			linkTable: providerSecrets,
			foreignCol: providerSecrets.providerId,
			secretIdCol: providerSecrets.secretId,
			parentId: String(
				data.kind === "domain" ? data.providerId : data.smtpAccountId,
			),
		});

		if (!secret) {
			throw new Error("dashboard.noProviderSecretFound");
		}

		const providerIdentifier = secret?.provider?.type;
		if (!providerIdentifier) {
			throw new Error("dashboard.unsupportedProviderType");
		}

		const decrypted = secret.parsedSecret;
		const mailer = createMailer(providerIdentifier, decrypted);

		const opts = {} as Record<any, any>;
		opts.incoming = String(data?.incomingDomain) === "true";
		if (providerIdentifier === "ses") {
			opts.mailFrom = String(data?.mailFromSubdomain ?? "").trim() || undefined;
		} else if (providerIdentifier === "sendgrid") {
			const { WEB_URL } = getPublicEnv();
			const localTunnelUrl = await kvGet("local-tunnel-url");
			const url = localTunnelUrl ? localTunnelUrl : WEB_URL;
			const token = process.env.SENDGRID_INBOUND_TOKEN;
			if (!token || token.length < 32)
				throw new Error(
					"Configure SENDGRID_INBOUND_TOKEN before enabling inbound SendGrid",
				);
			const hookUrl = new URL("/api/v1/hooks/sendgrid/inbound", String(url));
			hookUrl.username = "kurrier";
			hookUrl.password = token;
			opts.webHookUrl = hookUrl.toString();
		}
		const identity = await mailer.addDomain(String(data?.value), opts);

		return {
			success: true,
			message: "Domain identity initialized",
			data: { identity },
		};
	});
}

type DomainIdentityResult = Awaited<
	ReturnType<typeof initializeDomainIdentity>
>;
export async function addNewDomainIdentity(
	_prev: FormState,
	formData: FormData,
): Promise<FormState<DomainIdentityResult["data"]>> {
	return handleAction(async () => {
		const parsed = DomainIdentityFormSchema.parse(decode(formData));
		const { success, data, error } = await initializeDomainIdentity(parsed);

		if (!success || !data?.identity)
			throw new Error(error ?? "dashboard.failedToAddIdentity");

		const identity = data.identity;

		const rls = await rlsClient();
		const payload = {
			kind: parsed.kind,
			value: identity.domain,
			providerId: String(parsed.providerId),
			status: identity.status,
			incomingDomain: String(parsed?.incomingDomain) === "true",
			dnsRecords: identity.dns ?? undefined,
			metaData: identity.meta ?? undefined,
		} satisfies z.infer<typeof IdentityInsertSchema>;
		const [domainIdentity] = await rls(async (tx) => {
			return tx.insert(identities).values(payload as IdentityCreate);
		});
		// await addIdentityOwnerGrant(domainIdentity)
		revalidatePath(DASHBOARD_PATH);

		return { success: true, message: "dashboard.addedNewIdentity", data };
	});
}

export async function verifyDomainIdentity(
	userDomainIdentity: FetchUserIdentitiesResult[number],
	providerAccount: FetchDecryptedSecretsResult[number] | undefined,
): Promise<FormState<DomainIdentity>> {
	return handleAction(async () => {
		const identity = await assertIdentityManagement(
			userDomainIdentity.identities.id,
		);
		const [stored] = await fetchDecryptedSecrets({
			linkTable: providerSecrets,
			foreignCol: providerSecrets.providerId,
			secretIdCol: providerSecrets.secretId,
			parentId: String(identity.providerId),
		});
		if (!stored) throw new Error("Provider not found");
		providerAccount = stored;
		const decrypted = providerAccount?.parsedSecret;
		const mailer = createMailer(
			providerAccount?.provider?.type as Providers,
			decrypted,
		);

		const opts = {} as Record<any, any>;

		if (providerAccount?.provider?.type !== "ses") {
			const { WEB_URL } = getPublicEnv();
			const localTunnelUrl = await kvGet("local-tunnel-url");
			const url = localTunnelUrl ? localTunnelUrl : WEB_URL;
			if (providerAccount?.provider?.type === "mailgun") {
				opts.webHookUrl = `${url}/api/v1/hooks/${providerAccount?.provider?.type}/mime`;
			} else {
				opts.webHookUrl = `${url}/api/v1/hooks/${providerAccount?.provider?.type}/inbound`;
			}
		}

		const response = await mailer.verifyDomain(identity.value, opts);

		const rls = await rlsClient();
		await rls((tx) =>
			tx
				.update(identities)
				.set({
					status: response.status,
				})
				.where(eq(identities.id, identity.id)),
		);
		revalidatePath(DASHBOARD_PATH);
		return {
			success: true,
			data: response,
		};
	});
}

const initializeEmailIdentity = async (
	data: Record<any, unknown>,
	id: string,
) => {
	return handleAction(async () => {
		const [secret] = await fetchDecryptedSecrets({
			linkTable: providerSecrets,
			foreignCol: providerSecrets.providerId,
			secretIdCol: providerSecrets.secretId,
			parentId: data.providerId as string,
		});
		const decrypted = secret.parsedSecret;
		const mailer = createMailer(secret?.provider?.type as Providers, decrypted);
		const provider = await getProviderById(String(data?.providerId));

		let response = {} as any;
		if (provider.type === "ses") {
			response = await mailer.addEmail(
				String(data?.value),
				`inbound/${provider.ownerId}/${provider.id}/${id}`,
				provider?.metaData?.verification
					? provider?.metaData?.verification
					: {},
			);
		}

		return {
			success: true,
			data: { response, parsedVaultValues: decrypted, secret },
		};
	});
};

export const initializeMailboxes = async (
	emailIdentity: IdentityEntity,
	userId: string,
	workspaceId: string,
) => {
	emailIdentity = await assertIdentityManagement(emailIdentity.id);
	if (emailIdentity.workspaceId !== workspaceId)
		throw new Error("Workspace mismatch");
	userId = emailIdentity.ownerId;
	if (emailIdentity.kind !== "email") return;

	if ((emailIdentity.metaData as any)?.provider === "google") {
		await backfillGoogleMailboxes(emailIdentity.id, emailIdentity.workspaceId);
		return;
	}

	if (
		emailIdentity.smtpAccountId ||
		(emailIdentity.metaData as any)?.provider === "microsoft"
	) {
		await backfillMailboxes(emailIdentity.id, emailIdentity.workspaceId);
		return;
	}

	const rows = SYSTEM_MAILBOXES.map((m) => ({
		ownerId: emailIdentity.ownerId,
		workspaceId: emailIdentity.workspaceId,
		identityId: emailIdentity.id,
		kind: m.kind,
		name: MailboxKindDisplay[m.kind],
		slug: slugify(m.kind),
		isDefault: m.isDefault,
	}));

	const rls = await rlsClient();
	await rls(async (tx) => {
		await tx.insert(mailboxes).values(rows).onConflictDoNothing().returning();
		const { davQueue } = await getRedis();
		await davQueue.add(
			"dav:create-identity",
			{ identityId: emailIdentity.id, userId, workspaceId },
			{ jobId: `identity-dav-bootstrap-${emailIdentity.id}` },
		);
		return;
	});
	return rows;
};

const assignWorkspaceMembersToIdentity = async (
	identity: IdentityEntity,
	list: string,
) => {
	const rls = await rlsClient();

	const listIds = list ? list.split(",").filter(Boolean) : [];
	if (!listIds.length) return;

	await rls((tx) =>
		tx.insert(workspaceIdentityMembers).values(
			listIds.map((userId) => ({
				identityId: identity.id,
				userId,
			})),
		),
	);
};

export const assignIdentityToAllWorkspaceMembers = async (
	identity: IdentityEntity,
) => {
	identity = await assertIdentityManagement(identity.id);
	const rls = await rlsClient();

	const members = await rls((tx) =>
		tx
			.select()
			.from(workspaceMembers)
			.where(eq(workspaceMembers.workspaceId, identity.workspaceId)),
	);
	const listIds = members.map((m) => m.userId);
	if (!listIds.length) return;

	await rls((tx) =>
		tx.insert(workspaceIdentityMembers).values(
			listIds.map((userId) => ({
				identityId: identity.id,
				userId,
			})),
		),
	);
};

export async function addNewEmailIdentity(
	_prev: FormState,
	formData: FormData,
) {
	return handleAction(async () => {
		const rls = await rlsClient();
		const data = decode(formData) as Record<string, any>;
		const sharedWithWorkspace = true;

		const workspaceId = await getWorkspaceId();
		const userId = (await isSignedIn())?.id;

		if (!userId) {
			return {
				success: false,
				error: "dashboard.notSignedIn",
			};
		}

		if (data.googleAccountId || data.microsoftAccountId) {
			const isMicrosoft = Boolean(data.microsoftAccountId);
			const accountId = String(
				isMicrosoft ? data.microsoftAccountId : data.googleAccountId,
			);

			const account = isMicrosoft
				? (
						await db
							.select()
							.from(microsoftAccounts)
							.where(
								and(
									eq(microsoftAccounts.id, accountId),
									eq(microsoftAccounts.workspaceId, workspaceId),
								),
							)
							.limit(1)
					)[0]
				: (
						await db
							.select()
							.from(googleAccounts)
							.where(
								and(
									eq(googleAccounts.id, accountId),
									eq(googleAccounts.workspaceId, workspaceId),
								),
							)
							.limit(1)
					)[0];

			if (!account) {
				return {
					success: false,
					error: isMicrosoft
						? "dashboard.microsoftAccountNotFound"
						: "dashboard.googleAccountNotFound",
				};
			}

			if (account.status !== "connected" || account.lastError) {
				return {
					success: false,
					error: isMicrosoft
						? "dashboard.microsoftAccountNotConnected"
						: "dashboard.googleAccountNotConnected",
				};
			}

			if (account.identityId) {
				return {
					success: false,
					error: "dashboard.identityAlreadyExists",
				};
			}

			const identityData = IdentityInsertSchema.parse({
				workspaceId,
				ownerId: String(userId),
				value: account.email,
				displayName: data.displayName || account.name || account.email,
				kind: "email",
				sharedWithWorkspace,
				metaData: {
					provider: isMicrosoft ? "microsoft" : "google",
					dailyQuota: Number(data.dailyQuota) || defaultImapQuota,
					sharedWithWorkspace,
					...(isMicrosoft
						? {
								microsoft: {
									microsoftAccountId: account.id,
								},
							}
						: {
								gmail: {
									googleAccountId: account.id,
								},
							}),
				},
			});

			const [identity] = await db
				.insert(identities)
				.values(identityData as IdentityCreate)
				.returning();

			if (isMicrosoft) {
				await db
					.update(microsoftAccounts)
					.set({
						identityId: identity.id,
						updatedAt: new Date(),
					})
					.where(eq(microsoftAccounts.id, account.id));
			} else {
				await db
					.update(googleAccounts)
					.set({
						identityId: identity.id,
						updatedAt: new Date(),
					})
					.where(eq(googleAccounts.id, account.id));
			}

			await checkDefaultWorkspaceIdentity();

			if (sharedWithWorkspace) {
				await assignIdentityToAllWorkspaceMembers(identity);
			} else {
				await assignWorkspaceMembersToIdentity(
					identity,
					data.workspaceMembers as string,
				);
			}

			try {
				await initializeMailboxes(identity, String(userId), workspaceId);
			} catch (err) {
				console.error(
					`[${isMicrosoft ? "MICROSOFT" : "GOOGLE"} MAILBOX INIT FAILED]`,
					err,
				);
			}

			revalidatePath(DASHBOARD_PATH);

			return {
				success: true,
				message: isMicrosoft
					? "dashboard.addedNewIdentity"
					: "dashboard.addedGoogleEmailIdentity",
			};
		}

		if (data.smtpAccountId) {
			const result = await createEmailIdentity({
				email: String(data.value),
				displayName: data.displayName ? String(data.displayName) : undefined,
				smtpAccountId: String(data.smtpAccountId),
				dailyQuota: Number(data.dailyQuota) || defaultImapQuota,
			});

			if (!result.success) {
				return result;
			}
		} else {
			data.domainIdentityId = data.domain;

			const [domainIdentity] = await rls((tx) =>
				tx
					.select()
					.from(identities)
					.where(eq(identities.id, String(data.domainIdentityId))),
			);

			const id = uuidv4();
			const initRes = await initializeEmailIdentity(data, id);

			if (!initRes.success || !initRes.data) {
				throw new Error("Failed to initialize email identity");
			}

			const { response, parsedVaultValues, secret } = initRes.data;

			data.metaData = response;
			data.id = id;
			data.sharedWithWorkspace = sharedWithWorkspace;

			const identityData = IdentityInsertSchema.parse({
				workspaceId,
				ownerId: String(userId),
				...data,
			});

			const [emailIdentity] = await db
				.insert(identities)
				.values(identityData as IdentityCreate)
				.returning();

			await checkDefaultWorkspaceIdentity();

			if (sharedWithWorkspace) {
				await assignIdentityToAllWorkspaceMembers(emailIdentity);
			} else {
				await assignWorkspaceMembersToIdentity(
					emailIdentity,
					data.workspaceMembers as string,
				);
			}

			const session = await currentSession();

			parsedVaultValues.sendVerified = true;
			parsedVaultValues.receiveVerified = domainIdentity.incomingDomain;

			if (domainIdentity.incomingDomain) {
				await initializeMailboxes(emailIdentity, String(userId), workspaceId);
			}

			await updateSecret(session, workspaceId, secret.metaId, {
				value: JSON.stringify(parsedVaultValues),
			});
		}

		revalidatePath(DASHBOARD_PATH);

		return {
			success: true,
			message: "dashboard.addedNewIdentity",
		};
	});
}

export const testSendingEmail = async (
	userIdentity: FetchUserIdentitiesResult[number],
	decryptedSecrets: Record<any, unknown>,
) => {
	return handleAction(async () => {
		await assertIdentityAccess(userIdentity.identities.id);
		const actual = (await fetchUserIdentities()).find(
			(row) => row.identities.id === userIdentity.identities.id,
		);
		if (!actual) throw new Error("Identity not found");
		userIdentity = actual;
		decryptedSecrets = {};
		const parentId =
			actual.identities.smtpAccountId ?? actual.identities.providerId;
		if (parentId) {
			const isSmtp = Boolean(actual.identities.smtpAccountId);
			const [stored] = await fetchDecryptedSecrets({
				linkTable: isSmtp ? smtpAccountSecrets : providerSecrets,
				foreignCol: isSmtp
					? smtpAccountSecrets.accountId
					: providerSecrets.providerId,
				secretIdCol: isSmtp
					? smtpAccountSecrets.secretId
					: providerSecrets.secretId,
				parentId,
			});
			if (!stored) throw new Error("Account not found");
			decryptedSecrets = stored.parsedSecret;
		}
		if (userIdentity?.smtp_accounts) {
			const mailer = createMailer("smtp", decryptedSecrets);

			const ok = await mailer.sendTestEmail(userIdentity.identities.value, {
				subject: "Test email from Kurrier",
				body: "This is a test email from your configured SMTP account in Kurrier.",
			});

			return ok
				? { success: true, message: "Test email sent successfully." }
				: { success: false, error: "Failed to send test email." };
		}

		if (userIdentity?.providers) {
			const mailer = createMailer(
				userIdentity.providers.type as Providers,
				decryptedSecrets,
			);

			const ok = await mailer.sendTestEmail(userIdentity.identities.value, {
				subject: "Test email from Kurrier",
				from: userIdentity.identities.value,
				body: "This is a test email from your configured account in Kurrier.",
			});

			return ok
				? { success: true, message: "Test email sent successfully." }
				: { success: false, error: "Failed to send test email." };
		}

		if (userIdentity?.identities?.metaData?.provider === "google") {
			const mailer = createMailer("google" as Providers, {
				identityId: userIdentity.identities.id,
			});

			const ok = await mailer.sendTestEmail(userIdentity.identities.value, {
				subject: "Test email from Kurrier",
				from: userIdentity.identities.value,
				body: "This is a test email from your connected Gmail account in Kurrier.",
			});

			return ok
				? { success: true, message: "Test email sent successfully." }
				: { success: false, error: "Failed to send test email." };
		}

		return { success: false, error: "Provider not supported yet." };
	});
};

export const fetchUserIdentities = async () => {
	const workspaceId = await getWorkspaceId();
	const rls = await rlsClient();
	return rls((tx) =>
		tx
			.select()
			.from(identities)
			.leftJoin(smtpAccounts, eq(identities.smtpAccountId, smtpAccounts.id))
			.leftJoin(providers, eq(identities.providerId, providers.id))
			.where(and(eq(identities.workspaceId, workspaceId))),
	);
};

export const deleteDomainIdentity = async (
	userDomainIdentity: FetchUserIdentitiesResult[number],
	providerAccount: FetchDecryptedSecretsResult[number] | undefined,
): Promise<FormState> => {
	return handleAction(async () => {
		const identity = await assertIdentityManagement(
			userDomainIdentity.identities.id,
		);
		const [stored] = await fetchDecryptedSecrets({
			linkTable: providerSecrets,
			foreignCol: providerSecrets.providerId,
			secretIdCol: providerSecrets.secretId,
			parentId: String(identity.providerId),
		});
		if (!stored) throw new Error("Provider not found");
		providerAccount = stored;
		const rls = await rlsClient();
		const emailsUsingThisDomain = await rls((tx) =>
			tx
				.select()
				.from(identities)
				.where(eq(identities.domainIdentityId, identity.id)),
		);
		if (emailsUsingThisDomain.length > 0) {
			throw new Error(
				"Cannot delete domain identity while email identities are still using it. Please delete associated email identities first.",
			);
		}

		const decrypted = providerAccount?.parsedSecret;
		const mailer = createMailer(
			providerAccount?.provider?.type as Providers,
			decrypted,
		);
		await mailer.removeDomain(String(identity.value));
		await rls((tx) =>
			tx.delete(identities).where(eq(identities.id, identity.id)),
		);

		revalidatePath(DASHBOARD_PATH);

		return { success: true };
	});
};

const enqueueIdentityCleanup = async (
	identityId: string,
	workspaceId: string,
) => {
	const { davQueue } = await getRedis();

	await davQueue.add(
		"dav:delete:identity",
		{ identityId, workspaceId },
		{
			jobId: `identity-dav-cleanup-${identityId}`,
			removeOnComplete: true,
			removeOnFail: false,
			attempts: 3,
			backoff: {
				type: "exponential",
				delay: 5000,
			},
		},
	);
};

export const deleteEmailIdentity = async (
	userIdentity: FetchUserIdentitiesResult[number],
) => {
	return handleAction(async () => {
		const identity = await assertIdentityManagement(userIdentity.identities.id);
		const isGoogle = identity?.metaData?.provider === "google";
		const isMicrosoft = identity?.metaData?.provider === "microsoft";

		if (isGoogle) {
			const mailer = createMailer("google" as Providers, {
				identityId: identity.id,
			});

			await mailer.removeEmail(identity.value, {
				revoke: true,
			});

			await db
				.update(googleAccounts)
				.set({
					identityId: null,
					updatedAt: new Date(),
				})
				.where(eq(googleAccounts.identityId, identity.id));
		} else if (isMicrosoft) {
			await clearImapClients(identity.id);
			await db
				.update(microsoftAccounts)
				.set({
					identityId: null,
					updatedAt: new Date(),
				})
				.where(eq(microsoftAccounts.identityId, identity.id));
		} else if (!identity.smtpAccountId) {
			const [secret] = await fetchDecryptedSecrets({
				linkTable: providerSecrets,
				foreignCol: providerSecrets.providerId,
				secretIdCol: providerSecrets.secretId,
				parentId: String(identity.providerId),
			});

			const providerType = (await getProviderById(String(identity.providerId)))
				?.type as Providers;
			const mailer = createMailer(providerType, secret.parsedSecret);

			if (providerType === "ses") {
				await mailer.removeEmail(identity.value, {
					ruleSetName: identity.metaData?.ruleSetName,
					ruleName: identity.metaData?.ruleName,
				});
			}
		} else {
			await clearImapClients(identity.id);
		}

		await enqueueIdentityCleanup(identity.id, identity.workspaceId);

		await db.delete(identities).where(eq(identities.id, identity.id));

		try {
			await db.delete(identities).where(eq(identities.id, identity.id));
		} catch (error: any) {
			console.error("Identity deletion failed:", error);
			console.error("Postgres cause:", error?.cause);
			throw error;
		}

		revalidatePath(DASHBOARD_PATH);

		return {
			success: true,
			message: "Deleted email identity",
		};
	});
};

export const verifyProviderAccount = async (
	providerType: Providers,
	providerSecret: FetchDecryptedSecretsResultRow,
) => {
	return handleAction(async () => {
		await rlsClient();
		const providerId = String(providerSecret.linkRow?.providerId ?? "");
		const [stored] = await fetchDecryptedSecrets({
			linkTable: providerSecrets,
			foreignCol: providerSecrets.providerId,
			secretIdCol: providerSecrets.secretId,
			parentId: providerId,
		});
		if (!stored?.provider) throw new Error("Provider not found");
		providerSecret = stored;
		providerType = stored.provider.type;

		let res = { ok: false, message: "Not implemented" } as VerifyResult;
		const workspaceId = await getWorkspaceId();
		if (providerType === "ses") {
			const mailer = createMailer("ses", providerSecret.parsedSecret);
			const { WEB_URL } = getPublicEnv();
			const localTunnelUrl = await kvGet("local-tunnel-url");
			res = await mailer.verify(String(providerSecret?.metaId), {
				webHookUrl: `${localTunnelUrl ? localTunnelUrl : WEB_URL}/api/v1/hooks/aws/ses/inbound`,
			});

			const data = providerSecret.parsedSecret;
			data.verified = res.ok;

			const session = await currentSession();
			await updateSecret(
				session,
				workspaceId,
				String(providerSecret?.linkRow?.secretId),
				{
					value: JSON.stringify(data),
				},
			);

			if (res.ok) {
				const rls = await rlsClient();
				await rls((tx) =>
					tx
						.update(providers)
						.set({
							metaData: {
								...(providerSecret?.provider?.metaData ?? {}),
								...{ verification: res.meta },
							},
						})
						.where(
							eq(providers.id, String(providerSecret?.linkRow?.providerId)),
						),
				);
			}
		} else if (providerType === "s3") {
			const store = createStore(providerType, providerSecret.parsedSecret);
			res = await store.verify(String(providerSecret?.metaId), {});
			const data = providerSecret.parsedSecret;
			data.verified = res.ok;
			const session = await currentSession();
			await updateSecret(
				session,
				workspaceId,
				String(providerSecret?.linkRow?.secretId),
				{
					value: JSON.stringify(data),
				},
			);

			if (res.ok) {
				const rls = await rlsClient();
				await rls((tx) =>
					tx
						.update(providers)
						.set({
							metaData: {
								...(providerSecret?.provider?.metaData ?? {}),
								...{ verification: res.meta },
							},
						})
						.where(
							eq(providers.id, String(providerSecret?.linkRow?.providerId)),
						),
				);
			}
		} else if (providerType === "mailgun") {
			const mailer = createMailer(providerType, providerSecret.parsedSecret);
			res = await mailer.verify(String(providerSecret?.metaId), {});

			const data = providerSecret.parsedSecret;
			data.verified = res.ok;

			const session = await currentSession();
			await updateSecret(
				session,
				workspaceId,
				String(providerSecret?.linkRow?.secretId),
				{
					value: JSON.stringify(data),
				},
			);

			if (res.ok) {
				const rls = await rlsClient();
				await rls((tx) =>
					tx
						.update(providers)
						.set({
							metaData: {
								...(providerSecret?.provider?.metaData ?? {}),
								...{ verification: res.meta },
							},
						})
						.where(
							eq(providers.id, String(providerSecret?.linkRow?.providerId)),
						),
				);
			}
		} else if (providerType === "postmark") {
			const mailer = createMailer(providerType, providerSecret.parsedSecret);
			res = await mailer.verify(String(providerSecret?.metaId), {});
			const data = providerSecret.parsedSecret;
			data.verified = res.ok;

			const session = await currentSession();
			await updateSecret(
				session,
				workspaceId,
				String(providerSecret?.linkRow?.secretId),
				{
					value: JSON.stringify(data),
				},
			);

			if (res.ok) {
				const rls = await rlsClient();
				await rls((tx) =>
					tx
						.update(providers)
						.set({
							metaData: {
								...(providerSecret?.provider?.metaData ?? {}),
								...{ verification: res.meta },
							},
						})
						.where(
							eq(providers.id, String(providerSecret?.linkRow?.providerId)),
						),
				);
			}
		} else if (providerType === "sendgrid") {
			const mailer = createMailer(providerType, providerSecret.parsedSecret);
			res = await mailer.verify(String(providerSecret?.metaId), {});
			const data = providerSecret.parsedSecret;
			data.verified = res.ok;

			const session = await currentSession();
			await updateSecret(
				session,
				workspaceId,
				String(providerSecret?.linkRow?.secretId),
				{
					value: JSON.stringify(data),
				},
			);

			if (res.ok) {
				const rls = await rlsClient();
				await rls((tx) =>
					tx
						.update(providers)
						.set({
							metaData: {
								...(providerSecret?.provider?.metaData ?? {}),
								...{ verification: res.meta },
							},
						})
						.where(
							eq(providers.id, String(providerSecret?.linkRow?.providerId)),
						),
				);
			}
		}

		revalidatePath(DASHBOARD_PATH);

		return { success: true, data: res };
	});
};

export type FetchUserIdentitiesResult = Awaited<
	ReturnType<typeof fetchUserIdentities>
>;

export const getDashboardStats = async () => {
	return handleAction(async () => {
		const rls = await rlsClient();
		const workspaceRole = await getWorkspaceRole();
		const isOwner = workspaceRole === "owner";

		const data = await rls(async (tx) => {
			const [
				[messageCount],
				[messageCount24h],
				[threadCount],
				[draftCount],
				[scheduledDraftCount],
				[attachmentCount],
				[rawMessageStorage],
				[attachmentStorage],
			] = await Promise.all([
				tx.select({ count: count() }).from(messages),

				tx
					.select({ count: count() })
					.from(messages)
					.where(gte(messages.createdAt, sql`now() - interval '24 hours'`)),

				tx.select({ count: countDistinct(messages.threadId) }).from(messages),

				tx.select({ count: count() }).from(draftMessages),

				tx
					.select({ count: count() })
					.from(draftMessages)
					.where(eq(draftMessages.status, "scheduled")),

				tx.select({ count: count() }).from(messageAttachments),

				tx.select({ bytes: sum(messages.sizeBytes) }).from(messages),

				tx
					.select({ bytes: sum(messageAttachments.sizeBytes) })
					.from(messageAttachments),
			]);

			let connectedProviders = null as number | null;
			let verifiedDomains = null as number | null;
			let activeIdentities = null as number | null;
			let volumeCount = null as number | null;
			let driveEntryCount = null as number | null;
			let driveStorageBytes = 0;

			if (isOwner) {
				const [
					[providerCount],
					[smtpCount],
					[verifiedDomainCount],
					[identityCount],
					[driveVolumeCount],
					[driveEntriesCount],
					[driveStorage],
				] = await Promise.all([
					tx.select({ count: count() }).from(providers),

					tx.select({ count: count() }).from(smtpAccounts),

					tx
						.select({ count: count() })
						.from(identities)
						.where(
							and(
								eq(identities.kind, "domain"),
								eq(identities.status, "verified"),
							),
						),

					tx
						.select({ count: count() })
						.from(identities)
						.where(eq(identities.kind, "email")),

					tx.select({ count: count() }).from(driveVolumes),

					tx.select({ count: count() }).from(driveEntries),

					tx.select({ bytes: sum(driveEntries.sizeBytes) }).from(driveEntries),
				]);

				connectedProviders =
					Number(providerCount?.count ?? 0) + Number(smtpCount?.count ?? 0);
				verifiedDomains = Number(verifiedDomainCount?.count ?? 0);
				activeIdentities = Number(identityCount?.count ?? 0);
				volumeCount = Number(driveVolumeCount?.count ?? 0);
				driveEntryCount = Number(driveEntriesCount?.count ?? 0);
				driveStorageBytes = Number(driveStorage?.bytes ?? 0);
			}

			const rawMessageBytes = Number(rawMessageStorage?.bytes ?? 0);
			const attachmentBytes = Number(attachmentStorage?.bytes ?? 0);
			const totalStorageBytes = rawMessageBytes + driveStorageBytes;

			return {
				isOwner,

				connectedProviders,
				verifiedDomains,
				activeIdentities,
				volumeCount,
				driveEntryCount,

				emailsProcessedTotal: Number(messageCount?.count ?? 0),
				emailsProcessed24h: Number(messageCount24h?.count ?? 0),
				threadCount: Number(threadCount?.count ?? 0),
				draftCount: Number(draftCount?.count ?? 0),
				scheduledDraftCount: Number(scheduledDraftCount?.count ?? 0),
				attachmentCount: Number(attachmentCount?.count ?? 0),

				rawMessageBytes,
				attachmentBytes,
				driveStorageBytes,
				totalStorageBytes,
				storageBytesUsed: totalStorageBytes,
			};
		});

		return { success: true, message: "OK", data };
	});
};

export async function addApiKey(
	_prev: FormState,
	formData: FormData,
): Promise<FormState> {
	return handleAction(async () => {
		const session = await currentSession();
		const data = decode(formData);
		const workspaceId = await getWorkspaceId();

		const { ulid, name, scope } = data as {
			ulid: string;
			name: string;
			scope: string;
		};

		type ApiScope = (typeof apiScopeList)[number];

		const isApiScope = (s: string): s is ApiScope =>
			(apiScopeList as readonly string[]).includes(s);

		const scopesRaw = scope.split(",").map((s) => s.trim());
		const scopesClean = scopesRaw.filter(isApiScope);

		const finalScopes: ApiScope[] = scopesClean.length
			? scopesClean
			: (["emails:send"] as ApiScope[]);

		const keyPrefix = nanoid(6);
		const rawKey = `${keyPrefix}.${nanoid(32)}`;
		const keyLast4 = rawKey.slice(-4);

		const secretMeta = await createSecret(session, workspaceId, {
			name: ulid,
			value: JSON.stringify({ rawKey }),
		});

		const rls = await rlsClient();
		await rls((tx) =>
			tx
				.insert(apiKeys)
				.values({
					name: name.trim(),
					secretId: secretMeta.id,
					keyPrefix,
					keyLast4,
					keyVersion: CURRENT_API_VERSION,
					scopes: finalScopes,
					metaData: { ulid },
				})
				.returning(),
		);

		revalidatePath(DASHBOARD_PATH);

		return {
			success: true,
			message: "dashboard.apiKeyCreated",
		};
	});
}

export const fetchUserAPIKeys = async () => {
	const rls = await rlsClient();
	const session = await currentSession();
	const workspaceId = await getWorkspaceId();

	const apiKeyRows = await rls((tx) =>
		tx
			.select({
				key: apiKeys,
				metaId: secretsMeta.id,
			})
			.from(apiKeys)
			.leftJoin(secretsMeta, eq(apiKeys.secretId, secretsMeta.id))
			.orderBy(desc(apiKeys.createdAt)),
	);

	const userApiKeys = await Promise.all(
		apiKeyRows.map(async (r) => {
			const { vault } = await getSecret(session, String(r.metaId), workspaceId);
			return {
				...r.key,
				vault: vault?.decrypted_secret
					? JSON.parse(vault.decrypted_secret)
					: {},
			};
		}),
	);

	return userApiKeys;
};

export type FetchUserAPIKeysResult = Awaited<
	ReturnType<typeof fetchUserAPIKeys>
>;

export const regenerateDavPassword = async () => {
	await rlsClient();
	const { davEvents, davQueue } = await getRedis();
	const user = await isSignedIn();
	const workspaceId = await getWorkspaceId();
	const job = await davQueue.add("dav:update-password", {
		userId: user?.id,
		workspaceId,
	});
	await job.waitUntilFinished(davEvents);
	revalidatePath("/w/[workspaceId]/dashboard/platform/sync-services");
	return job.returnvalue;
};

export async function addNewVolume(_prev: FormState, formData: FormData) {
	return handleAction(async () => {
		if (!DISTRIBUTION_CONFIG.features.drive) {
			throw new Error("Drive is disabled");
		}

		const { canCreateStorageVolume, reason } = await access(
			"canCreateStorageVolume",
		);

		if (!canCreateStorageVolume) {
			return {
				success: false,
				error: reason ?? "dashboard.storageVolumeCreationDisabled",
			};
		}

		const rls = await rlsClient();
		const data = decode(formData);
		const user = await isSignedIn();

		const label = String(data.volumeName || data.bucketName || "").trim();

		if (!label) {
			return {
				success: false,
				error: "dashboard.volumeNameRequired",
			};
		}

		const code = label
			.toLowerCase()
			.replace(/[^a-z0-9-]+/g, "-")
			.replace(/^-+|-+$/g, "");

		if (!code) {
			return {
				success: false,
				error: "dashboard.invalidVolumeName",
			};
		}

		const bucket = process.env.S3_BUCKET;

		if (!bucket) {
			return {
				success: false,
				error: "dashboard.s3BucketNotConfigured",
			};
		}

		await rls((tx) =>
			tx.insert(driveVolumes).values({
				ownerId: String(user?.id),
				label,
				kind: "cloud",
				code,
				providerId: null,
				metaData: {
					bucket,
				},
			}),
		);

		revalidatePath(
			"/[locale]/w/[wPublicId]/dashboard/platform/storage",
			"page",
		);

		return {
			success: true,
			message: "dashboard.addedNewVolume",
		};
	});
}

export const fetchUserWebhooks = async () => {
	const rls = await rlsClient();

	const hookRows = await rls((tx) =>
		tx
			.select()
			.from(webhooks)
			.leftJoin(identities, eq(webhooks.identityId, identities.id)),
	);

	return hookRows;
};

export type FetchUserWebhooksResult = Awaited<
	ReturnType<typeof fetchUserWebhooks>
>;

export async function addWebhook(
	_prev: FormState,
	formData: FormData,
): Promise<FormState> {
	return handleAction(async () => {
		const data = decode(formData);
		const insertPayload = {
			url: data.url,
			identityId: data.identityId ?? null,
			events: [data.scope],
		};

		const rls = await rlsClient();
		if (insertPayload.identityId != null) {
			const user = await isSignedIn();
			if (!user) return { success: false, error: "dashboard.notSignedIn" };

			const workspaceId = await getWorkspaceId();
			const [identity] = await rls((tx) =>
				tx
					.select({ id: identities.id })
					.from(identities)
					.where(
						and(
							eq(identities.id, String(insertPayload.identityId)),
							eq(identities.ownerId, user.id),
							eq(identities.workspaceId, workspaceId),
						),
					)
					.limit(1),
			);
			if (!identity) throw new Error("Identity not found or access denied");
		}

		await rls((tx) =>
			tx.insert(webhooks).values(insertPayload as WebhookInsertEntity),
		);
		revalidatePath(DASHBOARD_PATH);

		return {
			success: true,
			message: "dashboard.webhookCreated",
		};
	});
}

export const deleteWebhook = async (
	_prev: FormState,
	formData: FormData,
): Promise<FormState> => {
	return handleAction(async () => {
		const data = decode(formData);
		const rls = await rlsClient();
		await rls((tx) =>
			tx.delete(webhooks).where(eq(webhooks.id, String(data.id))),
		);

		revalidatePath(DASHBOARD_PATH);
		return {
			success: true,
		};
	});
};

export const fetchUserDavAccountForWorkspace = async () => {
	const rls = await rlsClient();
	const session = await currentSession();
	const user = await isSignedIn();
	const workspaceId = await getWorkspaceId();

	const [row] = await rls((tx) =>
		tx
			.select({
				account: davAccounts,
				metaId: secretsMeta.id,
			})
			.from(davAccounts)
			.leftJoin(secretsMeta, eq(davAccounts.secretId, secretsMeta.id))
			.where(
				and(
					eq(davAccounts.workspaceId, workspaceId),
					eq(davAccounts.ownerId, String(user?.id)),
					eq(davAccounts.type, "user"),
				),
			)
			.limit(1),
	);

	if (!row) return null;

	const { vault } = await getSecret(session, String(row.metaId), workspaceId);

	return {
		...row.account,
		password: vault?.decrypted_secret || null,
	};
};

export async function fetchGoogleAccounts() {
	const rls = await rlsClient();
	return rls((tx) =>
		tx.select().from(googleAccounts).orderBy(desc(googleAccounts.createdAt)),
	);
}
export type FetchGoogleAccountsResult = Awaited<
	ReturnType<typeof fetchGoogleAccounts>
>;
export type FetchGoogleAccountsResultRow = FetchGoogleAccountsResult[number];

export const verifyGoogleAccount = async (googleAccountId: string) => {
	return handleAction(async () => {
		const rls = await rlsClient();
		const [account] = await rls((tx) =>
			tx
				.select({ id: googleAccounts.id })
				.from(googleAccounts)
				.where(eq(googleAccounts.id, googleAccountId))
				.limit(1),
		);
		if (!account) throw new Error("Google account not found or access denied");

		try {
			const { gmail, googleAccount, markConnected } =
				await gmailClientForGoogleAccount(googleAccountId);

			const profile = await gmail.users.getProfile({ userId: "me" });

			await markConnected();

			return {
				success: true,
				message: "Google account connected",
				data: {
					ok: true,
					status: "connected",
					message: "Google account connected",
					meta: {
						email: profile.data.emailAddress ?? googleAccount.email,
						historyId: profile.data.historyId ?? null,
						messagesTotal: profile.data.messagesTotal ?? null,
						threadsTotal: profile.data.threadsTotal ?? null,
					},
				} as VerifyResult & { status: "connected" },
			};
		} catch (err: any) {
			const message = err?.message ?? "Google verification failed";

			return {
				success: false,
				error: message,
				data: {
					ok: false,
					status: "revoked",
					message,
					meta: {
						code: err?.code,
						status: err?.status,
					},
				} as VerifyResult & { status: "revoked" },
			};
		}
	});
};

// Providers whose identities are simple "one email value, one provider row
// per workspace" records with no domain/OAuth flow of their own — currently
// `inbound` (generates a `slug@inbound.kurrier` address from a label) and
// `mailtrap` (takes a real external address as-is). Shared by the three
// functions below instead of duplicating near-identical CRUD per provider.
const SIMPLE_EMAIL_IDENTITY_PROVIDERS = ["inbound", "mailtrap"] as const;
type SimpleEmailIdentityProvider =
	(typeof SIMPLE_EMAIL_IDENTITY_PROVIDERS)[number];

function isSimpleEmailIdentityProvider(
	v: unknown,
): v is SimpleEmailIdentityProvider {
	return SIMPLE_EMAIL_IDENTITY_PROVIDERS.includes(
		v as SimpleEmailIdentityProvider,
	);
}

export async function createProviderIdentity(
	_prev: FormState,
	formData: FormData,
): Promise<FormState> {
	return handleAction(async () => {
		const data = decode(formData);
		const providerType = data.providerType;

		if (!isSimpleEmailIdentityProvider(providerType)) {
			return { success: false, error: "Unknown provider type" };
		}

		let value: string;
		let displayName: string;

		if (providerType === "inbound") {
			const label = String(data.label || "").trim();
			if (!label) {
				return { success: false, error: "Identity label is required" };
			}
			const slug = slugify(label);
			if (!slug) {
				return { success: false, error: "Invalid identity label" };
			}
			value = `${slug}@inbound.kurrier`;
			displayName = label;
		} else {
			value = String(data.value || "")
				.trim()
				.toLowerCase();
			if (!value || !value.includes("@")) {
				return { success: false, error: "A valid email address is required" };
			}
			displayName = value;
		}

		const workspaceId = await getWorkspaceId();
		const user = await isSignedIn();
		const userId = String(user?.id || "");

		if (!userId) {
			return {
				success: false,
				error: "Not signed in",
			};
		}

		const rls = await rlsClient();

		const [provider] = await rls((tx) =>
			tx
				.select()
				.from(providers)
				.where(
					and(
						eq(providers.workspaceId, workspaceId),
						eq(providers.ownerId, userId),
						eq(providers.type, providerType),
					),
				)
				.limit(1),
		);

		if (!provider) {
			return {
				success: false,
				error: `${providerType} provider is not initialized`,
			};
		}

		const [existingIdentity] = await rls((tx) =>
			tx
				.select({ id: identities.id })
				.from(identities)
				.where(
					and(
						eq(identities.workspaceId, workspaceId),
						eq(identities.kind, "email"),
						eq(identities.value, value),
					),
				)
				.limit(1),
		);

		if (existingIdentity) {
			return {
				success: false,
				error: `Identity ${value} already exists`,
			};
		}

		const identityData = IdentityInsertSchema.parse({
			workspaceId,
			ownerId: userId,
			kind: "email",
			value,
			displayName,
			providerId: provider.id,
			status: "verified",
			sharedWithWorkspace: true,
			metaData: {
				provider: providerType,
			},
		});

		const [identity] = await rls((tx) =>
			tx
				.insert(identities)
				.values(identityData as IdentityCreate)
				.returning(),
		);
		await assignIdentityToAllWorkspaceMembers(identity);
		await initializeMailboxes(identity, userId, workspaceId);

		revalidatePath(DASHBOARD_PATH);
		return {
			success: true,
			message: `Created ${value}`,
		};
	});
}

export const fetchProviderIdentities = async (
	providerType: SimpleEmailIdentityProvider,
) => {
	const rls = await rlsClient();
	return rls((tx) =>
		tx
			.select({
				identity: identities,
				provider: providers,
			})
			.from(identities)
			.innerJoin(providers, eq(identities.providerId, providers.id))
			.where(
				and(eq(identities.kind, "email"), eq(providers.type, providerType)),
			)
			.orderBy(desc(identities.createdAt)),
	);
};

export type FetchProviderIdentitiesResult = Awaited<
	ReturnType<typeof fetchProviderIdentities>
>;
export type FetchProviderIdentitiesResultRow =
	FetchProviderIdentitiesResult[number];

export const deleteProviderIdentity = async (
	identityId: string,
	providerType: SimpleEmailIdentityProvider,
): Promise<FormState> => {
	return handleAction(async () => {
		const rls = await rlsClient();
		const workspaceId = await getWorkspaceId();

		const [identity] = await rls((tx) =>
			tx
				.select({
					identity: identities,
					provider: providers,
				})
				.from(identities)
				.innerJoin(providers, eq(identities.providerId, providers.id))
				.where(
					and(eq(identities.id, identityId), eq(providers.type, providerType)),
				)
				.limit(1),
		);

		if (!identity) {
			return {
				success: false,
				error: `${providerType} identity not found`,
			};
		}

		await enqueueIdentityCleanup(identity.identity.id, workspaceId);

		await rls((tx) =>
			tx.delete(identities).where(eq(identities.id, identity.identity.id)),
		);

		revalidatePath(DASHBOARD_PATH);
		revalidatePath("/w/[workspaceId]/dashboard/platform/identities");

		return {
			success: true,
			message: "Identity deleted",
		};
	});
};

// Back-compat wrappers around the generic functions above, keeping the
// original "inbound"-specific names/signatures so InboundCard/
// InboundIdentityCard/NewInboundIdentityForm stay untouched (smaller diff
// against upstream, which also edits these files).
export async function createInboundIdentity(
	_prev: FormState,
	formData: FormData,
): Promise<FormState> {
	const fd = new FormData();
	formData.forEach((v, k) => fd.append(k, v));
	fd.set("providerType", "inbound");
	return createProviderIdentity(_prev, fd);
}

export const fetchInboundIdentities = async () =>
	fetchProviderIdentities("inbound");
export type FetchInboundIdentitiesResult = FetchProviderIdentitiesResult;
export type FetchInboundIdentitiesResultRow = FetchProviderIdentitiesResultRow;

export const deleteInboundIdentity = async (identityId: string) =>
	deleteProviderIdentity(identityId, "inbound");

export type GoogleOAuthConfig = {
	clientId: string;
	clientSecret: string;
};

const GOOGLE_MAIL_OAUTH_SECRET_NAME = "GOOGLE_MAIL_OAUTH_CONFIG";
const CUSTOM_EMAIL_PROVIDERS_SECRET_NAME = "CUSTOM_EMAIL_PROVIDERS";

export async function fetchCustomEmailProviders() {
	const rls = await rlsClient();
	const session = await currentSession();
	const workspaceId = await getWorkspaceId();

	const [row] = await rls((tx) =>
		tx
			.select({
				id: secretsMeta.id,
			})
			.from(secretsMeta)
			.where(
				and(
					eq(secretsMeta.workspaceId, workspaceId),
					eq(secretsMeta.name, CUSTOM_EMAIL_PROVIDERS_SECRET_NAME),
					eq(secretsMeta.managedBy, "user"),
				),
			)
			.limit(1),
	);

	if (!row) {
		return getCustomEmailProviders();
	}

	const { vault } = await getSecret(session, row.id, workspaceId);

	if (!vault?.decrypted_secret) {
		return getCustomEmailProviders();
	}

	return parseCustomEmailProvidersValue(vault.decrypted_secret);
}

export async function fetchGoogleOAuthConfig(): Promise<GoogleOAuthConfig | null> {
	const rls = await rlsClient();
	const session = await currentSession();
	const workspaceId = await getWorkspaceId();

	const [row] = await rls((tx) =>
		tx
			.select({
				id: secretsMeta.id,
			})
			.from(secretsMeta)
			.where(
				and(
					eq(secretsMeta.workspaceId, workspaceId),
					eq(secretsMeta.name, GOOGLE_MAIL_OAUTH_SECRET_NAME),
					eq(secretsMeta.managedBy, "user"),
				),
			)
			.limit(1),
	);

	if (!row) return null;

	const { vault } = await getSecret(session, row.id, workspaceId);

	if (!vault?.decrypted_secret) return null;

	try {
		const parsed = JSON.parse(vault.decrypted_secret);

		if (!parsed?.clientId || !parsed?.clientSecret) {
			return null;
		}

		return {
			clientId: String(parsed.clientId),
			clientSecret: String(parsed.clientSecret),
		};
	} catch {
		return null;
	}
}

export async function hasGoogleOAuthConfig(): Promise<boolean> {
	const config = await fetchGoogleOAuthConfig();

	if (config) {
		return true;
	}

	return Boolean(
		process.env.GOOGLE_MAIL_CLIENT_ID && process.env.GOOGLE_MAIL_CLIENT_SECRET,
	);
}

export async function saveGoogleOAuthConfig(
	_prev: FormState,
	formData: FormData,
): Promise<FormState> {
	return handleAction(async () => {
		const data = decode(formData);

		const clientId = String(data.clientId ?? "").trim();
		const clientSecret = String(data.clientSecret ?? "").trim();

		if (!clientId || !clientSecret) {
			return {
				success: false,
				error: "Google Client ID and Client Secret are required.",
			};
		}

		const session = await currentSession();
		const workspaceId = await getWorkspaceId();

		const { canCreateProvider, reason } = await access("canCreateProvider");
		if (!canCreateProvider) {
			return {
				success: false,
				error: reason ?? "dashboard.providerCreationDisabled",
			};
		}

		const rls = await rlsClient();

		const [existing] = await rls((tx) =>
			tx
				.select()
				.from(secretsMeta)
				.where(
					and(
						eq(secretsMeta.workspaceId, workspaceId),
						eq(secretsMeta.name, GOOGLE_MAIL_OAUTH_SECRET_NAME),
						eq(secretsMeta.managedBy, "user"),
					),
				)
				.limit(1),
		);

		const value = JSON.stringify({
			clientId,
			clientSecret,
		});

		if (existing) {
			await updateSecret(session, workspaceId, existing.id, {
				value,
				description: "Google Mail OAuth credentials",
			});
		} else {
			await createSecret(session, workspaceId, {
				name: GOOGLE_MAIL_OAUTH_SECRET_NAME,
				value,
				description: "Google Mail OAuth credentials",
				managedBy: "user",
			});
		}

		revalidatePath(DASHBOARD_PATH);

		return {
			success: true,
			message: "Google Mail OAuth configuration saved.",
		};
	});
}

export async function saveMailtrapCredentials(
	_prev: FormState,
	formData: FormData,
): Promise<FormState> {
	return handleAction(async () => {
		const data = decode(formData);

		const providerId = String(data.providerId || "").trim();
		const apiToken = String(data.apiToken || "").trim();
		const webhookSecret = String(data.webhookSecret || "").trim();

		if (!providerId) {
			return { success: false, error: "Missing provider id" };
		}

		if (!apiToken || !webhookSecret) {
			return {
				success: false,
				error: "Mailtrap API token and webhook secret are required",
			};
		}

		const session = await currentSession();
		const workspaceId = await getWorkspaceId();

		const { canCreateProvider, reason } = await access("canCreateProvider");
		if (!canCreateProvider) {
			return {
				success: false,
				error: reason ?? "dashboard.providerCreationDisabled",
			};
		}

		const rls = await rlsClient();

		const value = JSON.stringify({
			MAILTRAP_API_TOKEN: apiToken,
			MAILTRAP_WEBHOOK_SECRET: webhookSecret,
		});

		const [existing] = await rls((tx) =>
			tx
				.select()
				.from(providerSecrets)
				.where(eq(providerSecrets.providerId, providerId)),
		);

		if (existing) {
			await updateSecret(session, workspaceId, existing.secretId, { value });
		} else {
			const secret = await createSecret(session, workspaceId, {
				name: `mailtrap-${providerId}`,
				value,
				description: "Mailtrap API token and webhook signing secret",
			});

			await rls((tx) =>
				tx.insert(providerSecrets).values({
					providerId,
					secretId: secret.id,
				}),
			);
		}

		revalidatePath(DASHBOARD_PATH);

		return {
			success: true,
			message: "Mailtrap credentials saved",
		};
	});
}

// Mailtrap API helpers for verifying the connection and listing inboxes
const MAILTRAP_TIMEOUT_MS = 10_000; // 10 seconds
const MAILTRAP_MAX_FOLDERS_CHECKED = 5; // Limit the number of folders to check

async function mailtrapGet(url: string, apiToken: string) {
	const response = await fetch(url, {
		headers: { "Api-Token": apiToken },
		signal: AbortSignal.timeout(MAILTRAP_TIMEOUT_MS),
	});

	if (!response.ok) {
		throw new Error(`Mailtrap API error: HTTP ${response.status}`);
	}

	return response.json();
}

// List all inboxes in the Mailtrap account,
// up to MAILTRAP_MAX_FOLDERS_CHECKED number of folders checked
// (to avoid excessive API calls).
// Returns a `truncated` flag if there are more folders than checked.
async function listMailtrapInboxAddresses(apiToken: string): Promise<{
	inboxes: { name: string; address: string }[];
	truncated: boolean;
}> {
	const folders: { id: number }[] = await mailtrapGet(
		"https://mailtrap.io/api/inbound/folders",
		apiToken,
	);

	const checkedFolders = folders.slice(0, MAILTRAP_MAX_FOLDERS_CHECKED);

	const inboxesByFolder = await Promise.all(
		checkedFolders.map((folder) =>
			mailtrapGet(
				`https://mailtrap.io/api/inbound/folders/${folder.id}/inboxes`,
				apiToken,
			),
		),
	);

	return {
		inboxes: inboxesByFolder.flat(),
		truncated: folders.length > checkedFolders.length,
	};
}

export const verifyMailtrapConnection = async (
	_prev: FormState,
	formData: FormData,
): Promise<FormState<VerifyResult>> => {
	return handleAction(async () => {
		const providerId = String(formData.get("providerId") || "").trim();

		if (!providerId) {
			return { success: false, error: "Missing provider id" };
		}

		const [providerSecret] = await fetchDecryptedSecrets({
			linkTable: providerSecrets,
			foreignCol: providerSecrets.providerId,
			secretIdCol: providerSecrets.secretId,
			parentId: providerId,
		});

		const credentials = providerSecret?.parsedSecret;
		const apiToken = credentials?.MAILTRAP_API_TOKEN;

		let res: VerifyResult;

		if (!apiToken) {
			res = { ok: false, message: "No Mailtrap API token configured" };
		} else {
			try {
				const { inboxes, truncated } =
					await listMailtrapInboxAddresses(apiToken);

				res = inboxes.length
					? {
							ok: true,
							message: `Found ${inboxes.length} inbound inbox(es)${
								truncated ? " (showing the first few folders)" : ""
							}: ${inboxes.map((i) => `${i.address} (${i.name})`).join(", ")}`,
							meta: { inboxes },
						}
					: {
							ok: true,
							message: truncated
								? `Token is valid, but no inbound inboxes were found in the first ${MAILTRAP_MAX_FOLDERS_CHECKED} folders; additional folders were not checked.`
								: "Token is valid, but no inbound inboxes exist on this account yet.",
							meta: { inboxes: [] },
						};
			} catch (err: any) {
				res = {
					ok: false,
					message: err?.message ?? "Could not reach the Mailtrap API",
				};
			}
		}

		if (providerSecret) {
			const session = await currentSession();
			const workspaceId = await getWorkspaceId();

			await updateSecret(session, workspaceId, providerSecret.metaId, {
				value: JSON.stringify({ ...credentials, verified: res.ok }),
			});
		}

		revalidatePath(DASHBOARD_PATH);

		return res.ok
			? { success: true, message: res.message, data: res }
			: { success: false, error: res.message, data: res };
	});
};

export async function saveCustomEmailProvider(
	_prev: FormState,
	formData: FormData,
): Promise<FormState> {
	return handleAction(async () => {
		const data = decode(formData);

		const name = String(data.name ?? "").trim();
		const description = String(data.description ?? "").trim();
		const credentialMode = String(data.credentialMode ?? "shared");

		const smtpHost = String(data.smtpHost ?? "").trim();
		const smtpPort = Number(data.smtpPort);
		const smtpSecure = data.smtpSecure === "true";
		const smtpPool = data.smtpPool === "true";

		const imapHost = String(data.imapHost ?? "").trim();
		const imapPort = Number(data.imapPort);
		const imapSecure = data.imapSecure === "true";

		if (!name || !smtpHost || !smtpPort) {
			return {
				success: false,
				error: "Provider name, SMTP host and SMTP port are required.",
			};
		}

		const id = name
			.toLowerCase()
			.trim()
			.replace(/[^a-z0-9_-]+/g, "-")
			.replace(/^-+|-+$/g, "");

		if (!id) {
			return {
				success: false,
				error: "Could not create a valid provider id from the name.",
			};
		}

		const provider = CustomEmailProviderSchema.parse({
			id,
			name,
			description: description || undefined,
			credentialMode,
			smtp: {
				host: smtpHost,
				port: smtpPort,
				secure: smtpSecure,
				pool: smtpPool,
			},
			...(imapHost
				? {
						imap: {
							host: imapHost,
							port: imapPort,
							secure: imapSecure,
						},
					}
				: {}),
		});

		const existingProviders = await fetchCustomEmailProviders();

		if (existingProviders.some((item) => item.id === provider.id)) {
			return {
				success: false,
				error: "An email provider with this name already exists.",
			};
		}

		const providers = [...existingProviders, provider];

		const session = await currentSession();
		const workspaceId = await getWorkspaceId();

		const { canCreateProvider, reason } = await access("canCreateProvider");

		if (!canCreateProvider) {
			return {
				success: false,
				error: reason ?? "dashboard.providerCreationDisabled",
			};
		}

		const rls = await rlsClient();

		const [existing] = await rls((tx) =>
			tx
				.select()
				.from(secretsMeta)
				.where(
					and(
						eq(secretsMeta.workspaceId, workspaceId),
						eq(secretsMeta.name, CUSTOM_EMAIL_PROVIDERS_SECRET_NAME),
						eq(secretsMeta.managedBy, "user"),
					),
				)
				.limit(1),
		);

		const value = JSON.stringify(providers);

		if (existing) {
			await updateSecret(session, workspaceId, existing.id, {
				value,
				description: "Configured email provider presets",
			});
		} else {
			await createSecret(session, workspaceId, {
				name: CUSTOM_EMAIL_PROVIDERS_SECRET_NAME,
				value,
				description: "Configured email provider presets",
				managedBy: "user",
			});
		}

		revalidatePath(DASHBOARD_PATH);

		return {
			success: true,
			message: "Email provider added.",
		};
	});
}

export async function deleteCustomEmailProvider(
	providerId: string,
): Promise<FormState> {
	return handleAction(async () => {
		const providers = await fetchCustomEmailProviders();

		const nextProviders = providers.filter(
			(provider) => provider.id !== providerId,
		);

		if (nextProviders.length === providers.length) {
			return {
				success: false,
				error: "Email provider not found.",
			};
		}

		const session = await currentSession();
		const workspaceId = await getWorkspaceId();
		const rls = await rlsClient();

		const [existing] = await rls((tx) =>
			tx
				.select()
				.from(secretsMeta)
				.where(
					and(
						eq(secretsMeta.workspaceId, workspaceId),
						eq(secretsMeta.name, CUSTOM_EMAIL_PROVIDERS_SECRET_NAME),
						eq(secretsMeta.managedBy, "user"),
					),
				)
				.limit(1),
		);

		if (!existing) {
			return {
				success: false,
				error: "Configured email provider secret not found.",
			};
		}

		if (nextProviders.length === 0) {
			await deleteSecretAdmin(existing.id);
		} else {
			await updateSecret(session, workspaceId, existing.id, {
				value: JSON.stringify(nextProviders),
				description: "Configured email provider presets",
			});
		}

		revalidatePath(DASHBOARD_PATH);

		return {
			success: true,
			message: "Email provider removed.",
		};
	});
}

export async function fetchMicrosoftAccounts() {
	const rls = await rlsClient();

	return rls((tx) =>
		tx
			.select()
			.from(microsoftAccounts)
			.orderBy(desc(microsoftAccounts.createdAt)),
	);
}

export type FetchMicrosoftAccountsResult = Awaited<
	ReturnType<typeof fetchMicrosoftAccounts>
>;

export type FetchMicrosoftAccountsResultRow =
	FetchMicrosoftAccountsResult[number];

export async function disconnectMicrosoftAccount(
	accountId: string,
): Promise<FormState> {
	return handleAction(async () => {
		const workspaceId = await getWorkspaceId();
		const rls = await rlsClient();

		const [account] = await rls((tx) =>
			tx
				.select()
				.from(microsoftAccounts)
				.where(
					and(
						eq(microsoftAccounts.id, accountId),
						eq(microsoftAccounts.workspaceId, workspaceId),
					),
				)
				.limit(1),
		);

		if (!account) {
			return {
				success: false,
				error: "Microsoft account not found.",
			};
		}

		if (account.identityId) {
			return {
				success: false,
				error:
					"Remove the linked email identity before disconnecting this Microsoft account.",
			};
		}

		await rls((tx) =>
			tx
				.delete(microsoftAccounts)
				.where(
					and(
						eq(microsoftAccounts.id, accountId),
						eq(microsoftAccounts.workspaceId, workspaceId),
						isNull(microsoftAccounts.identityId),
					),
				),
		);

		for (const secretId of new Set(
			[account.accessTokenSecretId, account.refreshTokenSecretId].filter(
				(id): id is string => Boolean(id),
			),
		)) {
			await deleteSecretAdmin(secretId);
		}

		revalidatePath(DASHBOARD_PATH);

		return {
			success: true,
			message: "Microsoft account disconnected.",
		};
	});
}
