import { z } from "zod";

export const providersList = [
	"smtp",
	"google",
	"ses",
	"mailgun",
	"postmark",
	"sendgrid",
	"s3",
	"inbound",
	"jmap",
	"mailtrap",
	"mailkube",
] as const;
export const ProvidersEnum = z.enum(providersList);
export type Providers = z.infer<typeof ProvidersEnum>;

/** UI label for each provider key */
export const ProviderLabels: Record<Providers, string> = {
	smtp: "Generic SMTP",
	ses: "Amazon SES",
	mailgun: "Mailgun",
	postmark: "Postmark",
	sendgrid: "SendGrid",
	google: "Google",
	inbound: "Kurrier Inbound",
	jmap: "JMAP",
	mailtrap: "Mailtrap Inbound",
	mailkube: "Mailkube",

	s3: "S3 Compatible Storage",
};

/** Minimal spec used by the Providers page */
export type ProviderSpec = {
	key: Exclude<Providers, "smtp">; // SMTP is shown separately
	name: string;
	docsUrl: string;
	requiredEnv: string[];
};

/** Catalog for API providers (non-SMTP) */
export const PROVIDERS: ProviderSpec[] = [
	{
		key: "ses",
		name: ProviderLabels.ses,
		docsUrl: "https://docs.aws.amazon.com/ses/latest/dg/Welcome.html",
		requiredEnv: ["SES_ACCESS_KEY_ID", "SES_SECRET_ACCESS_KEY", "SES_REGION"],
	},
	{
		key: "sendgrid",
		name: ProviderLabels.sendgrid,
		docsUrl: "https://docs.sendgrid.com/",
		requiredEnv: ["SENDGRID_API_KEY"],
	},
	{
		key: "mailgun",
		name: ProviderLabels.mailgun,
		docsUrl: "https://documentation.mailgun.com/",
		requiredEnv: ["MAILGUN_API_KEY"],
	},
	{
		key: "postmark",
		name: ProviderLabels.postmark,
		docsUrl: "https://postmarkapp.com/developer",
		requiredEnv: ["POSTMARK_SERVER_TOKEN", "POSTMARK_ACCOUNT_TOKEN"],
	},
	{
		key: "mailkube",
		name: ProviderLabels.mailkube,
		docsUrl: "https://docs.mailkube.com/",
		requiredEnv: ["MAILKUBE_API_KEY"],
	},
];

export const GOOGLE_SPEC = {
	key: "google" as const,
	name: ProviderLabels.google,
	docsUrl: "https://developers.google.com/gmail/api",
	requiredEnv: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
	help: "Connect Gmail or Google Workspace accounts using OAuth. No app passwords or SMTP credentials required.",
};

export const SMTP_SPEC = {
	key: "smtp" as const,
	name: ProviderLabels.smtp,
	docsUrl: "https://www.rfc-editor.org/rfc/rfc5321",
	requiredEnv: [
		"SMTP_HOST",
		"SMTP_PORT",
		"SMTP_USERNAME",
		"SMTP_PASSWORD",
		"SMTP_SECURE",
		"SMTP_POOL",
	] as const,
	optionalEnv: [
		"IMAP_HOST",
		"IMAP_PORT",
		"IMAP_USERNAME",
		"IMAP_PASSWORD",
		"IMAP_SECURE",
	] as const,
	help:
		"Works with cPanel, Office365, and most mail hosts. Provide host, port, and credentials. " +
		"Use SMTP_SECURE=true for implicit TLS (port 465); leave empty/false for STARTTLS (587). " +
		"IMAP vars are optional and only needed if you plan to receive/sync messages.",
};

export const STORAGE_PROVIDERS: ProviderSpec[] = [
	{
		key: "s3",
		name: ProviderLabels.s3,
		docsUrl: "https://docs.aws.amazon.com/s3",
		requiredEnv: ["S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY", "S3_REGION"],
	},
];

export const INBOUND_SPEC = {
	key: "inbound" as const,
	name: ProviderLabels.inbound,
	help: "Receive email directly through Kurrier’s API without configuring an external mail provider.",
};

export type JmapPreset = {
	key: string;
	name: string;
	sessionUrl: string;
	docsUrl: string;
	help: string;
};

export const JMAP_PRESETS = {
	fastmail: {
		key: "fastmail",
		name: "Fastmail",
		sessionUrl: "https://api.fastmail.com/jmap/session",
		docsUrl: "https://www.fastmail.com/dev/",
		help: "Connect Fastmail using an API token and sync mail through JMAP Core, Mail, and Submission.",
	},
} satisfies Record<string, JmapPreset>;

export type JmapPresetKey = keyof typeof JMAP_PRESETS;

export const JMAP_SPEC = {
	key: "jmap" as const,
	name: ProviderLabels.jmap,
	help: "Connect accounts from JMAP-compatible mail providers using a session endpoint and API token.",
};

export const jmapPresetList = Object.keys(JMAP_PRESETS) as [
	JmapPresetKey,
	...JmapPresetKey[],
];

export const MAILTRAP_SPEC = {
	key: "mailtrap" as const,
	name: ProviderLabels.mailtrap,
	help:
		// "Receive email through Mailtrap's inbound inboxes. Add your Mailtrap API token below, then paste the generated webhook URL into your Mailtrap inbox settings.",
		"Receive email directly from Mailtrap's Inbound Email API. We'll fetch and process the raw message and deliver it into Kurrier.",
};
