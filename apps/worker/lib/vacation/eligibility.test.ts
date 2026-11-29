import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { replyRecipient } from "./eligibility";
import { validMailgunSignature } from "./mailgun-signature";

test("personal mail uses the return path, preserving plus tags", () => {
	assert.equal(
		replyRecipient(
			{ "Return-Path": "<Person+tag@example.com>" },
			"support@example.com",
		),
		"person+tag@example.com",
	);
	assert.equal(
		replyRecipient(
			{ "Auto-Submitted": "no", "return-path": "<person@example.com>" },
			"support@example.com",
		),
		"person@example.com",
	);
});
for (const headers of [
	{ "List-Id": "news" },
	{ list: { unsubscribe: "https://example.com" } },
	{ "List-Unsubscribe": ["mailto:list@example.com"] },
	{ "Auto-Submitted": "auto-generated" },
	{ "Auto-Submitted": "auto-replied; owner-email=x@example.com" },
	{ Precedence: "bulk" },
	{
		"Content-Type": {
			value: "multipart/report",
			params: { "report-type": "delivery-status" },
		},
	},
	{ "Return-Path": "<>" },
	{ "X-Auto-Response-Suppress": "DR, OOF" },
	{ "X-Autoreply": "yes" },
])
	test(`excluded header ${JSON.stringify(headers)}`, () => {
		assert.equal(
			replyRecipient(
				{ "return-path": "<sender@example.com>", ...headers },
				"support@example.com",
			),
			null,
		);
	});
test("empty envelope, self mail and missing return path are excluded", () => {
	assert.equal(replyRecipient({}, "support@example.com"), null);
	assert.equal(
		replyRecipient(
			{ "return-path": "<sender@example.com>" },
			"support@example.com",
			"",
		),
		null,
	);
	assert.equal(
		replyRecipient({}, "support@example.com", "support@example.com"),
		null,
	);
});
test("Mailgun authentication rejects altered and stale signatures", () => {
	const timestamp = "1700000000",
		token = "random";
	const signature = createHmac("sha256", "key")
		.update(timestamp + token)
		.digest("hex");
	assert.ok(
		validMailgunSignature(
			{ timestamp, token, signature },
			"key",
			1700000000000,
		),
	);
	assert.equal(
		validMailgunSignature(
			{ timestamp, token: "changed", signature },
			"key",
			1700000000000,
		),
		false,
	);
	assert.equal(
		validMailgunSignature(
			{ timestamp, token, signature },
			"key",
			1700000500000,
		),
		false,
	);
});

test("IMAP uses mailparser's structured Return-Path address", async () => {
	const { simpleParser } = await import("mailparser");
	const parsed = await simpleParser(
		[
			"Return-Path: <Person+tag@example.com>",
			"From: Person <person@example.com>",
			"To: support@example.com",
			"Subject: Hello",
			"",
			"Personal message",
		].join("\r\n"),
	);
	const headers = Object.fromEntries(parsed.headers);
	assert.equal(typeof headers["return-path"], "object");
	assert.equal(
		replyRecipient(headers, "support@example.com"),
		"person+tag@example.com",
	);
});

test("empty, ambiguous, and malformed structured Return-Path values are rejected", () => {
	for (const value of [
		{
			value: [],
			html: "<a>sender@example.com</a>",
			text: "sender@example.com",
		},
		{ value: [{ address: "" }] },
		{ value: [{ address: "one@example.com" }, { address: "two@example.com" }] },
		{ value: [{ name: "sender@example.com" }] },
		{ value: [{ address: "invalid" }] },
		[{ value: [{ address: "sender@example.com" }] }],
		{ value: [{ group: [{ address: "sender@example.com" }] }] },
	]) {
		assert.equal(
			replyRecipient({ "return-path": value }, "support@example.com"),
			null,
		);
	}
});

test("an explicit empty envelope sender overrides a valid structured Return-Path", () => {
	assert.equal(
		replyRecipient(
			{ "return-path": { value: [{ address: "sender@example.com" }] } },
			"support@example.com",
			"",
		),
		null,
	);
});
