// ============================================================================
// Viewer message catalog (library-owned strings)
// ============================================================================
//
// Only the strings @selvajs/ui renders itself. Names coming from a Grasshopper
// definition — meshes, layers, metadata keys — live in the user's .gh file and
// cannot be translated here.
//
// A `{name}` in a message is a placeholder the component fills in. Pairs ending in
// `One`/`Other` are the singular and plural forms of one message.

export type Locale = 'en' | 'de';

export interface ViewerMessages {
	// Tools menu
	toolsMenu: string;
	switchToOrthographic: string;
	switchToPerspective: string;
	fitToView: string;
	views: string;
	measure: string;
	grid: string;
	display: string;
	edges: string;
	sceneManager: string;
	screenshot: string;
	fullscreen: string;
	exitFullscreen: string;

	// View presets
	viewTop: string;
	viewFront: string;
	viewRight: string;
	viewBack: string;
	viewLeft: string;
	viewBottom: string;
	viewIso: string;

	// Display looks
	lookTechnical: string;
	lookStudio: string;
	lookShowcase: string;
	lookNight: string;
	nightMode: string;
	lookArctic: string;
	lookXray: string;
	lookLineart: string;
	lookWireframe: string;

	// Scene manager
	searchObjects: string;
	clearSearch: string;
	expandLayer: string;
	collapseLayer: string;
	expandAll: string;
	collapseAll: string;
	showLayer: string;
	hideLayer: string;
	showObject: string;
	hideObject: string;
	noObjects: string;
	/** `{query}` is replaced with the current search text. */
	noResultsFor: string;

	// Metadata dialog
	objectFallbackName: string;
	noMetadata: string;

	// App layout / compute shell
	loadingSchema: string;
	solveBlocked: string;
	solveBlockedTitle: string;
	solveMessagesTitle: string;
	solveMessagesDescription: string;
	solveMessagesConfirm: string;
	solveMessagesDiscard: string;
	solveMessagesAbort: string;
	/** Stands in for Abort where the page can't take a click mid-solve. */
	solveMessagesEscHint: string;
	solveMessagesDismiss: string;
	solveSolving: string;
	/** A visible solve has landed; followed by how long it took. */
	solveDone: string;
	/** A visible solve was aborted; the previous result stays. */
	solveStopped: string;
	/** A solve passed its deadline. `{seconds}` is replaced with the deadline. */
	solveTimedOut: string;
	/** A field's help button. `{label}` is the field's label. */
	helpFor: string;
	parametersTab: string;
	moreTab: string;
	scrollTabsBack: string;
	scrollTabsForward: string;
	/** `{side}` is replaced with `panelSideLeft` / `panelSideRight`. */
	expandSidePanel: string;
	panelSideLeft: string;
	panelSideRight: string;
	tabNoGroups: string;

	// Solve controls
	solving: string;
	solvingEllipsis: string;
	solvingSubtitle: string;
	pressToCalculate: string;
	calculate: string;
	upToDate: string;
	/** The panel footer's ⋯ menu: saving and loading inputs, plus the host's own actions. */
	moreActions: string;
	/** Under a menu action that solves before it runs, while the inputs have changed. */
	calculatesFirst: string;

	// Footer and message centre
	/** `{count}` is replaced with the number of errors. */
	errorCountOne: string;
	errorCountOther: string;
	/** `{count}` is replaced with the number of warnings. */
	warningCountOne: string;
	warningCountOther: string;
	/** `{count}` is replaced with the number of notes. */
	noteCountOne: string;
	noteCountOther: string;
	/** `{count}` is replaced with the number of messages. */
	lastSolveMessagesOne: string;
	lastSolveMessagesOther: string;
	messagesTitle: string;
	/** Above the form, when components that didn't load on the Compute server left results empty. */
	missingPluginsTitle: string;
	/** `{plugins}` is replaced with the plugin names. */
	missingPluginsNamed: string;
	missingPluginsUnnamed: string;
	/** `{name}` is replaced with the copyright holder, `{year}` with the current year. */
	copyright: string;
	close: string;
	toggleTheme: string;
	errorTitle: string;
	goHome: string;

	// Input fields
	selectOption: string;
	noOptionsYet: string;
	/** `{min}` is replaced with the field's minimum. */
	minValue: string;
	/** `{max}` is replaced with the field's maximum. */
	maxValue: string;
	fineDragHint: string;
	/** `{max}` is replaced with the field's character limit. */
	maxLength: string;
	invalidFormat: string;
	/** Trigger label; `{color}` is the current hex value. */
	colorPick: string;
	colorArea: string;
	/** `{s}` and `{v}` are percentages. */
	colorAreaValue: string;
	colorHue: string;
	colorHex: string;
	colorHexInvalid: string;
	colorPresets: string;
	colorEyedropper: string;
	invalidPattern: string;

