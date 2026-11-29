import { singleMailboxAddress } from "./address";

// The recipient field belongs to Mailgun's SMTP envelope. MIME To/Cc may
// contain a different identity, or omit this recipient entirely for BCC.
export async function resolveMailgunRecipient<T extends { value: string }>(
	recipient: unknown,
	lookup: (address: string) => Promise<T[]>,
): Promise<T | null> {
	if (typeof recipient !== "string") return null;
	const address = singleMailboxAddress(recipient);
	if (!address) return null;
	const matches = await lookup(address);
	if (
		matches.length !== 1 ||
		singleMailboxAddress(matches[0].value) !== address
	)
		return null;
	return matches[0];
}
