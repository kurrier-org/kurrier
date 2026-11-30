import assert from "node:assert/strict";
import {
	afterEach,
	beforeEach,
	describe,
	it,
	type TestContext,
} from "node:test";
import { sanitizeFilename } from "@common/mail-client";
import { KURRIER_VERSION } from "@distribution/version";
import {
	type ApiKey,
	AuthenticationError,
	ConnectionError,
	CredentialResource,
	type Email,
	EmailsResource,
	InvalidRequestError,
	type SendEmailParams,
	version as sdkVersion,
} from "@mailkube/mailkube-node";
import { MailkubeMailer } from "./mailkube";

const SDK_ENV = [
	"MAILKUBE_BASE_URL",
	"MAILKUBE_LOG",
	"MAILKUBE_USER_AGENT_SUFFIX",
];
const savedEnv = Object.fromEntries(SDK_ENV.map((k) => [k, process.env[k]]));

// The SDK reads these from the environment; a developer's shell must not move the URL or header.
beforeEach(() => {
	for (const k of SDK_ENV) delete process.env[k];
});

afterEach(() => {
	for (const k of SDK_ENV) {
		if (savedEnv[k] === undefined) delete process.env[k];
		else process.env[k] = savedEnv[k];
	}
});

const SECRET = { MAILKUBE_API_KEY: "mk_test_key" };

const KEY: ApiKey = {
	object: "api_key",
	keyId: "k3v9x2m8q1w7r4t6y0p5s2a8",
	name: "production-backend",
	createdAt: "2026-09-02T08:14:03Z",
	allowedSourceIps: [],
	domain: { name: "example.com" },
	organization: { name: "Example Ltd", alias: "example" },
} as ApiKey;

const SENT: Email = {
	id: "8f1d2c3b-4a5e-6f70-8910-a1b2c3d4e5f6",
	messageId: "<8f1d2c3b-4a5e-6f70-8910-a1b2c3d4e5f6@msg.mailkube.com>",
	idempotentReplayed: false,
	isScheduled: false,
};

const rejected = (status = 422, name = "from_domain_not_allowed") =>
	new InvalidRequestError({
		errorName: name,
		message: "The from domain is not allowed for this API key.",
		statusCode: status,
		requestId: "req_1",
	});

function mockSend(
	t: TestContext,
	impl: () => Promise<Email> = async () => SENT,
) {
	return t.mock.method(
		EmailsResource.prototype,
		"send",
		async (_params: SendEmailParams) => impl(),
	);
}

function mockInfo(
	t: TestContext,
	impl: () => Promise<ApiKey> = async () => KEY,
) {
	return t.mock.method(CredentialResource.prototype, "info", impl);
}

const baseOpts = {
	from: "Ana <ana@example.com>",
	subject: "Hello",
	text: "Hi",
	html: "<p>Hi</p>",
	inReplyTo: "",
	references: [] as string[],
};

const mailer = () => MailkubeMailer.from(SECRET);

describe("configuration", () => {
	it("rejects a secret without MAILKUBE_API_KEY, whatever the environment holds", () => {
		const saved = process.env.MAILKUBE_API_KEY;
		process.env.MAILKUBE_API_KEY = "mk_env";
		try {
			assert.throws(() => MailkubeMailer.from({}), { name: "ZodError" });
		} finally {
			if (saved === undefined) delete process.env.MAILKUBE_API_KEY;
			else process.env.MAILKUBE_API_KEY = saved;
		}
	});

	it("accepts the stored secret with the verified flag", () => {
		assert.ok(MailkubeMailer.from({ ...SECRET, verified: true }));
	});
});

