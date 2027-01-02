const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createHmac } = require("node:crypto");
const { load, chain, root } = require("./security-test-helpers.cjs");

const h3 = {
	createError: (input) => Object.assign(new Error(input.statusMessage), input),
	getHeader: (event, name) => event.headers?.[name],
};

test("inbound webhooks fail closed without credentials and refuse unsigned requests", () => {
	const auth = load("apps/worker/lib/inbound-auth.ts", { h3: h3 });
	const previous = process.env.SENDGRID_INBOUND_TOKEN;
	try {
		delete process.env.SENDGRID_INBOUND_TOKEN;
		assert.throws(() => auth.requireInboundBasicAuth({}, "SENDGRID"), {
			statusCode: 503,
		});
		process.env.SENDGRID_INBOUND_TOKEN = "test-only-32-character-inbound-token";
		assert.throws(() => auth.requireInboundBasicAuth({}, "SENDGRID"), {
			statusCode: 401,
		});
		assert.throws(
			() =>
				auth.requireInboundBasicAuth(
					{ headers: { authorization: "Basic invalid" } },
					"SENDGRID",
				),
			{ statusCode: 401 },
		);
		auth.requireInboundBasicAuth(
			{
				headers: {
					authorization: `Basic ${Buffer.from(`kurrier:${process.env.SENDGRID_INBOUND_TOKEN}`).toString("base64")}`,
				},
			},
			"SENDGRID",
		);
	} finally {
		if (previous === undefined) delete process.env.SENDGRID_INBOUND_TOKEN;
		else process.env.SENDGRID_INBOUND_TOKEN = previous;
	}
});

test("Mailgun validates signature, timestamp and signature shape", () => {
	const auth = load("apps/worker/lib/inbound-auth.ts", { h3: h3 });
	const previous = process.env.MAILGUN_WEBHOOK_SIGNING_KEY;
	try {
		process.env.MAILGUN_WEBHOOK_SIGNING_KEY = "test-only-mailgun-key";
		const timestamp = "1800000000";
		const token = "test-token";
		const signature = createHmac(
			"sha256",
			process.env.MAILGUN_WEBHOOK_SIGNING_KEY,
		)
			.update(timestamp + token)
			.digest("hex");
		auth.requireMailgunSignature(
			{ timestamp, token, signature },
			Number(timestamp) * 1000,
		);
		assert.throws(
			() =>
				auth.requireMailgunSignature(
					{ timestamp, token, signature: "bad" },
					Number(timestamp) * 1000,
				),
			{ statusCode: 401 },
		);
		assert.throws(
			() =>
				auth.requireMailgunSignature(
					{ timestamp, token: "changed", signature },
					Number(timestamp) * 1000,
				),
			{ statusCode: 401 },
		);
		assert.throws(
			() =>
				auth.requireMailgunSignature(
					{ timestamp, token, signature },
					(Number(timestamp) + 301) * 1000,
				),
			{ statusCode: 401 },
		);
	} finally {
		if (previous === undefined) delete process.env.MAILGUN_WEBHOOK_SIGNING_KEY;
		else process.env.MAILGUN_WEBHOOK_SIGNING_KEY = previous;
	}
});

function uploads(user) {
	let writes = 0;
	const module = load("apps/web/lib/actions/uploads-actions.ts", {
		"@/lib/actions/auth": { isSignedIn: async () => user },
		"@/lib/authz": {
			assertStorageKeyAccess: async () => {
				throw new Error("Access denied");
			},
		},
		"@schema": {
			getServerEnv: () => ({ S3_BUCKET: "test" }),
			getPublicEnv: () => ({}),
		},
		"@aws-sdk/client-s3": {
			PutObjectCommand: class {
				constructor(input) {
					this.input = input;
				}
			},
		},
		"@aws-sdk/s3-request-presigner": {},
		"@/lib/create-s3-client": {
			s3: {
				send: async () => {
					writes++;
				},
			},
		},
		"@db": {},
		"drizzle-orm": {},
		"@/lib/actions/clients": {
			rlsClient: async () => ({}),
			getWorkspaceId: async () => "workspace",
		},
	});
	return { module, writes: () => writes };
}

