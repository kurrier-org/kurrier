import { providerSecrets, smtpAccountSecrets } from "@db";
import { ProviderLabels } from "@schema";
import React from "react";
import MailIdentities from "@/components/dashboard/identities/mail-identities";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import {
	fetchDecryptedSecrets,
	fetchGoogleAccounts,
	fetchMicrosoftAccounts,
	fetchUserIdentities,
	getProviderById,
} from "@/lib/actions/dashboard";
import {
	fetchWorkspace,
	fetchWorkspaceMembers,
	workspaceIdentityAssignments,
} from "@/lib/actions/workspace";
import { getDictionary } from "@/lib/dictionaries";
import { parseSecret } from "@/lib/utils";
import { getWorkspaceRole } from "@/lib/actions/clients";

async function Page({ params }: { params: Promise<{ locale: string }> }) {
	const { locale } = await params;
	const dict = await getDictionary(locale);

	const [userSmtpAccounts, userProviderAccounts] = await Promise.all([
		fetchDecryptedSecrets({
			linkTable: smtpAccountSecrets,
			foreignCol: smtpAccountSecrets.accountId,
			secretIdCol: smtpAccountSecrets.secretId,
		}),
		fetchDecryptedSecrets({
			linkTable: providerSecrets,
			foreignCol: providerSecrets.providerId,
			secretIdCol: providerSecrets.secretId,
		}),
	]);

	const userIdentities = (await fetchUserIdentities()).filter(
		(row) => row.identities.metaData?.provider !== "kurrier-mail",
	);

	const [googleAccounts, microsoftAccounts] = await Promise.all([
		fetchGoogleAccounts(),
		fetchMicrosoftAccounts(),
	]);

	const options = [];
	const emailProviderTypes = ["ses", "mailgun", "postmark", "mailkube"];

	for (const providerAccount of userProviderAccounts) {
		const secret = parseSecret(providerAccount);

		if (secret.verified) {
			const provider = await getProviderById(
				String(providerAccount.linkRow.providerId),
			);

			if (!provider || !emailProviderTypes.includes(provider.type)) {
				continue;
			}

			const providerTypeKey = `providerName${provider.type.charAt(0).toUpperCase()}${provider.type.slice(1)}`;
			const providerName =
				(dict.platform as Record<string, string>)[providerTypeKey] ||
				ProviderLabels[provider.type] ||
				dict.platform.unknownProvider;

			options.push({
				label: providerName,
				value: `provider-${String(providerAccount.linkRow.id)}`,
			});
		}
	}

	for (const smtpAccount of userSmtpAccounts) {
		const secret = parseSecret(smtpAccount);

		if (secret.sendVerified || secret.receiveVerified) {
			options.push({
				label: `${dict.platform.smtpAccountLabelPrefix}${secret.label})`,
				value: `smtp-${String(smtpAccount.linkRow.id)}`,
			});
		}
	}

	for (const googleAccount of googleAccounts) {
		const canSend = googleAccount.scopes?.includes(
			"https://www.googleapis.com/auth/gmail.send",
		);

		const verified =
			googleAccount.status === "connected" &&
			canSend &&
			!googleAccount.lastError;

		if (verified) {
			options.push({
				label: `${dict.platform.googleAccountLabelPrefix}${googleAccount.email})`,
				value: `google-${googleAccount.id}`,
			});
		}
	}

	for (const account of microsoftAccounts) {
		const canSend = account.scopes?.includes(
			"https://outlook.office.com/SMTP.Send",
		);

		const canReceive = account.scopes?.includes(
			"https://outlook.office.com/IMAP.AccessAsUser.All",
		);

		const verified =
			account.status === "connected" &&
			canSend &&
			canReceive &&
			!account.lastError &&
			!account.identityId;

		if (verified) {
			options.push({
				label: `Microsoft 365 (${account.email})`,
				value: `microsoft-${account.id}`,
			});
		}
	}

	const workspace = await fetchWorkspace();

	const [workspaceMembers, workspaceUserIdentities, workspaceRole] =
		await Promise.all([
			fetchWorkspaceMembers(workspace.id),
			workspaceIdentityAssignments(),
			getWorkspaceRole(),
		]);

	const canManageIdentityAccess =
		workspaceRole === "owner" || workspaceRole === "admin";

	return (
		<>
			<header className="flex h-16 shrink-0 items-center gap-2">
				<div className="flex items-center gap-2 px-4">
					<SidebarTrigger className="-ml-1" />
					<Separator
						orientation="vertical"
						className="mr-2 data-[orientation=vertical]:h-4"
					/>
				</div>
			</header>

			<div className="flex flex-1 flex-col gap-4 p-4 pt-0">
				<MailIdentities
					userIdentities={userIdentities}
					smtpAccounts={userSmtpAccounts}
					providerAccounts={userProviderAccounts}
					providerOptions={options}
					workspace={workspace}
					workspaceMembers={workspaceMembers}
					workspaceUserIdentities={workspaceUserIdentities}
					googleAccounts={googleAccounts}
					microsoftAccounts={microsoftAccounts}
					canManageIdentityAccess={canManageIdentityAccess}
				/>
			</div>
		</>
	);
}

export default Page;