describe("User-Agent", () => {
	async function userAgentFor(t: TestContext): Promise<string> {
		let agent = "";
		t.mock.method(
			globalThis,
			"fetch",
			async (_url: string, init: RequestInit) => {
				agent = new Headers(init.headers).get("user-agent") ?? "";
				return Response.json({
					id: SENT.id,
					message_id: SENT.messageId,
				});
			},
		);
		await mailer().sendEmail(["bob@example.org"], baseOpts);
		return agent;
	}

	it("identifies Kurrier after the SDK's token by default", async (t) => {
		assert.equal(
			await userAgentFor(t),
			`mailkube-node/${sdkVersion} kurrier/${KURRIER_VERSION}`,
		);
	});

	it("uses MAILKUBE_USER_AGENT_SUFFIX when set", async (t) => {
		process.env.MAILKUBE_USER_AGENT_SUFFIX = "acme-mail/2.0";
		assert.equal(
			await userAgentFor(t),
			`mailkube-node/${sdkVersion} acme-mail/2.0`,
		);
	});

	it("sends the SDK's token alone when the suffix is empty", async (t) => {
		process.env.MAILKUBE_USER_AGENT_SUFFIX = "";
		assert.equal(await userAgentFor(t), `mailkube-node/${sdkVersion}`);
	});
});

describe("sendEmail", () => {
	it("maps a message onto emails.send", async (t) => {
		const send = mockSend(t);
		const res = await mailer().sendEmail(["bob@example.org"], {
			...baseOpts,
			cc: ["carl@example.org"],
			bcc: ["dina@example.org"],
			inReplyTo: "<a@x>",
			references: ["<a@x>", "<b@x>"],
			headers: { "X-Kurrier": "1" },
			attachments: [
				{
					name: "../re port.pdf",
					content: new Blob([new Uint8Array([1, 2, 3])]),
					contentType: "application/pdf",
				},
				{ name: "notes.txt", content: new Blob(["n"]), contentType: "" },
			],
		});

		assert.deepEqual(res, { success: true, MessageId: SENT.messageId });
		assert.equal(send.mock.callCount(), 1);
		assert.deepEqual(send.mock.calls[0].arguments[0], {
			from: "Ana <ana@example.com>",
			to: ["bob@example.org"],
			cc: ["carl@example.org"],
			bcc: ["dina@example.org"],
			subject: "Hello",
			text: "Hi",
			html: "<p>Hi</p>",
			headers: {
				"X-Kurrier": "1",
				"In-Reply-To": "<a@x>",
				References: "<a@x> <b@x>",
			},
			attachments: [
				{
					filename: sanitizeFilename("../re port.pdf"),
					content: new Uint8Array([1, 2, 3]),
					contentType: "application/pdf",
				},
				{
					filename: "notes.txt",
					content: new Uint8Array([110]),
					contentType: undefined,
				},
			],
		});
	});

	it("omits empty recipients, bodies, headers and attachments", async (t) => {
		const send = mockSend(t);
		await mailer().sendEmail(["bob@example.org"], {
			...baseOpts,
			cc: [],
			bcc: [],
			text: "",
			html: "<p>Only HTML</p>",
		});

		assert.deepEqual(send.mock.calls[0].arguments[0], {
			from: "Ana <ana@example.com>",
			to: ["bob@example.org"],
			cc: undefined,
			bcc: undefined,
			subject: "Hello",
			text: undefined,
			html: "<p>Only HTML</p>",
			headers: undefined,
			attachments: undefined,
		});
	});

	it("falls back to the email id when the API returns no Message-ID", async (t) => {
		mockSend(t, async () => ({ ...SENT, messageId: undefined }));
		const res = await mailer().sendEmail(["bob@example.org"], baseOpts);
		assert.deepEqual(res, { success: true, MessageId: SENT.id });
	});

	it("keeps the newest References that fit in 998 characters", async (t) => {
		const send = mockSend(t);
		const ids = Array.from(
			{ length: 30 },
			(_, i) => `<${String(i).padStart(2, "0")}${"x".repeat(40)}@example.org>`,
		);
		await mailer().sendEmail(["bob@example.org"], {
			...baseOpts,
			references: ids,
		});

		const header = send.mock.calls[0].arguments[0].headers?.References ?? "";
		assert.ok(header.length <= 998);
		// 56-character IDs: 17 fit in 998 characters (968), 18 would need 1025.
		assert.equal(header.split(" ").length, 17);
		assert.ok(header.endsWith(ids[29]));
		assert.ok(!header.includes(ids[0]));
		assert.deepEqual(
			header.split(" "),
			ids.slice(ids.length - header.split(" ").length),
		);
	});

	it("drops References when a single ID is over the cap", async (t) => {
		const send = mockSend(t);
		await mailer().sendEmail(["bob@example.org"], {
			...baseOpts,
			references: [`<${"x".repeat(1000)}@example.org>`],
		});
		assert.equal(send.mock.calls[0].arguments[0].headers, undefined);
	});

	it("returns the API error message on a rejected send", async (t) => {
		mockSend(t, async () => {
			throw rejected();
		});
		const res = await mailer().sendEmail(["bob@example.org"], baseOpts);
		assert.deepEqual(res, {
			success: false,
			error: "The from domain is not allowed for this API key.",
		});
	});

	it("returns the connection error message", async (t) => {
		mockSend(t, async () => {
			throw new ConnectionError("fetch failed");
		});
		const res = await mailer().sendEmail(["bob@example.org"], baseOpts);
		assert.deepEqual(res, { success: false, error: "fetch failed" });
	});

	it("returns a fallback message for a non-Error rejection", async (t) => {
		mockSend(t, async () => {
			throw "boom";
		});
		const res = await mailer().sendEmail(["bob@example.org"], baseOpts);
		assert.deepEqual(res, { success: false, error: "Mailkube send failed" });
	});
});

