const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const { load, root } = require("./security-test-helpers.cjs");
const ts = require(path.join(root, "apps/web/node_modules/typescript"));

function imports(relative) {
	const source = fs.readFileSync(path.join(root, relative), "utf8");
	const ast = ts.createSourceFile(
		relative,
		source,
		ts.ScriptTarget.Latest,
		true,
	);
	return Object.fromEntries(
		ast.statements
			.filter(ts.isImportDeclaration)
			.filter((s) => !s.moduleSpecifier.text.startsWith("node:"))
			.map((s) => [s.moduleSpecifier.text, {}]),
	);
}

function callback(
	provider,
	{ signedIn = false, linked = false, verified = true, disabled = false } = {},
) {
	const file = `apps/web/app/api/auth/oidc/${provider}/callback/route.ts`;
	const mocks = imports(file);
	const trace = { writes: 0, sessions: [], provisions: 0 };
	const tables = Object.fromEntries(
		["authAccounts", "authProviders", "users", "workspaces"].map((name) => [
			name,
			{ name },
		]),
	);
	const user = { id: "existing-user", email: "existing@example.test" };
	function query() {
		let table;
		const q = {
			from(t) {
				table = t;
				return q;
			},
			then(resolve, reject) {
				const rows =
					table === tables.authAccounts
						? linked
							? [{ account: { userId: user.id } }]
							: []
						: table === tables.users
							? [user]
							: table === tables.workspaces
								? [{ id: "workspace" }]
								: [{ id: "provider" }];
				return Promise.resolve(rows).then(resolve, reject);
			},
		};
		for (const name of ["where", "innerJoin", "limit"]) q[name] = () => q;
		return q;
	}
	mocks["@db"] = {
		...tables,
		db: {
			select: query,
			insert() {
				trace.writes++;
				return {
					values() {
						return { onConflictDoNothing: async () => {} };
					},
				};
			},
		},
	};
	mocks["drizzle-orm"] = { eq: () => ({}), and: () => ({}) };
	mocks["openid-client"] = {
		discovery: async () => ({}),
		authorizationCodeGrant: async () => ({
			claims: () => ({
				sub: "external-subject",
				email: user.email,
				email_verified: verified,
			}),
		}),
	};
	mocks.argon2 = { hash: async () => "fixture-hash" };
	mocks["next/headers"] = {
		cookies: async () => ({
			get: () => ({ value: "fixture-state" }),
			delete() {},
		}),
	};
	mocks["next/server"] = {
		connection: async () => {},
		NextResponse: { redirect: (url) => ({ url: String(url) }) },
	};
	mocks["@/lib/auth-internal"] = {
		isSignedIn: async () => (signedIn ? user : null),
		createSessionForUser: async (id) => trace.sessions.push(id),
		createUserWithWorkspace: async () => {
			trace.provisions++;
			return disabled ? { error: "auth.signupDisabled" } : user;
		},
		getWorkspaceRedirectUrl: async () => "/w/fixture/dashboard",
	};
	if (provider === "generic")
		mocks["@/lib/generic-oidc"] = {
			getGenericOidcSettings: () => ({
				requireVerifiedEmail: true,
				issuer: "https://idp.example.test",
			}),
			discoverGenericOidc: async () => ({}),
		};
	return { route: load(file, mocks), trace };
}

for (const provider of ["google", "generic"]) {
	test(`${provider}: matching email cannot link an anonymous caller to an existing account`, async () => {
		const m = callback(provider);
		const r = await m.route.GET({
			url: "https://app.example.test/callback?code=fixture&state=fixture",
		});
		assert.match(r.url, /\/auth\/login$/);
		assert.equal(m.trace.writes, 0);
		assert.equal(m.trace.sessions.length, 0);
	});

	test(`${provider}: authenticated account holder can link a verified identity`, async () => {
		const m = callback(provider, { signedIn: true });
		const r = await m.route.GET({
			url: "https://app.example.test/callback?code=fixture&state=fixture",
		});
		assert.match(r.url, /\/w\/fixture\/dashboard$/);
		assert.equal(m.trace.writes, 1);
		assert.deepEqual(m.trace.sessions, ["existing-user"]);
	});

	test(`${provider}: a previously linked identity can sign in without matching by email`, async () => {
		const m = callback(provider, { linked: true });
		const r = await m.route.GET({
			url: "https://app.example.test/callback?code=fixture&state=fixture",
		});
		assert.match(r.url, /\/w\/fixture\/dashboard$/);
		assert.equal(m.trace.writes, 0);
		assert.deepEqual(m.trace.sessions, ["existing-user"]);
	});

	test(`${provider}: unverified email cannot create a new account mapping`, async () => {
		const m = callback(provider, { verified: false, signedIn: true });
		const r = await m.route.GET({
			url: "https://app.example.test/callback?code=fixture&state=fixture",
		});
		assert.match(r.url, /\/auth\/login$/);
		assert.equal(m.trace.writes, 0);
		assert.equal(m.trace.sessions.length, 0);
	});
}

test("disabled signup is enforced inside the server-only provisioning helper", async () => {
	const file = "apps/web/lib/auth-internal.ts";
	const mocks = imports(file);
	let writes = 0;
	mocks["@schema"] = { getPublicEnv: () => ({ DISABLE_SIGNUP: true }) };
	mocks["@db"] = {
		db: {
			select() {
				writes++;
				throw new Error("Database must not be reached");
			},
		},
	};
	const auth = load(file, mocks);
	const result = await auth.createUserWithWorkspace({
		email: "new@example.test",
		passwordHash: "fixture",
	});
	assert.equal(result.error, "auth.signupDisabled");
	assert.equal(writes, 0);
});
