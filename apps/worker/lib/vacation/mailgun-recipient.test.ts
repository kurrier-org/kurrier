import assert from "node:assert/strict";
import { test } from "node:test";
import { simpleParser } from "mailparser";
import { resolveMailgunRecipient } from "./mailgun-recipient";

for (const header of [
	"To: another@example.com",
	"To: undisclosed-recipients:;",
	"To: alias@example.com\r\nCc: another@example.com",
]) {
	test(`Mailgun routes by envelope recipient with ${header}`, async () => {
		const parsed = await simpleParser(
			`${header}\r\nSubject: test\r\n\r\nMessage`,
		);
		assert.notEqual(
			parsed.to && "value" in parsed.to ? parsed.to.value[0]?.address : null,
			"support@example.com",
		);
		const identity = { id: "actual-inbox", value: "support@example.com" };
		const selected = await resolveMailgunRecipient(
			"Support@Example.com",
			async (address) => {
				assert.equal(address, "support@example.com");
				return [identity];
			},
		);
		assert.equal(selected, identity);
	});
}
test("missing and ambiguous envelope recipients never fall back to MIME headers", async () => {
	for (const recipient of [
		undefined,
		null,
		"",
		"one@example.com,two@example.com",
		["support@example.com"],
		"invalid",
	]) {
		const result = await resolveMailgunRecipient(recipient, async () => {
			assert.fail("Invalid envelope recipient must not query identities");
		});
		assert.equal(result, null);
	}
});
test("unknown, mismatched, and non-unique identities cannot trigger replies", async () => {
	const recipient = "support@example.com";
	assert.equal(await resolveMailgunRecipient(recipient, async () => []), null);
	assert.equal(
		await resolveMailgunRecipient(recipient, async () => [
			{ value: "another@example.com" },
		]),
		null,
	);
	assert.equal(
		await resolveMailgunRecipient(recipient, async () => [
			{ value: recipient },
			{ value: recipient },
		]),
		null,
	);
});