describe("sendTestEmail", () => {
	it("sends from the given address without reading the key", async (t) => {
		const send = mockSend(t);
		const info = mockInfo(t);
		const ok = await mailer().sendTestEmail("bob@example.org", {
			from: "ana@example.com",
		});

		assert.equal(ok, true);
		assert.equal(info.mock.callCount(), 0);
		assert.equal(send.mock.calls[0].arguments[0].from, "ana@example.com");
	});

	it("sends from the key's domain when no from is given", async (t) => {
		const send = mockSend(t);
		mockInfo(t);
		await mailer().sendTestEmail("bob@example.org", { subject: "S" });
		assert.equal(send.mock.calls[0].arguments[0].from, "no-reply@example.com");
	});

	it("uses the default subject and body without options", async (t) => {
		const send = mockSend(t);
		mockInfo(t);
		assert.equal(await mailer().sendTestEmail("bob@example.org"), true);

		const params = send.mock.calls[0].arguments[0];
		assert.equal(params.from, "no-reply@example.com");
		assert.equal(params.subject, "Test email");
		assert.equal(
			params.text,
			"This is a test email from your Mailkube provider.",
		);
		assert.equal(params.html, undefined);
		assert.deepEqual(params.to, ["bob@example.org"]);
	});

	it("passes the subject and body through", async (t) => {
		const send = mockSend(t);
		await mailer().sendTestEmail("bob@example.org", {
			from: "ana@example.com",
			subject: "Check",
			body: "Body",
		});

		const params = send.mock.calls[0].arguments[0];
		assert.equal(params.subject, "Check");
		assert.equal(params.text, "Body");
	});

	it("returns false when the send fails", async (t) => {
		mockSend(t, async () => {
			throw rejected();
		});
		assert.equal(
			await mailer().sendTestEmail("bob@example.org", {
				from: "ana@example.com",
			}),
			false,
		);
	});

	it("returns false when the key cannot be read", async (t) => {
		const send = mockSend(t);
		mockInfo(t, async () => {
			throw new ConnectionError("fetch failed");
		});
		assert.equal(await mailer().sendTestEmail("bob@example.org"), false);
		assert.equal(send.mock.callCount(), 0);
	});
});

