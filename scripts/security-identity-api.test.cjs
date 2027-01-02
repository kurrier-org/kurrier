const assert = require("node:assert/strict");
const { test } = require("node:test");
const { load, chain, root } = require("./security-test-helpers.cjs");
const { z } = require(root + "/node_modules/zod");
function fixture(body, accountRows = [{ id: "account" }]) {
	let written;
	let selected = 0;
	const table = { id: "id", ownerId: "ownerId", workspaceId: "workspaceId" };
	const schema = z.object({
		displayName: z.string().nullable().optional(),
		smtpAccountId: z.string().nullable().optional(),
		providerId: z.string().nullable().optional(),
		ownerId: z.string().optional(),
		workspaceId: z.string().optional(),
		status: z.string().optional(),
		metaData: z.any().optional(),
		value: z.string().optional(),
		domainIdentityId: z.string().optional(),
	});
	const handler = load(
		"apps/worker/server/routes/api/kurrier/identities/[id].patch.ts",
		{
			h3: {
				defineEventHandler: (fn) => fn,
				getRouterParam: () => "identity",
				readBody: async () => body,
			},
			"@db": {
				identities: table,
				smtpAccounts: table,
				providers: table,
				IdentityUpdateSchema: schema,
				db: {
					select: () => {
						selected++;
						return chain(accountRows);
					},
					update: () => ({
						set(data) {
							written = data;
							return { where: () => ({ returning: async () => [data] }) };
						},
					}),
				},
			},
			"drizzle-orm": { eq: (...v) => v, and: (...v) => v },
			"../../../../../lib/api-helpers": {
				validateApiKey: async () => ({ ownerId: "owner" }),
				validateIdentityOwnership: async () => ({ workspaceId: "workspace" }),
				apiSuccess: (v) => v,
				apiError: (status, code, message) => {
					throw Object.assign(new Error(message), { status });
				},
			},
		},
	).default;
	return { handler, write: () => written, selected: () => selected };
}
test("identity PATCH rejects all server-managed fields before writes", async () => {
	for (const key of [
		"ownerId",
		"workspaceId",
		"status",
		"metaData",
		"value",
		"domainIdentityId",
	]) {
		const f = fixture({
			[key]: key === "metaData" ? { dailyQuota: 999999 } : "untrusted",
		});
		await assert.rejects(f.handler({}), { status: 400 });
		assert.equal(f.write(), undefined);
		assert.equal(f.selected(), 0);
	}
});
test("identity PATCH rejects foreign credential links before writes", async () => {
	for (const key of ["smtpAccountId", "providerId"]) {
		const f = fixture({ [key]: "foreign" }, []);
		await assert.rejects(f.handler({}), { status: 403 });
		assert.equal(f.write(), undefined);
	}
});
test("identity PATCH allows display updates and resets verification on credential changes", async () => {
	const display = fixture({ displayName: "Fixture" });
	await display.handler({});
	assert.equal(display.write().displayName, "Fixture");
	assert.equal(display.write().status, undefined);
	const credential = fixture({ smtpAccountId: "owned" });
	await credential.handler({});
	assert.equal(credential.write().status, "unverified");
	assert.equal(credential.write().smtpAccountId, "owned");
});