	// Geometry input (Rhino only)
	/** The pick button when the input takes several kinds of object. */
	geometryPickAnyOne: string;
	geometryPickAnyOther: string;
	/** Shown while Rhino's viewport prompt for a pick is open. */
	geometryPicking: string;
	/** Where this page may not pick, such as a browser tab beside the Rhino panel. */
	geometryPickInPanel: string;
	geometryPickAgain: string;
	geometryClear: string;
	// The pick button when the input takes one kind: `One` picks a single object, `Other` several.
	geometryPickPointOne: string;
	geometryPickPointOther: string;
	geometryPickPointCloudOne: string;
	geometryPickPointCloudOther: string;
	geometryPickCurveOne: string;
	geometryPickCurveOther: string;
	geometryPickLineOne: string;
	geometryPickLineOther: string;
	geometryPickPlaneOne: string;
	geometryPickPlaneOther: string;
	geometryPickSurfaceOne: string;
	geometryPickSurfaceOther: string;
	geometryPickPolysurfaceOne: string;
	geometryPickPolysurfaceOther: string;
	geometryPickExtrusionOne: string;
	geometryPickExtrusionOther: string;
	geometryPickMeshOne: string;
	geometryPickMeshOther: string;
	geometryPickSubdOne: string;
	geometryPickSubdOther: string;
	geometryPickBlockOne: string;
	geometryPickBlockOther: string;

	// Drawn input (Selva): a Get Line, Get Point or Get Geometry, drawn in the viewer or imported
	curveDrawPoint: string;
	curveDrawLine: string;
	curveDrawPolyline: string;
	/** A free-form curve pulled toward its control points. */
	curveDrawCurve: string;
	curveImport: string;
	/** Starts moving the points of what is drawn. */
	curveEdit: string;
	/** Back to the definition's own curves. */
	curveReset: string;
	curveUndo: string;
	curveDone: string;
	/** Shown while each drawing mode is on. */
	/** For a drawing mode the host supplies. */
	curveHintDraw: string;
	curveHintPoint: string;
	curveHintLine: string;
	curveHintPolyline: string;
	curveHintCurve: string;
	curveHintMove: string;
	/** Label of the grid-snap spacing field, and its placeholder when the grid is off. */
	curveGrid: string;
	curveGridOff: string;
	/** Label of the checkbox that shows segment lengths in the viewer. */
	curveDimensions: string;
	/** Label of the checkbox that shows this input's curves in the viewer while nothing is being drawn. */
	curveShowInViewer: string;
	/** Before the first solve the model's units are unknown, so nothing can be drawn to scale. */
	curveNeedsSolve: string;
	/** In place of the count, while the input holds no curve. */
	curveEmpty: string;
	curveCountOne: string;
	curveCountOther: string;
	curveCountLineOne: string;
	curveCountLineOther: string;
	curveCountPointOne: string;
	curveCountPointOther: string;
	curveImportEmpty: string;
	curveImportSkippedOne: string;
	curveImportSkippedOther: string;
	/** The input takes `{max}` curves and the file had `{count}`. */
	curveImportOverLimitOne: string;
	curveImportOverLimitOther: string;
	/** `{max}` is the most curves any import may hold. */
	curveImportTooMany: string;
	curveImportUnsupported: string;
	curveImportFailed: string;
	/** rhino3dm, which writes curves in Rhino's format, could not be downloaded. */
	curveEncodeFailed: string;

	// File input
	fileModeUpload: string;
	fileModeUrl: string;
	fileUrlLabel: string;
	fetchFile: string;
	fetchingFile: string;
	fileUrlPublic: string;
	chooseFile: string;
	/** `{formats}` is replaced with the accepted extensions. */
	acceptedFormats: string;
	/** `{ext}` is replaced with the file's extension. */
	uploadedFile: string;
	/** `{ext}` is replaced with the file's extension, `{size}` with its size in MB. */
	uploadedFileSize: string;
	/** `{ext}` is replaced with the file's extension, `{size}` with its size in KB. */
	fileLoaded: string;
	urlInvalid: string;
	urlProtocolUnsupported: string;
	/** `{status}` is replaced with the HTTP status the server answered with. */
	urlServerError: string;
	/** `{ext}` is replaced with the rejected extension, `{formats}` with the accepted ones. */
	fileFormatNotAccepted: string;
	/** `{size}` is replaced with the file's size in MB, `{max}` with the limit in MB. */
	fileTooLarge: string;
	/** @deprecated Not rendered: uploading has the same size cap as fetching a URL. */
	fileTooLargeUseUpload: string;
	fileReadFailed: string;
	/** `{host}` is replaced with the URL's host name. */
	urlUnreachable: string;
	urlUnreachableHint: string;
	urlHintSharePoint: string;
	urlHintGoogleDrive: string;
	urlHintDropbox: string;
	unknownError: string;

