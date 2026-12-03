import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Setting, setIcon, type App, type TextComponent } from "obsidian";
import type TaskNotesPlugin from "../main";
import { DateTimePickerModal } from "./DateTimePickerModal";
import type { UserMappedField } from "../types/settings";
import { attachDateInputBehavior } from "../ui/dateInputBehavior";
import { stringifyUnknown } from "../utils/stringUtils";
import { UserFieldSuggest } from "./taskModalSuggests";
import {
	isTruthyUserFieldValue,
	parseListUserFieldInput,
	parseNullableListUserFieldInput,
	parseNullableTextUserFieldInput,
	parseNumberUserFieldInput,
	userFieldValueToInputString,
	userFieldValueToString,
} from "./taskModalUserFields";

export interface TaskModalUserFieldToggleControl {
	setValue(value: boolean): unknown;
}

export interface TaskModalUserFieldContext {
	app: App;
	plugin: TaskNotesPlugin;
	translate: (key: MessageDescriptor, params?: Record<string, string | number>) => string;
	attachMobileKeyboardScrollGuard: (input: HTMLInputElement) => void;
}

export interface TaskModalUserFieldControlOptions {
	container: HTMLElement;
	field: UserMappedField;
	values: Record<string, unknown>;
	inputRefs: Map<string, HTMLInputElement>;
	toggleRefs: Map<string, TaskModalUserFieldToggleControl>;
	onValueChange: (key: string, value: unknown) => void;
}

export interface TaskModalUserFieldsSectionOptions {
	container: HTMLElement;
	fields: readonly UserMappedField[];
	values: Record<string, unknown>;
	inputRefs: Map<string, HTMLInputElement>;
	toggleRefs: Map<string, TaskModalUserFieldToggleControl>;
	onValueChange: (key: string, value: unknown) => void;
}

export interface UpdateTaskModalUserFieldControlsOptions {
	fields: readonly Pick<UserMappedField, "key">[];
	values: Record<string, unknown>;
	inputRefs: Map<string, HTMLInputElement>;
	toggleRefs: Map<string, TaskModalUserFieldToggleControl>;
}

export function createTaskModalConfiguredUserField(
	context: TaskModalUserFieldContext,
	options: TaskModalUserFieldControlOptions
): void {
	const { container, field, values, inputRefs, toggleRefs, onValueChange } = options;
	const setting = new Setting(container).setName(field.displayName);

	switch (field.type) {
		case "text":
		case "list": {
			// LifeOS fork: a property with a defined option list, or one that
			// links to notes, uses the shared chips and option popup.
			if (createLifeOsPickerControl(context, options, setting)) break;
			setting.addText((text) => {
				const currentValue = values[field.key];
				const displayValue = Array.isArray(currentValue)
					? currentValue.map(userFieldValueToString).join(", ")
					: userFieldValueToString(currentValue);

				text.setValue(displayValue).onChange((value) => {
					onValueChange(
						field.key,
						field.type === "list" ? parseListUserFieldInput(value) : value
					);
				});
				registerTextInput(context, inputRefs, field, text.inputEl);
			});
			break;
		}
		case "number": {
			setting.addText((text) => {
				const currentValue = values[field.key];
				text.setValue(userFieldValueToString(currentValue)).onChange((value) => {
					onValueChange(field.key, parseNumberUserFieldInput(value));
				});
				text.inputEl.type = "number";
				registerTextInput(context, inputRefs, field, text.inputEl, {
					attachSuggest: false,
				});
			});
			break;
		}
		case "date": {
			setting.addText((text) => {
				const currentValue = values[field.key];
				text.setValue(userFieldValueToString(currentValue)).onChange((value) => {
					onValueChange(field.key, value);
				});
				text.inputEl.type = "date";
				attachDateInputBehavior(text.inputEl, {
					onCommit: (value) => {
						onValueChange(field.key, value);
					},
				});
				registerTextInput(context, inputRefs, field, text.inputEl, {
					attachSuggest: false,
				});
			});
			break;
		}
		case "boolean": {
			setting.addToggle((toggle) => {
				const currentValue = values[field.key];
				toggle.setValue(currentValue === true).onChange((value) => {
					onValueChange(field.key, value);
				});
				toggleRefs.set(field.key, toggle);
			});
			break;
		}
	}
}

