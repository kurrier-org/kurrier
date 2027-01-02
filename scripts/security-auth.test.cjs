const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const root = process.env.KURRIER_TEST_ROOT || path.resolve(__dirname, "..");
const ts = require(path.join(root, "apps/web/node_modules/typescript"));

function load(relative, mocks) {
	const filename = path.join(root, relative);
	const source = fs.readFileSync(filename, "utf8");
	const result = ts.transpileModule(source, {
		compilerOptions: {
			module: ts.ModuleKind.CommonJS,
			target: ts.ScriptTarget.ES2022,
		},
	});
	const module = { exports: {} };
	const requireMock = (name) => {
		if (!(name in mocks)) throw new Error(`Unexpected dependency: ${name}`);
		return mocks[name];
	};
	vm.runInNewContext(
		result.outputText,
		{ module, exports: module.exports, require: requireMock },
		{ filename },
	);
	return module.exports;
}

test("public auth actions expose only the explicit safe interface", () => {
	const source = fs.readFileSync(
		path.join(root, "apps/web/lib/actions/auth.ts"),
		"utf8",
	);
	const ast = ts.createSourceFile(
		"auth.ts",
		source,
		ts.ScriptTarget.Latest,
		true,
	);
	const names = ast.statements
		.filter(
			(s) =>
				ts.isFunctionDeclaration(s) &&
				s.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword),
		)
		.map((s) => s.name.text)
		.sort();
	assert.deepEqual(names, [
		"getGravatarUrl",
		"isSignedIn",
		"login",
		"signOut",
		"signup",
	]);
	assert.equal(
		ast.statements.filter(ts.isExportDeclaration).length,
		0,
		"no wildcard or value re-exports",
	);
	assert.equal(ast.statements[0].expression.text, "use server");
});

test("internal session issuance is server-only and not an action module", () => {
	const source = fs.readFileSync(
		path.join(root, "apps/web/lib/auth-internal.ts"),
		"utf8",
	);
	const ast = ts.createSourceFile(
		"auth-internal.ts",
		source,
		ts.ScriptTarget.Latest,
		true,
	);
	assert.equal(ast.statements[0].moduleSpecifier.text, "server-only");
	assert.equal(
		ast.statements.some(
			(s) => ts.isExpressionStatement(s) && s.expression.text === "use server",
		),
		false,
	);
	assert.match(source, /export async function createSessionForUser/);
});

test(
	"production action manifest excludes session and provisioning helpers",
	{
		skip: !fs.existsSync(
			path.join(root, "apps/web/.next/server/server-reference-manifest.json"),
		),
	},
	() => {
		const manifest = JSON.parse(
			fs.readFileSync(
				path.join(root, "apps/web/.next/server/server-reference-manifest.json"),
				"utf8",
			),
		);
		const entries = ["node", "edge"].flatMap((part) =>
			Object.values(manifest[part] || {}),
		);
		const names = entries.map((entry) => entry.exportedName);
		for (const name of [
			"createSessionForUser",
			"createUserWithWorkspace",
			"signInUserAndRedirect",
			"currentSession",
			"verifyAndDecode",
			"getWorkspaceRedirectUrl",
			"getDefaultWorkspacePath",
		]) {
			assert.equal(
				names.includes(name),
				false,
				`${name} must not be remotely callable`,
			);
		}
		assert.equal(names.includes("login"), true);
		assert.equal(names.includes("signup"), true);
	},
);

test("public login and signup delegate arguments to the internal implementation", async () => {
	const calls = [];
	const internal = Object.fromEntries(
		["login", "signup", "isSignedIn", "signOut", "getGravatarUrl"].map(
			(name) => [
				name,
				async (...args) => {
					calls.push([name, ...args]);
					return name;
				},
			],
		),
	);
	const actions = load("apps/web/lib/actions/auth.ts", {
		"@/lib/auth-internal": internal,
	});
	const previous = { error: "old" };
	const form = { test: true };
	assert.equal(await actions.login(previous, form), "login");
	assert.equal(await actions.signup(previous, form), "signup");
	assert.equal(calls[0][1], previous);
	assert.equal(calls[0][2], form);
	assert.equal(calls[1][2], form);
	assert.equal(actions.createSessionForUser, undefined);
	assert.equal(actions.createUserWithWorkspace, undefined);
	assert.equal(actions.currentSession, undefined);
});

function membersModule(guard) {
	let queries = 0;
	const rows = [{ users: { id: "test-user" } }];
	const chain = {
		from() {
			return this;
		},
		leftJoin() {
			return this;
		},
		where() {
			return rows;
		},
	};
	const exports = load("apps/web/lib/actions/shared.ts", {
		"@/lib/actions/clients": {
			requireWorkspaceAccess: guard,
			rlsClient() {
				throw new Error("Unexpected call");
			},
		},
		"@db": {
			db: {
				select() {
					queries++;
					return chain;
				},
			},
			users: {},
			workspaceMembers: {},
			workspaceIdentityMembers: {},
			workspaces: {},
		},
		"drizzle-orm": {
			eq() {
				return true;
			},
		},
		"next/cache": { revalidatePath() {} },
		"@distribution": {},
	});
	return { exports, getQueries: () => queries, rows };
}

test("unauthenticated member lookup rejects before privileged database access", async () => {
	const m = membersModule(async () => {
		throw new Error("Not authenticated");
	});
	await assert.rejects(
		m.exports.fetchWorkspaceMembers("workspace"),
		/Not authenticated/,
	);
	assert.equal(m.getQueries(), 0);
});

test("cross-workspace member lookup rejects before privileged database access", async () => {
	const m = membersModule(async () => {
		throw new Error("Workspace not found or no access");
	});
	await assert.rejects(
		m.exports.fetchWorkspaceMembers("other-workspace"),
		/no access/,
	);
	assert.equal(m.getQueries(), 0);
});

test("authorized member lookup checks the requested workspace and returns rows", async () => {
	let checked;
	const m = membersModule(async (id) => {
		checked = id;
	});
	assert.equal(
		await m.exports.fetchWorkspaceMembers("allowed-workspace"),
		m.rows,
	);
	assert.equal(checked, "allowed-workspace");
	assert.equal(m.getQueries(), 1);
});
