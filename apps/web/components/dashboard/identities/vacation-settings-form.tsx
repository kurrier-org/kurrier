"use client";

import { Group, Switch, Text } from "@mantine/core";
import { DateTimePicker } from "@mantine/dates";
import type { FieldConfig, FormState } from "@schema";
import { useState } from "react";
import { ReusableForm } from "@/components/common/reusable-form";
import { useOptionalDictionary } from "@/components/providers/dictionary-provider";
import { Badge } from "@/components/ui/badge";
import {
	saveVacationSettings,
	type VacationSettings,
} from "@/lib/actions/vacation";
import { getVacationDateError } from "@/lib/vacation-dates";

function localDate(value: string | null) {
	if (!value) return null;
	const date = new Date(value);
	return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
		.toISOString()
		.slice(0, 16);
}

export default function VacationSettingsForm({
	identityId,
	settings,
	onCompleted,
}: {
	identityId: string;
	settings: VacationSettings;
	onCompleted: () => void;
}) {
	const dict = useOptionalDictionary();
	const [enabled, setEnabled] = useState(settings.enabled);
	const [minimumDate, setMinimumDate] = useState(() => new Date());
	const now = Date.now();
	const status = !settings.enabled
		? "disabled"
		: settings.ends_at && Date.parse(settings.ends_at) <= now
			? "ended"
			: settings.starts_at && Date.parse(settings.starts_at) > now
				? "scheduled"
				: "active";
	const statusLabel =
		{
			disabled: dict?.platform?.vacationDisabled,
			ended: dict?.platform?.vacationEnded,
			scheduled: dict?.platform?.vacationScheduled,
			active: dict?.platform?.vacationActive,
		}[status] ?? status;
	const statusClasses = {
		disabled:
			"border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
		ended:
			"border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-800 dark:bg-orange-950 dark:text-orange-300",
		scheduled:
			"border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-300",
		active:
			"border-green-200 bg-green-50 text-green-700 dark:border-green-800 dark:bg-green-950 dark:text-green-300",
	}[status];
	const fields: FieldConfig[] = [
		{
			el: (
				<Group justify="space-between" gap="sm">
					<Text size="sm" c="dimmed">
						{dict?.platform?.vacationStatus ?? "Current status"}
					</Text>
					<Badge variant="outline" className={statusClasses}>
						{statusLabel}
					</Badge>
				</Group>
			),
		},
		{
			kind: "custom",
			name: "enabled",
			component: Switch,
			props: {
				id: "vacation-enabled",
				label: dict?.platform?.vacationEnabled ?? "Enable vacation replies",
				checked: enabled,
				onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
					setEnabled(event.currentTarget.checked),
				description:
					dict?.platform?.vacationHelp ??
					"Each sender receives one reply during this vacation period.",
			},
		},
		{
			name: "subject",
			label: dict?.platform?.vacationSubject ?? "Subject",
			props: {
				id: "subject",
				defaultValue: settings.subject,
				maxLength: 200,
				required: enabled,
				autoComplete: "off",
			},
		},
		{
			name: "message",
			label: dict?.platform?.vacationMessage ?? "Message",
			kind: "textarea",
			props: {
				id: "message",
				defaultValue: settings.message,
				maxLength: 10000,
				required: enabled,
				autosize: true,
				minRows: 5,
				maxRows: 12,
			},
		},
		...(["starts_at", "ends_at"] as const).map((name) => ({
			name,
			kind: "custom" as const,
			component: DateTimePicker,
			label:
				name === "starts_at"
					? (dict?.platform?.vacationStart ?? "Start (optional)")
					: (dict?.platform?.vacationEnd ?? "End (optional)"),
			wrapperClasses: "col-span-12 sm:col-span-6",
			props: {
				id: name,
				defaultValue: localDate(settings[name]),
				minDate: localDate(minimumDate.toISOString()),
				onDropdownOpen: () => setMinimumDate(new Date()),
				clearable: true,
				valueFormat: "DD MMM YYYY hh:mm A",
				placeholder: dict?.mailbox?.pickDateAndTime ?? "Pick date and time",
				timePickerProps: {
					format: "12h",
					withDropdown: true,
				},
			},
		})),
		{
			el: (
				<Text size="xs" c="dimmed">
					{(
						dict?.platform?.vacationTimezone ??
						"Dates use {timezone}. Leave dates empty to start now and continue until disabled."
					).replace(
						"{timezone}",
						Intl.DateTimeFormat().resolvedOptions().timeZone,
					)}
				</Text>
			),
		},
	];
	async function save(
		_previous: FormState,
		formData: FormData,
	): Promise<FormState> {
		try {
			const date = (name: "starts_at" | "ends_at") => {
				const value = String(formData.get(name) ?? "");
				// Preserve the saved instant when the minute-resolution field is unchanged.
				if (
					value &&
					value.replace(" ", "T").slice(0, 16) === localDate(settings[name])
				)
					return settings[name];
				return value ? new Date(value.replace(" ", "T")).toISOString() : null;
			};
			const starts_at = date("starts_at");
			const ends_at = date("ends_at");
			const dateError = getVacationDateError(
				{ enabled, starts_at, ends_at },
				settings,
			);
			if (dateError) {
				return {
					errors: {
						[dateError.field]: [
							dateError.reason === "order"
								? (dict?.platform?.vacationInvalidDates ??
									"End must follow start")
								: (dict?.platform?.vacationPastDates ??
									"New start and end dates cannot be in the past"),
						],
					},
				};
			}
			await saveVacationSettings(identityId, {
				enabled,
				subject: String(formData.get("subject") ?? ""),
				message: String(formData.get("message") ?? ""),
				starts_at,
				ends_at,
			});
			return { success: true };
		} catch (error) {
			return {
				error:
					error instanceof Error
						? error.message
						: (dict?.platform?.vacationSaveError ?? "Could not save settings"),
			};
		}
	}
	return (
		<ReusableForm
			fields={fields}
			action={save}
			onSuccess={onCompleted}
			submitButtonProps={{
				submitLabel: dict?.platform?.vacationSave ?? "Save changes",
				wrapperClasses: "mt-6",
				fullWidth: true,
			}}
		/>
	);
}