export function createTaskModalUserFieldsSection(
	context: TaskModalUserFieldContext,
	options: TaskModalUserFieldsSectionOptions
): void {
	const { container, fields } = options;

	if (fields.length > 0) {
		const separator = container.createDiv({ cls: "tn-task-modal__user-fields" });
		separator.createDiv({
			text: context.translate(msg({ message: "Custom fields", context: "modals.task.customFieldsLabel" })),
			cls: "tn-task-modal__section-label",
		});
	}

	for (const field of fields) {
		if (!field || !field.key || !field.displayName) continue;
		createTaskModalUserFieldSectionControl(context, options, field);
	}
}

export function updateTaskModalUserFieldControls(
	options: UpdateTaskModalUserFieldControlsOptions
): void {
	for (const field of options.fields) {
		const currentValue = options.values[field.key];
		const input = options.inputRefs.get(field.key);
		// Rewriting the field being typed in would move the caret.
		if (input && input !== input.ownerDocument.activeElement) {
			input.value = userFieldValueToInputString(currentValue);
		}

		const toggle = options.toggleRefs.get(field.key);
		if (toggle) {
			toggle.setValue(isTruthyUserFieldValue(currentValue));
		}
	}
}

function createTaskModalUserFieldSectionControl(
	context: TaskModalUserFieldContext,
	options: TaskModalUserFieldsSectionOptions,
	field: UserMappedField
): void {
	const currentValue = options.values[field.key] || "";

	switch (field.type) {
		case "boolean":
			new Setting(options.container).setName(field.displayName).addToggle((toggle) => {
				toggle.setValue(isTruthyUserFieldValue(currentValue)).onChange((value) => {
					options.onValueChange(field.key, value);
				});
				options.toggleRefs.set(field.key, toggle);
			});
			break;

		case "number":
			new Setting(options.container).setName(field.displayName).addText((text) => {
				text.setPlaceholder(context.translate(msg({ message: "0", context: "modals.task.userFields.numberPlaceholder" })))
					.setValue(currentValue ? stringifyUnknown(currentValue) : "")
					.onChange((value) => {
						options.onValueChange(field.key, parseNumberUserFieldInput(value));
					});
				registerTextInput(context, options.inputRefs, field, text.inputEl, {
					attachSuggest: false,
				});
			});
			break;

		case "date":
			createTaskModalDateUserField(context, options, field, currentValue);
			break;

		case "list":
			new Setting(options.container).setName(field.displayName).addText((text) => {
				const displayValue = Array.isArray(currentValue)
					? currentValue.join(", ")
					: currentValue
						? stringifyUnknown(currentValue)
						: "";

				text.setPlaceholder(context.translate(msg({ message: "item1, item2, item3", context: "modals.task.userFields.listPlaceholder" })))
					.setValue(displayValue)
					.onChange((value) => {
						options.onValueChange(field.key, parseNullableListUserFieldInput(value));
					});
				registerTextInput(context, options.inputRefs, field, text.inputEl);

				const oldPreview = options.container.querySelector(".user-field-link-preview");
				if (oldPreview) oldPreview.detach?.();
			});
			break;

		case "text":
		default:
			new Setting(options.container).setName(field.displayName).addText((text) => {
				text.setPlaceholder(
					context.translate(msg({ message: "Enter {field}...", context: "modals.task.userFields.textPlaceholder" }), {
						field: field.displayName,
					})
				)
					.setValue(currentValue ? stringifyUnknown(currentValue) : "")
					.onChange((value) => {
						options.onValueChange(field.key, parseNullableTextUserFieldInput(value));
					});
				registerTextInput(context, options.inputRefs, field, text.inputEl);
			});
			break;
	}
}

function createTaskModalDateUserField(
	context: TaskModalUserFieldContext,
	options: TaskModalUserFieldsSectionOptions,
	field: UserMappedField,
	currentValue: unknown
): void {
	new Setting(options.container).setName(field.displayName).addText((text) => {
		text.setPlaceholder(context.translate(msg({ message: "YYYY-MM-DD", context: "modals.task.userFields.datePlaceholder" })))
			.setValue(currentValue ? stringifyUnknown(currentValue) : "")
			.onChange((value) => {
				options.onValueChange(field.key, parseNullableTextUserFieldInput(value));
			});
		registerTextInput(context, options.inputRefs, field, text.inputEl, {
			attachSuggest: false,
		});

		const parent = text.inputEl.parentElement;
		if (parent) parent.addClass("tn-date-control");
		attachDateInputBehavior(text.inputEl, {
			onCommit: (value) => {
				options.onValueChange(field.key, value);
			},
		});
		const button = parent?.createEl("button", {
			cls: "user-field-date-picker-btn",
		});
		if (button) {
			button.setAttribute(
				"aria-label",
				context.translate(msg({ message: "Pick {field} date", context: "modals.task.userFields.pickDate" }), {
					field: field.displayName,
				})
			);
			setIcon(button, "calendar");
			button.addEventListener("click", (event) => {
				event.preventDefault();
				const picker = new DateTimePickerModal(context.app, {
					currentDate: getTextValue(text) || null,
					title: context.translate(msg({ message: "Pick {field} date", context: "modals.task.userFields.pickDate" }), {
						field: field.displayName,
					}),
					showTime: false,
					plugin: context.plugin,
					onSelect: (value) => {
						text.setValue(value || "");
						options.onValueChange(field.key, parseNullableTextUserFieldInput(value));
					},
				});
				picker.open();
			});
		}
	});
}

