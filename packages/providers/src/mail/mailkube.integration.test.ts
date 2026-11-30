import assert from "node:assert/strict";
import {
	afterEach,
	before,
	beforeEach,
	describe,
	it,
	mock,
	type TestContext,
} from "node:test";
import { KURRIER_VERSION } from "@distribution/version";
import { version as sdkVersion } from "@mailkube/mailkube-node";
import type { MailSendInput } from "@schema";

let createMailer: typeof import("../index").createMailer;

before(async () => {
	// packages/db has no "type": "module", so tsx loads it as CommonJS and static named imports of
	// it (google-client.ts imports { db }) fail to link. Re-export the real module under ESM.
	mock.module("@db", { exports: { ...(await import("@db")) } });
	({ createMailer } = await import("../index"));
});

const SDK_ENV = [
	"MAILKUBE_BASE_URL",
	"MAILKUBE_LOG",
	"MAILKUBE_USER_AGENT_SUFFIX",
];
const savedEnv = Object.fromEntries(SDK_ENV.map((k) => [k, process.env[k]]));

beforeEach(() => {
	for (const k of SDK_ENV) delete process.env[k];
});

afterEach(() => {
	for (const k of SDK_ENV) {
		if (savedEnv[k] === undefined) delete process.env[k];
		else process.env[k] = savedEnv[k];
	}
});

const API = "https://api.mailkube.com/mta/v1";
const SECRET = { MAILKUBE_API_KEY: "mk_test_key", verified: true };

// Response examples from Mailkube's openapi.json.
const API_KEY_ME = {
	object: "api_key",
	key_id: "k3v9x2m8q1w7r4t6y0p5s2a8",
	name: "production-backend",
	description: null,
	created_at: "2026-09-02T08:14:03Z",
	last_auth_at: "2026-10-19T16:41:22Z",
	allowed_source_ips: ["203.0.113.0/24"],
	domain: { name: "example.com" },
	organization: { name: "Example Ltd", alias: "example" },
};
const EMAIL_SENT = {
	id: "8f1d2c3b-4a5e-6f70-8910-a1b2c3d4e5f6",
	message_id: "<8f1d2c3b-4a5e-6f70-8910-a1b2c3d4e5f6@msg.mailkube.com>",
};

type Recorded = {
	method: string;
	url: string;
	headers: Headers;
	body: unknown;
};
type Answer = { status: number; body: unknown };

/**
 * A fake Mailkube API: answers the two routes the provider uses, records every request, and
 * answers anything else with 404.
 */
function fakeMailkube(
	t: TestContext,
	answers: { send?: Answer; me?: Answer } = {},
): Recorded[] {
	const recorded: Recorded[] = [];
	t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
		const method = init.method ?? "GET";
		recorded.push({
			method,
			url,
			headers: new Headers(init.headers),
			body: init.body ? JSON.parse(String(init.body)) : undefined,
		});
		const answer =
			method === "POST" && url === `${API}/emails`
				? (answers.send ?? { status: 200, body: EMAIL_SENT })
				: method === "GET" && url === `${API}/api-keys/me`
					? (answers.me ?? { status: 200, body: API_KEY_ME })
					: {
							status: 404,
							body: {
								name: "not_found",
								message: "Not found.",
								statusCode: 404,
							},
						};
		return Response.json(answer.body, { status: answer.status });
	});
	return recorded;
}

const invalidKey: Answer = {
	status: 403,
	body: {
		name: "invalid_api_key",
		message: "API key is invalid.",
		statusCode: 403,
	},
};

describe("Mailkube through createMailer", () => {
	it("sends a worker-shaped reply with an attachment", async (t) => {
		const requests = fakeMailkube(t);
		// Built as send-mail.ts builds MailSendInput for a reply.
		const input: MailSendInput = {
			to: ["bob@example.org"],
			opts: {
				from: "Ana <ana@example.com>",
				cc: [],
				bcc: [],
				subject: "Re: Plans",
				text: "See attached.",
				html: "<p>See attached.</p>",
				inReplyTo: "<first@example.org>",
				references: ["<root@example.org>", "<first@example.org>"],
				attachments: [
					{
						name: "plan.pdf",
						content: new Blob([new Uint8Array([37, 80, 68, 70])]),
						contentType: "application/pdf",
					},
				],
			},
		};

		const res = await createMailer("mailkube", SECRET).sendEmail(
			input.to,
			input.opts,
		);

		assert.deepEqual(res, { success: true, MessageId: EMAIL_SENT.message_id });
		assert.equal(requests.length, 1);
		const [req] = requests;
		assert.equal(req.method, "POST");
		assert.equal(req.url, `${API}/emails`);
		assert.equal(req.headers.get("authorization"), "Bearer mk_test_key");
		assert.equal(
			req.headers.get("user-agent"),
			`mailkube-node/${sdkVersion} kurrier/${KURRIER_VERSION}`,
		);
		assert.deepEqual(req.body, {
			from: "Ana <ana@example.com>",
			to: ["bob@example.org"],
			subject: "Re: Plans",
			text: "See attached.",
			html: "<p>See attached.</p>",
			headers: {
				"In-Reply-To": "<first@example.org>",
				References: "<root@example.org> <first@example.org>",
			},
			attachments: [
				{
					filename: "plan.pdf",
					content: Buffer.from([37, 80, 68, 70]).toString("base64"),
					content_type: "application/pdf",
				},
			],
		});
	});

	it("returns the API's reason for a rejected send", async (t) => {
		fakeMailkube(t, {
			send: {
				status: 422,
				body: {
					name: "from_domain_not_allowed",
					message: "The from domain is not allowed for this API key.",
					statusCode: 422,
				},
			},
		});

		const res = await createMailer("mailkube", SECRET).sendEmail(
			["bob@example.org"],
			{
				from: "ana@other.com",
				subject: "Hi",
				text: "Hi",
				html: "",
				inReplyTo: "",
				references: [],
			},
		);

		assert.deepEqual(res, {
			success: false,
			error: "The from domain is not allowed for this API key.",
		});
	});

	it("verifies the key the way the providers page expects", async (t) => {
		const requests = fakeMailkube(t);
		const res = await createMailer("mailkube", SECRET).verify("id", {});

		assert.equal(res.ok, true);
		assert.equal(res.meta?.send, true);
		assert.equal(res.meta?.domain, "example.com");
		assert.equal(requests[0].url, `${API}/api-keys/me`);
	});

	it("checks domains against the key's", async (t) => {
		fakeMailkube(t);
		const mailer = createMailer("mailkube", SECRET);

		assert.equal(
			(await mailer.addDomain("example.com", {})).status,
			"verified",
		);
		assert.equal((await mailer.verifyDomain("example.com")).status, "verified");
		await assert.rejects(mailer.addDomain("other.com", {}), {
			message: "This Mailkube API key sends for example.com",
		});
		assert.equal((await mailer.verifyDomain("other.com")).status, "failed");
	});

	it("reports a key whose domain cannot send", async (t) => {
		fakeMailkube(t, { me: invalidKey });
		const mailer = createMailer("mailkube", SECRET);

		const res = await mailer.verify("id", {});
		assert.equal(res.ok, false);
		assert.equal(res.meta?.errorName, "invalid_api_key");
		await assert.rejects(mailer.addDomain("example.com", {}), {
			message: "API key is invalid.",
		});
		assert.equal((await mailer.verifyDomain("example.com")).status, "failed");
	});
});