	// Outputs
	waitingForData: string;
	waitingForFiles: string;
	/** `{count}` is replaced with the number of files. */
	fileCount: string;
	duplicateFilesTitle: string;
	duplicatePathsOne: string;
	duplicatePathsOther: string;
	duplicateFilesHint: string;
	downloadFile: string;
	/** `{count}` is replaced with the number of files. */
	downloadFiles: string;
	downloading: string;
	downloadFailed: string;
	/** A preview skipped this output's files; a click makes them. */
	filesMadeOnDownload: string;
	download: string;
	makingFiles: string;
	/** `{seconds}` is replaced with how long the full solve took. */
	filesMadeIn: string;
	noFilesForInputs: string;
	tryAgain: string;
	cancel: string;
	copy: string;
	copied: string;
	chartReceiving: string;
	chartRenderFailed: string;
	downloadChartImage: string;
	/** `{error}` is replaced with the browser's reason. */
	fullscreenUnavailable: string;
	/** `{error}` is replaced with the browser's reason. */
	exitFullscreenFailed: string;

	// Image output
	imageViewer: string;
	imageLoading: string;
	/** `{ext}` is replaced with the file's extension, `{formats}` with the supported ones. */
	imageUnsupported: string;
	imageUnknownFormat: string;
	/** `{file}` is replaced with the file's name. */
	imageDecodeFailed: string;
	previousImage: string;
	nextImage: string;
	zoomHint: string;
	zoomIn: string;
	zoomOut: string;
	zoomFit: string;
	zoomActual: string;
	downloadImage: string;
}