function registerTextInput(
	context: TaskModalUserFieldContext,
	inputRefs: Map<string, HTMLInputElement>,
	field: UserMappedField,
	input: HTMLInputElement,
	options: { attachSuggest?: boolean } = {}
): void {
	inputRefs.set(field.key, input);
	context.attachMobileKeyboardScrollGuard(input);

	if (options.attachSuggest !== false) {
		new UserFieldSuggest(context.app, input, context.plugin, field);
	}
}

function getTextValue(text: TextComponent): string {
	return typeof text.getValue === "function" ? text.getValue() : text.inputEl.value;
}

// --- LifeOS fork -----------------------------------------------------------

interface LifeOsPickerField {
	kind: "select" | "multi";
}

interface LifeOsPickerApi {
	resolveField(className: string, key: string): LifeOsPickerField | null;
	renderValue(el: HTMLElement, field: LifeOsPickerField, values: string[]): void;
	openPicker(options: {
		anchor: HTMLElement;
		field: LifeOsPickerField;
		values: string[];
		onChange: (values: string[]) => void;
	}): { close(): void };
}

const LIFEOS_PICKER_PLUGIN_ID = "bases-custom-table";
const LIFEOS_FILE_CLASS_KEY = "fileClass";

function getLifeOsPickerApi(app: App): LifeOsPickerApi | null {
	const plugins = (app as unknown as { plugins?: { plugins?: Record<string, { api?: unknown }> } })
		.plugins?.plugins;
	const api = plugins?.[LIFEOS_PICKER_PLUGIN_ID]?.api as LifeOsPickerApi | null | undefined;
	return api && typeof api.resolveField === "function" ? api : null;
}

function toPickerValues(value: unknown): string[] {
	if (value === null || value === undefined || value === "") return [];
	const list = Array.isArray(value) ? value : [value];
	return list
		.filter((entry) => entry !== null && entry !== undefined && entry !== "")
		.map(userFieldValueToString);
}

/**
 * Shows a user field as static chips that open the option popup of the Bases
 * Custom Table plugin, so the dialog matches the tables and the Properties
 * block and reads the same file class definitions. Returns false when that
 * plugin is missing or the property has no definition; the caller then renders
 * the regular text input.
 */
function createLifeOsPickerControl(
	context: TaskModalUserFieldContext,
	options: TaskModalUserFieldControlOptions,
	setting: Setting
): boolean {
	const { field, values, onValueChange } = options;
	const api = getLifeOsPickerApi(context.app);
	if (!api) return false;

	const classField = context.plugin.settings?.userFields?.find(
		(candidate) => candidate.key === LIFEOS_FILE_CLASS_KEY
	);
	const className = userFieldValueToString(
		values[LIFEOS_FILE_CLASS_KEY] ?? classField?.defaultValue ?? ""
	);
	const pickerField = className ? api.resolveField(className, field.key) : null;
	if (!pickerField) return false;

	let current = toPickerValues(values[field.key]);
	const holder = setting.controlEl.createDiv({ cls: "tn-lifeos-picker" });
	holder.tabIndex = 0;
	holder.setAttribute("role", "button");
	api.renderValue(holder, pickerField, current);

	const open = () => {
		api.openPicker({
			anchor: holder,
			field: pickerField,
			values: current,
			onChange: (next) => {
				current = next;
				api.renderValue(holder, pickerField, current);
				if (field.type === "list" || pickerField.kind === "multi") {
					onValueChange(field.key, current);
				} else {
					onValueChange(field.key, current[0] ?? "");
				}
			},
		});
	};
	holder.addEventListener("click", (event) => {
		event.preventDefault();
		open();
	});
	holder.addEventListener("keydown", (event) => {
		if (event.key !== "Enter" && event.key !== " ") return;
		event.preventDefault();
		event.stopPropagation();
		open();
	});
	return true;
}
