// mailparser represents address headers as AddressObjects. Never derive an
// address from their rendered HTML or text, which may contain display names.
export function singleMailboxAddress(value: unknown): string | null {
	if (typeof value === "object" && value !== null && "value" in value) {
		const addresses = value.value;
		if (!Array.isArray(addresses) || addresses.length !== 1) return null;
		const entry: unknown = addresses[0];
		if (typeof entry !== "object" || entry === null || !("address" in entry))
			return null;
		value = entry.address;
	}
	if (typeof value !== "string") return null;
	const address = value
		.trim()
		.replace(/^<([^<>]*)>$/, "$1")
		.toLowerCase();
	return /^[^\s<>@,;"]+@[^\s<>@,;"]+\.[^\s<>@,;"]+$/.test(address)
		? address
		: null;
}