const en: ViewerMessages = {
	toolsMenu: 'Viewer tools',
	switchToOrthographic: 'Orthographic camera',
	switchToPerspective: 'Perspective camera',
	fitToView: 'Fit to view',
	views: 'Views',
	measure: 'Measure',
	grid: 'Grid',
	display: 'Display',
	edges: 'Edges',
	sceneManager: 'Scene manager',
	screenshot: 'Screenshot',
	fullscreen: 'Fullscreen',
	exitFullscreen: 'Exit fullscreen',

	viewTop: 'Top',
	viewFront: 'Front',
	viewRight: 'Right',
	viewBack: 'Back',
	viewLeft: 'Left',
	viewBottom: 'Bottom',
	viewIso: 'Isometric',

	lookTechnical: 'Technical',
	lookStudio: 'Studio',
	lookShowcase: 'Showcase',
	lookNight: 'Night',
	nightMode: 'Night mode',
	lookArctic: 'Arctic',
	lookXray: 'X-Ray',
	lookLineart: 'Line Art',
	lookWireframe: 'Wireframe',

	searchObjects: 'Search objects...',
	clearSearch: 'Clear search',
	expandLayer: 'Expand layer',
	collapseLayer: 'Collapse layer',
	expandAll: 'Expand all',
	collapseAll: 'Collapse all',
	showLayer: 'Show layer',
	hideLayer: 'Hide layer',
	showObject: 'Show object',
	hideObject: 'Hide object',
	noObjects: 'No objects',
	noResultsFor: 'No results for "{query}"',

	objectFallbackName: 'Object',
	noMetadata: 'No metadata',

	loadingSchema: 'Loading…',
	solveBlocked: 'The definition stopped this solve.',
	solveBlockedTitle: 'Solve stopped',
	solveMessagesTitle: 'Solve messages',
	solveMessagesDescription: 'Continue to see the result.',
	solveMessagesConfirm: 'Continue',
	solveMessagesDiscard: 'Discard',
	solveMessagesAbort: 'Abort',
	solveMessagesEscHint: 'Esc aborts the solve',
	solveMessagesDismiss: 'Dismiss',
	solveSolving: 'Solving…',
	solveDone: 'Done',
	solveStopped: 'Stopped',
	solveTimedOut: 'The solve took longer than {seconds} s and was stopped.',
	helpFor: 'Help for {label}',
	parametersTab: 'Parameters',
	moreTab: 'More',
	scrollTabsBack: 'Previous tabs',
	scrollTabsForward: 'More tabs',
	expandSidePanel: 'Expand {side} panel',
	panelSideLeft: 'left',
	panelSideRight: 'right',
	tabNoGroups: 'This tab is empty.',

	solving: 'Solving',
	solvingEllipsis: 'Solving...',
	solvingSubtitle: 'This can take a moment…',
	pressToCalculate: 'Press to calculate',
	calculate: 'Calculate',
	upToDate: 'Up to date',
	moreActions: 'More actions',
	calculatesFirst: 'Calculates first',

	errorCountOne: '{count} error',
	errorCountOther: '{count} errors',
	warningCountOne: '{count} warning',
	warningCountOther: '{count} warnings',
	noteCountOne: '{count} note',
	noteCountOther: '{count} notes',
	lastSolveMessagesOne: '{count} message from the last solve',
	lastSolveMessagesOther: '{count} messages from the last solve',
	messagesTitle: 'Messages',
	missingPluginsTitle: 'Some results are missing',
	missingPluginsNamed:
		'This definition needs plugins the Compute server does not have: {plugins}. Ask whoever runs this site to install them.',
	missingPluginsUnnamed:
		'The Compute server could not load some of this definition\u2019s components. The plugin they come from is missing or out of date there. Ask whoever runs this site to install it.',
	copyright: 'by {name} © {year}',
	close: 'Close',
	toggleTheme: 'Toggle theme',
	errorTitle: 'Error',
	goHome: 'Go home',

	selectOption: 'Select an option...',
	noOptionsYet: 'No options available yet.',
	minValue: 'Minimum value is {min}',
	maxValue: 'Maximum value is {max}',
	fineDragHint: 'Hold Shift to drag finely',
	maxLength: 'Maximum {max} characters',
	invalidFormat: 'Invalid format',
	colorPick: 'Choose color, currently {color}',
	colorArea: 'Saturation and brightness',
	colorAreaValue: 'Saturation {s}%, brightness {v}%',
	colorHue: 'Hue',
	colorHex: 'Hex color',
	colorHexInvalid: 'Enter a hex color such as #2f6fd6',
	colorPresets: 'Presets',
	colorEyedropper: 'Pick a color from the screen',
	invalidPattern: 'Invalid validation pattern configured',

	geometryPickAnyOne: 'Pick an object',
	geometryPickAnyOther: 'Pick objects',
	geometryPicking: 'Pick in the viewport, Esc to cancel',
	geometryPickInPanel: 'Pick in the Rhino panel',
	geometryPickAgain: 'Pick again',
	geometryClear: 'Clear',
	geometryPickPointOne: 'Pick a point',
	geometryPickPointOther: 'Pick points',
	geometryPickPointCloudOne: 'Pick a point cloud',
	geometryPickPointCloudOther: 'Pick point clouds',
	geometryPickCurveOne: 'Pick a curve',
	geometryPickCurveOther: 'Pick curves',
	geometryPickLineOne: 'Pick a line',
	geometryPickLineOther: 'Pick lines',
	geometryPickPlaneOne: 'Pick a plane',
	geometryPickPlaneOther: 'Pick planes',
	geometryPickSurfaceOne: 'Pick a surface',
	geometryPickSurfaceOther: 'Pick surfaces',
	geometryPickPolysurfaceOne: 'Pick a polysurface',
	geometryPickPolysurfaceOther: 'Pick polysurfaces',
	geometryPickExtrusionOne: 'Pick an extrusion',
	geometryPickExtrusionOther: 'Pick extrusions',
	geometryPickMeshOne: 'Pick a mesh',
	geometryPickMeshOther: 'Pick meshes',
	geometryPickSubdOne: 'Pick a SubD',
	geometryPickSubdOther: 'Pick SubDs',
	geometryPickBlockOne: 'Pick a block',
	geometryPickBlockOther: 'Pick blocks',

	curveDrawPoint: 'Point',
	curveDrawLine: 'Line',
	curveDrawPolyline: 'Polyline',
	curveDrawCurve: 'Curve',
	curveImport: 'Import',
	curveEdit: 'Edit points',
	curveReset: 'Reset',
	curveUndo: 'Undo',
	curveDone: 'Done',
	curveHintDraw: 'Click in the viewer. Enter finishes, Esc steps back.',
	curveHintPoint: 'Click in the viewer to place points. Done or Esc ends it.',
	curveHintLine:
		'Click two points in the viewer. Type a length, or length<angle, and press Enter. Shift locks the angle.',
	curveHintPolyline:
		'Click points in the viewer. Click the first point to close, the last one again or Enter to finish. Type a length for an exact segment.',
	curveHintCurve:
		'Click control points in the viewer. Click the last one again or press Enter to finish.',
	curveHintMove: 'Click a point, then where it goes. Delete removes it, Esc puts it back.',
	curveGrid: 'Grid',
	curveGridOff: 'Off',
	curveDimensions: 'Dimensions',
	curveShowInViewer: 'Show in viewer',
	curveNeedsSolve: 'Available after the first solve.',
	curveEmpty: 'Nothing drawn yet',
	curveCountOne: '{count} curve',
	curveCountOther: '{count} curves',
	curveCountLineOne: '{count} line',
	curveCountLineOther: '{count} lines',
	curveCountPointOne: '{count} point',
	curveCountPointOther: '{count} points',
	curveImportEmpty: 'The file has nothing this input can take.',
	curveImportSkippedOne: '{count} object was left out: this input does not take it.',
	curveImportSkippedOther: '{count} objects were left out: this input does not take them.',
	curveImportOverLimitOne: 'This input takes one object: the first of {count} was imported.',
	curveImportOverLimitOther:
		'This input takes {max} objects: the first {max} of {count} were imported.',
	curveImportTooMany: 'The file has more than {max} objects. Import a smaller selection.',
	curveImportUnsupported: 'Choose a DXF or 3DM file.',
	curveImportFailed: 'The file could not be read.',
	curveEncodeFailed: 'The curve could not be sent: the Rhino file library failed to load.',

	fileModeUpload: 'Upload',
	fileModeUrl: 'URL',
	fileUrlLabel: 'File URL',
	fetchFile: 'Fetch',
	fetchingFile: 'Fetching...',
	fileUrlPublic: 'The file must be public, with no login.',
	chooseFile: 'Choose or drop a file',
	acceptedFormats: 'Accepted formats: {formats}',
	uploadedFile: 'Uploaded file ({ext})',
	uploadedFileSize: 'Uploaded file ({ext}, {size}MB)',
	fileLoaded: 'Loaded {ext} ({size} KB)',
	urlInvalid: 'Enter a full URL, starting with https://',
	urlProtocolUnsupported: 'Only http:// and https:// URLs are supported.',
	urlServerError: 'Server returned {status}. Check the URL and that the file is public.',
	fileFormatNotAccepted: 'File format "{ext}" is not accepted. Allowed: {formats}',
	fileTooLarge: 'File too large: {size}MB (max {max}MB).',
	fileTooLargeUseUpload: '',
	fileReadFailed: 'Could not read the file.',
	urlUnreachable: 'Could not fetch the file from "{host}".',
	urlUnreachableHint:
		'Check the URL. If the server needs a login or blocks browser access, download the file and upload it.',
	urlHintSharePoint:
		'SharePoint and OneDrive block browser access. Download the file and upload it.',
	urlHintGoogleDrive: 'Google Drive blocks browser access. Download the file and upload it.',
	urlHintDropbox:
		'Dropbox may block browser access. Change "?dl=0" to "?dl=1" in the URL, or download the file and upload it.',
	unknownError: 'Unknown error',

	waitingForData: 'Waiting for data...',
	waitingForFiles: 'Waiting for file data...',
	fileCount: '{count} files',
	duplicateFilesTitle: 'Duplicate file names',
	duplicatePathsOne: 'The following path appears more than once:',
	duplicatePathsOther: 'The following paths appear more than once:',
	duplicateFilesHint:
		'Rename outputs in your Grasshopper definition so each file has a unique name.',
	downloadFile: 'Download file',
	downloadFiles: 'Download {count} files',
	downloading: 'Downloading...',
	downloadFailed: 'Download failed',
	filesMadeOnDownload: 'Made when you download',
	download: 'Download',
	makingFiles: 'Making files',
	filesMadeIn: 'Made in {seconds} s',
	noFilesForInputs: 'Nothing to download for these inputs.',
	tryAgain: 'Try again',
	cancel: 'Cancel',
	copy: 'Copy',
	copied: 'Copied!',
	chartReceiving: 'Receiving chart data...',
	chartRenderFailed: 'Failed to render chart',
	downloadChartImage: 'Download plot as image',
	fullscreenUnavailable: 'Fullscreen unavailable: {error}',
	exitFullscreenFailed: 'Exit fullscreen failed: {error}',

	imageViewer: 'image viewer',
	imageLoading: 'Loading image…',
	imageUnsupported: 'Unsupported image format: {ext}. Supported: {formats}',
	imageUnknownFormat: '(unknown)',
	imageDecodeFailed: "Couldn't decode {file}",
	previousImage: 'Previous image',
	nextImage: 'Next image',
	zoomHint: 'Hold Ctrl or ⌘ and scroll to zoom',
	zoomIn: 'Zoom in',
	zoomOut: 'Zoom out',
	zoomFit: 'Fit',
	zoomActual: 'Actual pixels',
	downloadImage: 'Download image'
};

