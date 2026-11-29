type VacationDates = {
	enabled: boolean;
	starts_at: string | null;
	ends_at: string | null;
};

export function getVacationDateError(
	input: VacationDates,
	previous: VacationDates | null,
	now = Date.now(),
): { field: "starts_at" | "ends_at"; reason: "past" | "order" } | null {
	for (const field of ["starts_at", "ends_at"] as const) {
		const value = input[field];
		if (!value || Date.parse(value) >= now) continue;
		const unchanged =
			previous?.[field] != null &&
			Date.parse(value) === Date.parse(previous[field]);
		// Keep an active vacation's original start when editing its settings.
		// Disabling must also work after the saved dates have passed.
		const ongoing =
			previous?.enabled &&
			(!previous.ends_at || Date.parse(previous.ends_at) > now);
		if (unchanged && (!input.enabled || (field === "starts_at" && ongoing)))
			continue;
		return { field, reason: "past" };
	}
	if (
		input.starts_at &&
		input.ends_at &&
		Date.parse(input.ends_at) <= Date.parse(input.starts_at)
	)
		return { field: "ends_at", reason: "order" };
	return null;
}