describe("verify", () => {
	it("reports the key and its domain", async (t) => {
		mockInfo(t);
		assert.deepEqual(await mailer().verify("id"), {
			ok: true,
			message: "Mailkube API key verified",
			meta: {
				provider: "mailkube",
				send: true,
				keyId: KEY.keyId,
				domain: "example.com",
			},
		});
	});

	it("reports the API error", async (t) => {
		mockInfo(t, async () => {
			throw new AuthenticationError({
				errorName: "invalid_api_key",
				message: "API key is invalid.",
				statusCode: 403,
				requestId: "req_2",
			});
		});
		assert.deepEqual(await mailer().verify("id"), {
			ok: false,
			message: "API key is invalid.",
			meta: { status: 403, errorName: "invalid_api_key", requestId: "req_2" },
		});
	});

	it("reports any other failure without meta", async (t) => {
		mockInfo(t, async () => {
			throw "boom";
		});
		assert.deepEqual(await mailer().verify("id"), {
			ok: false,
			message: "Mailkube verify failed",
			meta: undefined,
		});
	});
});

describe("domains", () => {
	const verified = {
		domain: "example.com",
		status: "verified",
		dns: [],
		meta: { info: "DNS for this domain is managed in Mailkube" },
	};

	it("accepts the key's domain whatever its case or spacing", async (t) => {
		mockInfo(t);
		assert.deepEqual(await mailer().addDomain(" Example.COM ", {}), verified);
	});

	it("refuses another domain with the key's domain in the error", async (t) => {
		mockInfo(t);
		await assert.rejects(mailer().addDomain("other.com", {}), {
			message: "This Mailkube API key sends for example.com",
		});
	});

	it("rejects when the key cannot be read", async (t) => {
		mockInfo(t, async () => {
			throw rejected(403, "invalid_api_key");
		});
		await assert.rejects(
			mailer().addDomain("example.com", {}),
			InvalidRequestError,
		);
	});

	it("verifies the key's domain", async (t) => {
		mockInfo(t);
		assert.deepEqual(await mailer().verifyDomain("example.com"), verified);
	});

	it("fails another domain, naming the key's", async (t) => {
		mockInfo(t);
		assert.deepEqual(await mailer().verifyDomain("other.com"), {
			domain: "other.com",
			status: "failed",
			dns: [],
			meta: { error: "This Mailkube API key sends for example.com" },
		});
	});

	it("fails with the error when the key cannot be read", async (t) => {
		mockInfo(t, async () => {
			throw new ConnectionError("fetch failed");
		});
		assert.deepEqual(await mailer().verifyDomain("example.com"), {
			domain: "example.com",
			status: "failed",
			dns: [],
			meta: { error: "fetch failed" },
		});
	});

	it("falls back to a fixed message for a non-Error failure", async (t) => {
		mockInfo(t, async () => {
			throw "boom";
		});
		const res = await mailer().verifyDomain("example.com");
		assert.deepEqual(res.meta, { error: "Mailkube domain check failed" });
	});

	it("removes a domain without calling the API", async (t) => {
		const info = mockInfo(t);
		assert.deepEqual(await mailer().removeDomain("example.com"), {
			domain: "example.com",
			status: "unverified",
			dns: [],
			meta: { info: "Mailkube domains are managed in the Mailkube dashboard" },
		});
		assert.equal(info.mock.callCount(), 0);
	});
});

describe("email identities", () => {
	it("adds an address without changing anything remotely", async () => {
		assert.deepEqual(await mailer().addEmail("ana@example.com", ""), {
			address: "ana@example.com",
			ruleName: "",
			ruleSetName: "",
			created: false,
			slug: "",
		});
	});

	it("removes nothing remotely", async () => {
		assert.deepEqual(await mailer().removeEmail("ana@example.com", {}), {
			removed: false,
		});
	});
});
