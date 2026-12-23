/**
 * Overridable UI strings for the parameter-preset manager. Pass a partial object to localize;
 * unset keys fall back to `DEFAULT_PRESET_LABELS`.
 */
export interface PresetLabels {
	// Panel footer menu
	saveMenuItem: string;
	loadMenuItem: string;

	// Save dialog
	saveDialogTitle: string;
	saveDialogDescription: string;
	saveNameLabel: string;
	saveNamePlaceholder: string;
	saveDescriptionLabel: string;
	saveDescriptionPlaceholder: string;
	saveAuthorLabel: string;
	saveAuthorPlaceholder: string;
	saveTagsLabel: string;
	saveTagsPlaceholder: string;
	saveNameRequired: string;
	saveConfirmButton: string;

	// Load dialog
	loadDialogTitle: string;
	loadDialogDescription: string;
	loadFromFileButton: string;
	loadEmptyList: string;
	loadImportError: string;

	// Validation dialog
	validationTitle: string;
	validationValidatingPrefix: string;
	validationNoIssuesTitle: string;
	validationNoIssuesBody: string;
	validationWarningsTitle: string;
	/** `{count}` is replaced with the number of warnings. */
	validationWarningsBody: string;
	validationErrorsTitle: string;
	validationErrorsBody: string;
	validationIssuesHeading: string;
	validationExpected: string;
	validationActual: string;

	// Shared buttons
	cancelButton: string;
	loadAnywayButton: string;
}

export const DEFAULT_PRESET_LABELS: PresetLabels = {
	saveMenuItem: 'Save inputs…',
	loadMenuItem: 'Load inputs…',

	saveDialogTitle: 'Save inputs',
	saveDialogDescription: '',
	saveNameLabel: 'Name *',
	saveNamePlaceholder: 'e.g., Design Option A',
	saveDescriptionLabel: 'Description',
	saveDescriptionPlaceholder: '',
	saveAuthorLabel: 'Author',
	saveAuthorPlaceholder: 'Your name or email',
	saveTagsLabel: 'Tags',
	saveTagsPlaceholder: 'Comma-separated',
	saveNameRequired: 'Enter a name.',
	saveConfirmButton: 'Save',

	loadDialogTitle: 'Load inputs',
	loadDialogDescription: '',
	loadFromFileButton: 'Choose .slvp file',
	loadEmptyList: 'No saved inputs',
	loadImportError: 'Could not read the file: ',

	validationTitle: 'Load inputs',
	validationValidatingPrefix: '',
	validationNoIssuesTitle: 'No issues',
	validationNoIssuesBody: '',
	validationWarningsTitle: 'The definition has changed',
	validationWarningsBody: 'These inputs can still be loaded.',
	validationErrorsTitle: "These inputs can't be loaded",
	validationErrorsBody: "They don't match this definition.",
	validationIssuesHeading: 'Issues',
	validationExpected: 'Expected:',
	validationActual: 'Actual:',

	cancelButton: 'Cancel',
	loadAnywayButton: 'Load anyway'
};
