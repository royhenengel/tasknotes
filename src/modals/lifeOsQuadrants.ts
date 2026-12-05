/**
 * LifeOS fork: the four priorities are Eisenhower quadrants. A quadrant is stored as the
 * Urgent and Important user fields, never as a priority property.
 */
export const LIFEOS_PRIORITY_QUADRANTS: Record<string, { urgent: boolean; important: boolean }> = {
	"urgent-important": { urgent: true, important: true },
	"important": { urgent: false, important: true },
	"urgent": { urgent: true, important: false },
	"not-urgent-not-important": { urgent: false, important: false },
};

interface QuadrantSettings {
	userFields?: ReadonlyArray<{ key: string }>;
	customPriorities?: ReadonlyArray<{ value: string }>;
}

/** True when the vault has both toggles and all four quadrants as priorities. */
export function isLifeOsQuadrantMode(settings: QuadrantSettings | undefined): boolean {
	const keys = new Set((settings?.userFields ?? []).map((field) => field.key));
	if (!keys.has("urgent") || !keys.has("important")) return false;
	const values = new Set((settings?.customPriorities ?? []).map((priority) => priority.value));
	return Object.keys(LIFEOS_PRIORITY_QUADRANTS).every((value) => values.has(value));
}

function isOn(value: unknown): boolean {
	return value === true || value === "true";
}

/**
 * The quadrant for a pair of toggles. Neither urgent nor important is the resting
 * state and reads as "no priority chosen".
 */
export function lifeOsQuadrantPriority(userFields: Record<string, unknown> | undefined): string {
	const urgent = isOn(userFields?.urgent);
	const important = isOn(userFields?.important);
	if (!urgent && !important) return "";
	for (const [value, quadrant] of Object.entries(LIFEOS_PRIORITY_QUADRANTS)) {
		if (quadrant.urgent === urgent && quadrant.important === important) return value;
	}
	return "";
}
