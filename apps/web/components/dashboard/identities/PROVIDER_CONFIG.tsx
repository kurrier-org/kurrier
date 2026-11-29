import type { Providers } from "@schema";

export const PROVIDER_CONFIG: Record<
	Providers,
	{
		name: string;
		dot: string;
		chip: string;
		chipDark: string;
		textDark: string;
	}
> = {
	s3: {
		name: "AWS S3",
		dot: "bg-orange-500",
		chip: "bg-orange-50 border-orange-200 text-orange-700",
		chipDark: "dark:bg-orange-500/10 dark:border-orange-900/40",
		textDark: "dark:text-orange-300",
	},
	ses: {
		name: "Amazon SES",
		dot: "bg-orange-500",
		chip: "bg-orange-50 border-orange-200 text-orange-700",
		chipDark: "dark:bg-orange-500/10 dark:border-orange-900/40",
		textDark: "dark:text-orange-300",
	},
	google: {
		name: "Google Workspace / Gmail",
		dot: "bg-red-500",
		chip: "bg-red-50 border-red-200 text-red-700",
		chipDark: "dark:bg-red-500/10 dark:border-red-900/40",
		textDark: "dark:text-red-300",
	},
	sendgrid: {
		name: "SendGrid",
		dot: "bg-blue-500",
		chip: "bg-blue-50 border-blue-200 text-blue-700",
		chipDark: "dark:bg-blue-500/10 dark:border-blue-900/40",
		textDark: "dark:text-blue-300",
	},
	mailgun: {
		name: "Mailgun",
		dot: "bg-red-500",
		chip: "bg-red-50 border-red-200 text-red-700",
		chipDark: "dark:bg-red-500/10 dark:border-red-900/40",
		textDark: "dark:text-red-300",
	},
	postmark: {
		name: "Postmark",
		dot: "bg-yellow-500",
		chip: "bg-yellow-50 border-yellow-200 text-yellow-700",
		chipDark: "dark:bg-yellow-500/10 dark:border-yellow-900/30",
		textDark: "dark:text-yellow-300",
	},
	smtp: {
		name: "Custom SMTP",
		dot: "bg-gray-500",
		chip: "bg-gray-50 border-gray-200 text-gray-700",
		chipDark: "dark:bg-gray-500/10 dark:border-gray-900/40",
		textDark: "dark:text-gray-300",
	},
	inbound: {
		name: "Kurrier Inbound",
		dot: "bg-cyan-500",
		chip: "bg-cyan-50 border-cyan-200 text-cyan-700",
		chipDark: "dark:bg-cyan-500/10 dark:border-cyan-900/40",
		textDark: "dark:text-cyan-300",
	},
	jmap: {
		name: "JMAP",
		dot: "bg-violet-500",
		chip: "bg-violet-50 border-violet-200 text-violet-700",
		chipDark: "dark:bg-violet-500/10 dark:border-violet-900/40",
		textDark: "dark:text-violet-300",
	},
	mailtrap: {
		name: "Mailtrap",
		dot: "bg-emerald-500",
		chip: "bg-emerald-50 border-emerald-200 text-emerald-700",
		chipDark: "dark:bg-emerald-500/10 dark:border-emerald-900/40",
		textDark: "dark:text-emerald-300",
	},
	mailkube: {
		name: "Mailkube",
		dot: "bg-indigo-500",
		chip: "bg-indigo-50 border-indigo-200 text-indigo-700",
		chipDark: "dark:bg-indigo-500/10 dark:border-indigo-900/40",
		textDark: "dark:text-indigo-300",
	},
};