test("contact image uploads require signin before storage access", async () => {
	const m = uploads(null);
	await assert.rejects(m.module.uploadContactProfileAction({}), /Unauthorized/);
	assert.equal(m.writes(), 0);
});

test("contact images cannot overwrite another user or an arbitrary object key", async () => {
	const m = uploads({ id: "test-user" });
	for (const key of [
		"eml/foreign/message",
		"private/foreign/contacts/photo",
		"private/test-user/contacts/../mail",
	]) {
		await assert.rejects(
			m.module.uploadContactProfileAction({ mainPath: key, thumbPath: key }),
			/Invalid contact image key/,
		);
	}
	assert.equal(m.writes(), 0);
});

test("valid contact image keys and image files remain supported", async () => {
	const m = uploads({ id: "test-user" });
	const image = new File(["test-image"], "photo.jpg", { type: "image/jpeg" });
	await m.module.uploadContactProfileAction({
		mainPath: "private/test-user/contacts/contact/photo.jpg",
		thumbPath: "private/test-user/contacts/contact/photo_xs.jpg",
		mainFile: image,
		thumbFile: image,
	});
	assert.equal(m.writes(), 2);
});

test("attachment signing refuses an unauthorized key before creating a URL", async () => {
	const m = uploads({ id: "test-user" });
	await assert.rejects(
		m.module.createAttachmentDownloadUrl("foreign/key"),
		/Access denied/,
	);
	assert.equal(m.writes(), 0);
});

test("decryption query retains both owner and parent predicates", async () => {
	let predicate;
	let whereCalls = 0;
	const q = chain();
	q.where = (value) => {
		whereCalls++;
		predicate = value;
		return q;
	};
	const helpers = load("packages/db/src/drizzle/helpers.ts", {
		"drizzle-orm": {
			eq: (column, value) => ({ column, value }),
			and: (...items) => items,
		},
		"drizzle-orm/pg-core": {},
		"./init-db": { db: { select: () => q } },
		"./schema": {
			secretsMeta: { id: "secret-id", ownerId: "owner-id" },
			providers: {},
			smtpAccounts: {},
		},
		"./vault": {},
	});
	await helpers.decryptAdminSecrets({
		linkTable: {},
		foreignCol: "parent-id",
		secretIdCol: "secret-id",
		ownerId: "owner",
		parentId: "parent",
	});
	assert.equal(whereCalls, 1);
	assert.deepEqual(JSON.parse(JSON.stringify(predicate)), [
		{ column: "owner-id", value: "owner" },
		{ column: "parent-id", value: "parent" },
	]);
});

test("unverified or expired sessions cannot create an RLS context", async () => {
	const jose = require(root + "/packages/db/node_modules/jose");
	let queries = 0;
	const module = load("packages/db/src/drizzle/drizzle-client.ts", {
		"drizzle-orm": { eq: () => ({}), and: () => ({}), or: () => ({}) },
		"jwt-decode": {},
		jose: jose,
		"./init-db": {
			db: {
				select: () => {
					queries++;
					return chain();
				},
			},
			db_rls: {},
		},
		"./schema": { workspaceMembers: {}, workspaces: {} },
	});
	const old = process.env.JWT_SECRET;
	try {
		process.env.JWT_SECRET = "unit-test-signing-key-only";
		const key = new TextEncoder().encode(process.env.JWT_SECRET);
		const valid = await new jose.SignJWT({})
			.setProtectedHeader({ alg: "HS256" })
			.setSubject("test-user")
			.setExpirationTime("1h")
			.sign(key);
		const expired = await new jose.SignJWT({})
			.setProtectedHeader({ alg: "HS256" })
			.setSubject("test-user")
			.setExpirationTime(1)
			.sign(key);
		await assert.rejects(module.createDrizzleClientInstance("not-a-token", {}));
		await assert.rejects(module.createDrizzleClientInstance(expired, {}));
		assert.equal(queries, 0);
		await assert.rejects(
			module.createDrizzleClientInstance(valid, {
				workspaceId: "foreign-workspace",
			}),
			/access denied/,
		);
		assert.equal(queries, 1);
	} finally {
		if (old === undefined) delete process.env.JWT_SECRET;
		else process.env.JWT_SECRET = old;
	}
});