const de: ViewerMessages = {
	toolsMenu: 'Viewer-Werkzeuge',
	switchToOrthographic: 'Orthografische Kamera',
	switchToPerspective: 'Perspektivische Kamera',
	fitToView: 'Ansicht anpassen',
	views: 'Ansichten',
	measure: 'Messen',
	grid: 'Raster',
	display: 'Darstellung',
	edges: 'Kanten',
	sceneManager: 'Szenen-Manager',
	screenshot: 'Screenshot',
	fullscreen: 'Vollbild',
	exitFullscreen: 'Vollbild beenden',

	viewTop: 'Oben',
	viewFront: 'Vorne',
	viewRight: 'Rechts',
	viewBack: 'Hinten',
	viewLeft: 'Links',
	viewBottom: 'Unten',
	viewIso: 'Isometrisch',

	lookTechnical: 'Technisch',
	lookStudio: 'Studio',
	lookShowcase: 'Präsentation',
	lookNight: 'Nacht',
	nightMode: 'Nachtmodus',
	lookArctic: 'Arktis',
	lookXray: 'Röntgen',
	lookLineart: 'Strichzeichnung',
	lookWireframe: 'Drahtgitter',

	searchObjects: 'Objekte suchen...',
	clearSearch: 'Suche löschen',
	expandLayer: 'Ebene aufklappen',
	collapseLayer: 'Ebene zuklappen',
	expandAll: 'Alle aufklappen',
	collapseAll: 'Alle zuklappen',
	showLayer: 'Ebene einblenden',
	hideLayer: 'Ebene ausblenden',
	showObject: 'Objekt einblenden',
	hideObject: 'Objekt ausblenden',
	noObjects: 'Keine Objekte',
	noResultsFor: 'Keine Ergebnisse für „{query}“',

	objectFallbackName: 'Objekt',
	noMetadata: 'Keine Metadaten',

	loadingSchema: 'Wird geladen…',
	solveBlocked: 'Die Definition hat diese Berechnung gestoppt.',
	solveBlockedTitle: 'Berechnung gestoppt',
	solveMessagesTitle: 'Meldungen zur Berechnung',
	solveMessagesDescription: 'Weiter, um das Ergebnis zu sehen.',
	solveMessagesConfirm: 'Weiter',
	solveMessagesDiscard: 'Verwerfen',
	solveMessagesAbort: 'Abbrechen',
	solveMessagesEscHint: 'Esc bricht die Berechnung ab',
	solveMessagesDismiss: 'Schliessen',
	solveSolving: 'Berechnung läuft…',
	solveDone: 'Fertig',
	solveStopped: 'Abgebrochen',
	solveTimedOut: 'Die Berechnung dauerte länger als {seconds} s und wurde abgebrochen.',
	helpFor: 'Hilfe zu {label}',
	parametersTab: 'Parameter',
	moreTab: 'Mehr',
	scrollTabsBack: 'Vorherige Tabs',
	scrollTabsForward: 'Weitere Tabs',
	expandSidePanel: '{side} Bereich aufklappen',
	panelSideLeft: 'Linken',
	panelSideRight: 'Rechten',
	tabNoGroups: 'Dieser Tab ist leer.',

	solving: 'Berechnung läuft',
	solvingEllipsis: 'Berechnung läuft...',
	solvingSubtitle: 'Das kann einen Moment dauern…',
	pressToCalculate: 'Berechnen',
	calculate: 'Berechnen',
	upToDate: 'Berechnet',
	moreActions: 'Weitere Aktionen',
	calculatesFirst: 'Berechnet zuerst',

	errorCountOne: '{count} Fehler',
	errorCountOther: '{count} Fehler',
	warningCountOne: '{count} Warnung',
	warningCountOther: '{count} Warnungen',
	noteCountOne: '{count} Hinweis',
	noteCountOther: '{count} Hinweise',
	lastSolveMessagesOne: '{count} Meldung der letzten Berechnung',
	lastSolveMessagesOther: '{count} Meldungen der letzten Berechnung',
	messagesTitle: 'Meldungen',
	missingPluginsTitle: 'Einige Ergebnisse fehlen',
	missingPluginsNamed:
		'Diese Definition braucht Plugins, die auf dem Compute-Server fehlen: {plugins}. Bitte die Person, die diese Seite betreibt, sie zu installieren.',
	missingPluginsUnnamed:
		'Der Compute-Server konnte einige Komponenten dieser Definition nicht laden. Das zugehörige Plugin fehlt dort oder ist veraltet. Bitte die Person, die diese Seite betreibt, es zu installieren.',
	copyright: 'von {name} © {year}',
	close: 'Schliessen',
	toggleTheme: 'Farbschema wechseln',
	errorTitle: 'Fehler',
	goHome: 'Zur Startseite',

	selectOption: 'Option wählen…',
	noOptionsYet: 'Noch keine Optionen verfügbar.',
	minValue: 'Der kleinste erlaubte Wert ist {min}',
	maxValue: 'Der grösste erlaubte Wert ist {max}',
	fineDragHint: 'Umschalttaste halten für feine Schritte',
	maxLength: 'Höchstens {max} Zeichen',
	invalidFormat: 'Ungültiges Format',
	colorPick: 'Farbe wählen, aktuell {color}',
	colorArea: 'Sättigung und Helligkeit',
	colorAreaValue: 'Sättigung {s} %, Helligkeit {v} %',
	colorHue: 'Farbton',
	colorHex: 'Hex-Farbe',
	colorHexInvalid: 'Hex-Farbe eingeben, z. B. #2f6fd6',
	colorPresets: 'Vorgaben',
	colorEyedropper: 'Farbe vom Bildschirm aufnehmen',
	invalidPattern: 'Ungültiges Prüfmuster hinterlegt',

	geometryPickAnyOne: 'Objekt wählen',
	geometryPickAnyOther: 'Objekte wählen',
	geometryPicking: 'Im Ansichtsfenster wählen, Esc bricht ab',
	geometryPickInPanel: 'Im Rhino-Panel wählen',
	geometryPickAgain: 'Neu wählen',
	geometryClear: 'Leeren',
	geometryPickPointOne: 'Punkt wählen',
	geometryPickPointOther: 'Punkte wählen',
	geometryPickPointCloudOne: 'Punktwolke wählen',
	geometryPickPointCloudOther: 'Punktwolken wählen',
	geometryPickCurveOne: 'Kurve wählen',
	geometryPickCurveOther: 'Kurven wählen',
	geometryPickLineOne: 'Linie wählen',
	geometryPickLineOther: 'Linien wählen',
	geometryPickPlaneOne: 'Ebene wählen',
	geometryPickPlaneOther: 'Ebenen wählen',
	geometryPickSurfaceOne: 'Fläche wählen',
	geometryPickSurfaceOther: 'Flächen wählen',
	geometryPickPolysurfaceOne: 'Flächenverband wählen',
	geometryPickPolysurfaceOther: 'Flächenverbände wählen',
	geometryPickExtrusionOne: 'Extrusion wählen',
	geometryPickExtrusionOther: 'Extrusionen wählen',
	geometryPickMeshOne: 'Netz wählen',
	geometryPickMeshOther: 'Netze wählen',
	geometryPickSubdOne: 'SubD wählen',
	geometryPickSubdOther: 'SubDs wählen',
	geometryPickBlockOne: 'Block wählen',
	geometryPickBlockOther: 'Blöcke wählen',

	curveDrawPoint: 'Punkt',
	curveDrawLine: 'Linie',
	curveDrawPolyline: 'Polylinie',
	curveDrawCurve: 'Kurve',
	curveImport: 'Importieren',
	curveEdit: 'Punkte bearbeiten',
	curveReset: 'Zurücksetzen',
	curveUndo: 'Rückgängig',
	curveDone: 'Fertig',
	curveHintDraw: 'Im Viewer klicken. Enter beendet, Esc geht einen Schritt zurück.',
	curveHintPoint: 'Im Viewer klicken, um Punkte zu setzen. Fertig oder Esc beendet.',
	curveHintLine:
		'Zwei Punkte im Viewer klicken. Länge oder Länge<Winkel tippen und Enter drücken. Shift rastet den Winkel.',
	curveHintPolyline:
		'Punkte im Viewer klicken. Ersten Punkt klicken zum Schliessen, letzten erneut oder Enter zum Beenden. Länge tippen für ein exaktes Segment.',
	curveHintCurve:
		'Kontrollpunkte im Viewer klicken. Letzten erneut klicken oder Enter zum Beenden.',
	curveHintMove: 'Punkt klicken, dann das Ziel. Entf löscht ihn, Esc setzt ihn zurück.',
	curveGrid: 'Raster',
	curveGridOff: 'Aus',
	curveDimensions: 'Bemassung',
	curveShowInViewer: 'Im Viewer anzeigen',
	curveNeedsSolve: 'Nach der ersten Berechnung verfügbar.',
	curveEmpty: 'Noch nichts gezeichnet',
	curveCountOne: '{count} Kurve',
	curveCountOther: '{count} Kurven',
	curveCountLineOne: '{count} Linie',
	curveCountLineOther: '{count} Linien',
	curveCountPointOne: '{count} Punkt',
	curveCountPointOther: '{count} Punkte',
	curveImportEmpty: 'Die Datei enthält nichts, was diese Eingabe annimmt.',
	curveImportSkippedOne: '{count} Objekt ausgelassen: Diese Eingabe nimmt es nicht an.',
	curveImportSkippedOther: '{count} Objekte ausgelassen: Diese Eingabe nimmt sie nicht an.',
	curveImportOverLimitOne:
		'Diese Eingabe nimmt ein Objekt an: das erste von {count} wurde importiert.',
	curveImportOverLimitOther:
		'Diese Eingabe nimmt {max} Objekte an: die ersten {max} von {count} wurden importiert.',
	curveImportTooMany:
		'Die Datei enthält mehr als {max} Objekte. Eine kleinere Auswahl importieren.',
	curveImportUnsupported: 'Eine DXF- oder 3DM-Datei wählen.',
	curveImportFailed: 'Die Datei konnte nicht gelesen werden.',
	curveEncodeFailed:
		'Die Kurve konnte nicht gesendet werden: Die Rhino-Dateibibliothek liess sich nicht laden.',

	fileModeUpload: 'Hochladen',
	fileModeUrl: 'URL',
	fileUrlLabel: 'Datei-URL',
	fetchFile: 'Abrufen',
	fetchingFile: 'Wird abgerufen…',
	fileUrlPublic: 'Die Datei muss öffentlich sein, ohne Anmeldung.',
	chooseFile: 'Datei wählen oder hierher ziehen',
	acceptedFormats: 'Erlaubte Formate: {formats}',
	uploadedFile: 'Hochgeladene Datei ({ext})',
	uploadedFileSize: 'Hochgeladene Datei ({ext}, {size} MB)',
	fileLoaded: '{ext} geladen ({size} KB)',
	urlInvalid: 'Vollständige URL eingeben, beginnend mit https://',
	urlProtocolUnsupported: 'Nur http://- und https://-URLs werden unterstützt.',
	urlServerError: 'Der Server antwortete mit {status}. URL prüfen; die Datei muss öffentlich sein.',
	fileFormatNotAccepted: 'Dateiformat „{ext}“ ist nicht erlaubt. Erlaubt: {formats}',
	fileTooLarge: 'Datei zu gross: {size} MB (höchstens {max} MB).',
	fileTooLargeUseUpload: '',
	fileReadFailed: 'Die Datei konnte nicht gelesen werden.',
	urlUnreachable: 'Die Datei konnte nicht von „{host}“ geladen werden.',
	urlUnreachableHint:
		'URL prüfen. Verlangt der Server eine Anmeldung oder sperrt er den Browser: Datei herunterladen und hochladen.',
	urlHintSharePoint:
		'SharePoint und OneDrive sperren den Zugriff aus dem Browser. Datei herunterladen und hochladen.',
	urlHintGoogleDrive:
		'Google Drive sperrt den Zugriff aus dem Browser. Datei herunterladen und hochladen.',
	urlHintDropbox:
		'Dropbox sperrt den Zugriff aus dem Browser oft. In der URL „?dl=0“ durch „?dl=1“ ersetzen oder die Datei herunterladen und hochladen.',
	unknownError: 'Unbekannter Fehler',

	waitingForData: 'Noch keine Daten',
	waitingForFiles: 'Noch keine Dateien',
	fileCount: '{count} Dateien',
	duplicateFilesTitle: 'Doppelte Dateinamen',
	duplicatePathsOne: 'Dieser Pfad kommt mehrfach vor:',
	duplicatePathsOther: 'Diese Pfade kommen mehrfach vor:',
	duplicateFilesHint:
		'Ausgaben in der Grasshopper-Definition umbenennen, damit jede Datei einen eindeutigen Namen hat.',
	downloadFile: 'Datei herunterladen',
	downloadFiles: '{count} Dateien herunterladen',
	downloading: 'Wird heruntergeladen…',
	downloadFailed: 'Download fehlgeschlagen',
	filesMadeOnDownload: 'Wird beim Herunterladen erstellt',
	download: 'Herunterladen',
	makingFiles: 'Dateien werden erstellt',
	filesMadeIn: 'Erstellt in {seconds} s',
	noFilesForInputs: 'Für diese Eingaben gibt es nichts herunterzuladen.',
	tryAgain: 'Erneut versuchen',
	cancel: 'Abbrechen',
	copy: 'Kopieren',
	copied: 'Kopiert!',
	chartReceiving: 'Diagrammdaten werden empfangen…',
	chartRenderFailed: 'Diagramm konnte nicht dargestellt werden',
	downloadChartImage: 'Diagramm als Bild herunterladen',
	fullscreenUnavailable: 'Vollbild nicht verfügbar: {error}',
	exitFullscreenFailed: 'Vollbild konnte nicht beendet werden: {error}',

	imageViewer: 'Bildbetrachter',
	imageLoading: 'Bild wird geladen…',
	imageUnsupported: 'Bildformat nicht unterstützt: {ext}. Unterstützt: {formats}',
	imageUnknownFormat: '(unbekannt)',
	imageDecodeFailed: '{file} konnte nicht gelesen werden',
	previousImage: 'Vorheriges Bild',
	nextImage: 'Nächstes Bild',
	zoomHint: 'Zum Zoomen Strg oder ⌘ halten und scrollen',
	zoomIn: 'Vergrössern',
	zoomOut: 'Verkleinern',
	zoomFit: 'Einpassen',
	zoomActual: 'Originalgrösse',
	downloadImage: 'Bild herunterladen'
};

