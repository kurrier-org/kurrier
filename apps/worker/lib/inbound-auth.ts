import { createHmac, timingSafeEqual } from "node:crypto";
import {
	createError,
	getHeader,
	type H3Event,
	readBody,
	readMultipartFormData,
} from "h3";

function equal(a: string, b: string) {
	const left = Buffer.from(a);
	const right = Buffer.from(b);
	return left.length === right.length && timingSafeEqual(left, right);
}

/** Inbound Parse/Postmark support HTTP Basic credentials in their webhook URL. */
export function requireInboundBasicAuth(
	event: H3Event,
	provider: "SENDGRID" | "POSTMARK",
) {
	const token = process.env[`${provider}_INBOUND_TOKEN`];
	if (!token || token.length < 32) {
		throw createError({
			statusCode: 503,
			statusMessage: "Inbound authentication is not configured",
		});
	}
	const expected = `Basic ${Buffer.from(`kurrier:${token}`).toString("base64")}`;
	if (!equal(getHeader(event, "authorization") ?? "", expected)) {
		throw createError({
			statusCode: 401,
			statusMessage: "Invalid inbound authentication",
		});
	}
}

export async function readMailgunPayload(
	event: H3Event,
): Promise<Record<string, string>> {
	if (getHeader(event, "content-type")?.includes("multipart/form-data")) {
		const parts = await readMultipartFormData(event);
		return Object.fromEntries(
			(parts ?? [])
				.filter((part) => part.name)
				.map((part) => [part.name!, part.data.toString("utf8")]),
		);
	}
	return await readBody(event);
}

export function requireMailgunSignature(
	body: Record<string, unknown>,
	now = Date.now(),
) {
	const key = process.env.MAILGUN_WEBHOOK_SIGNING_KEY;
	if (!key)
		throw createError({
			statusCode: 503,
			statusMessage: "Inbound authentication is not configured",
		});
	const { timestamp, token, signature } = body;
	if (
		typeof timestamp !== "string" ||
		!/^\d+$/.test(timestamp) ||
		typeof token !== "string" ||
		token.length > 256 ||
		!token ||
		typeof signature !== "string" ||
		!/^[a-f0-9]{64}$/i.test(signature) ||
		Math.abs(now / 1000 - Number(timestamp)) > 300
	) {
		throw createError({
			statusCode: 401,
			statusMessage: "Invalid inbound signature",
		});
	}
	const expected = createHmac("sha256", key)
		.update(timestamp + token)
		.digest("hex");
	if (!equal(signature.toLowerCase(), expected)) {
		throw createError({
			statusCode: 401,
			statusMessage: "Invalid inbound signature",
		});
	}
}
