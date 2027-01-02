const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const { load, root } = require("./security-test-helpers.cjs");
const ts = require(path.join(root, "apps/web/node_modules/typescript"));

function mailbox(allow = false) {
	const source = fs.readFileSync(
		path.join(root, "apps/web/lib/actions/mailbox.ts"),
		"utf8",
	);
	const ast = ts.createSourceFile(
		"mailbox.ts",
		source,
		ts.ScriptTarget.Latest,
		true,
	);
	const mocks = Object.fromEntries(
		ast.statements
			.filter(ts.isImportDeclaration)
			.map((s) => [s.moduleSpecifier.text, {}]),
	);
	let enqueued = 0;
	const deny = async () => {
		if (!allow) throw new Error("Access denied");
	};
	mocks.react = { cache: (fn) => fn };
	mocks["@schema"] = { handleAction: (fn) => fn() };
	mocks["@/lib/actions/auth"] = { isSignedIn: async () => ({ id: "user" }) };
	mocks["decode-formdata"] = {
		decode: (form) => Object.fromEntries(form.entries()),
	};
	mocks["@/lib/actions/clients"] = { rlsClient: deny };
	mocks["@/lib/authz"] = {
		assertThreadsInMailbox: deny,
		assertIdentityAccess: deny,
		assertMailboxAccess: async () => {
			await deny();
			return { identityId: "identity" };
		},
	};
	mocks["@/lib/actions/get-redis"] = {
		getRedis: async () => {
			enqueued++;
			return {
				mailInteractiveQueue: {
					add: async () => ({ waitUntilFinished: async () => {} }),
				},
				mailInteractiveEvents: {},
			};
		},
	};
	mocks["next/cache"] = { revalidatePath: () => {} };
	return {
		actions: load("apps/web/lib/actions/mailbox.ts", mocks),
		calls: () => enqueued,
	};
}

function form(values) {
	const f = new FormData();
	for (const [key, value] of Object.entries(values)) f.append(key, value);
	return f;
}

test("mail mutation actions deny inaccessible objects before enqueuing jobs", async () => {
	const m = mailbox();
	const cases = [
		() =>
			m.actions.setReadStatus(
				{},
				form({ threadId: "thread", mailboxId: "mailbox", op: "read" }),
			),
		() =>
			m.actions.toggleStar(
				{},
				form({ threadId: "thread", mailboxId: "mailbox", starred: "true" }),
			),
		() => m.actions.moveToTrash(["thread"], "mailbox"),
		() =>
			m.actions.moveToFolder(
				{},
				form({
					threadId: "thread",
					fromMailboxId: "source",
					toMailboxId: "target",
				}),
			),
		() => m.actions.backfillAccount("identity", "workspace"),
		() => m.actions.clearImapClients("identity"),
		() =>
			m.actions.deleteMailboxFolder({
				identityId: "identity",
				mailboxId: "mailbox",
			}),
		() =>
			m.actions.oneClickUnsubscribe(
				{},
				form({ mailSubscriptionId: "subscription" }),
			),
	];
	for (const invoke of cases) await assert.rejects(invoke(), /Access denied/);
	assert.equal(m.calls(), 0);
});

test("authorized read-status and trash actions still enqueue work", async () => {
	const m = mailbox(true);
	await m.actions.setReadStatus(
		{},
		form({ threadId: "thread", mailboxId: "mailbox", op: "read" }),
	);
	await m.actions.moveToTrash(["thread"], "mailbox", false);
	assert.equal(m.calls(), 2);
});