export const VIEWER_MESSAGES: Record<Locale, ViewerMessages> = { en, de };

export const DEFAULT_LOCALE: Locale = 'en';

/** Resolve a catalog for a locale, falling back to English for unknown locales. */
export function messagesFor(locale: Locale | undefined): ViewerMessages {
	return VIEWER_MESSAGES[locale ?? DEFAULT_LOCALE] ?? VIEWER_MESSAGES[DEFAULT_LOCALE];
}

/** Layers a host's partial overrides over a full catalog. An `undefined` entry keeps the base string. */
export function withOverrides(
	base: ViewerMessages,
	overrides: Partial<ViewerMessages> | undefined
): ViewerMessages {
	if (!overrides) return base;
	const merged = { ...base };
	for (const [key, value] of Object.entries(overrides) as [keyof ViewerMessages, string][]) {
		if (value !== undefined) merged[key] = value;
	}
	return merged;
}

/** Fills each `{name}` placeholder from `vars`; an unknown placeholder is left as written. */
export function formatMessage(template: string, vars: Record<string, string | number>): string {
	return template.replace(/\{(\w+)\}/g, (placeholder, name: string) =>
		name in vars ? String(vars[name]) : placeholder
	);
}

/** Picks the singular or plural form for `count` and fills its `{count}`. */
export function formatCount(count: number, one: string, other: string): string {
	return formatMessage(count === 1 ? one : other, { count });
}
