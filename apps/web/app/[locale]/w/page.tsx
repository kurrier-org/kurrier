import { redirect } from "next/navigation";
import { getDefaultWorkspacePath, isSignedIn } from "@/lib/auth-internal";
import { withLocale } from "@/lib/utils";

export default async function WorkspaceIndexPage({
	params,
}: {
	params: Promise<{ locale: string }>;
}) {
	const { locale } = await params;
	const user = await isSignedIn();

	if (!user) {
		redirect(withLocale(locale, "/auth/login"));
	}

	redirect(withLocale(locale, await getDefaultWorkspacePath(user)));
}
