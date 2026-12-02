import { App, FuzzyMatch, FuzzySuggestModal } from "obsidian";

export interface TaskTemplateChoice {
	name: string;
	path: string;
}

/**
 * LifeOS fork: pick the template (the kind of task) before the Create task
 * dialog opens. Names and paths come from settings, so nothing here is a
 * translatable label.
 */
export class TaskTemplateChoiceModal extends FuzzySuggestModal<TaskTemplateChoice> {
	constructor(
		app: App,
		private readonly choices: TaskTemplateChoice[],
		private readonly onChoose: (choice: TaskTemplateChoice) => void
	) {
		super(app);
	}

	getItems(): TaskTemplateChoice[] {
		return this.choices;
	}

	getItemText(choice: TaskTemplateChoice): string {
		return choice.name;
	}

	renderSuggestion(match: FuzzyMatch<TaskTemplateChoice>, el: HTMLElement): void {
		el.setText(match.item.name);
	}

	onChooseItem(choice: TaskTemplateChoice): void {
		// Let this modal finish closing before the task dialog opens.
		window.setTimeout(() => this.onChoose(choice), 0);
	}
}
