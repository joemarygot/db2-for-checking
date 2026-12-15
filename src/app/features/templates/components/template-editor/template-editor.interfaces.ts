/** One rectangular area of the TV screen, in screen px; its layer order is its index in the zone list. */
export interface TemplateZone {
    /** Local id. */
    id: string;
    /** Zone name. */
    name: string;
    /** Zone fill colour (user data, hex). */
    color: string;
    /** Left offset in screen px. */
    x: number;
    /** Top offset in screen px. */
    y: number;
    /** Width in screen px. */
    width: number;
    /** Height in screen px. */
    height: number;
    /** Whether this is the template's main zone. */
    isMainZone: boolean;
    /** Whether the zone's size and position are locked. */
    isLocked: boolean;
    /** Whether this is the full-screen background zone, the only zone allowed to overlap others */
    isBackground?: boolean;
}

/** Two non-background zones whose areas overlap */
export interface ZoneOverlap {
    /** The zone further back */
    first: TemplateZone;
    /** The zone further front */
    second: TemplateZone;
}

/** A screen layout template being edited. */
export interface ScreenTemplate {
    /** Template id, or null for an unsaved template. */
    id: string | null;
    /** Template name. */
    name: string;
    /** Template description. */
    description: string;
    /** Screen width in px. */
    width: number;
    /** Screen height in px. */
    height: number;
    /** Screen background colour (user data, hex). */
    backgroundColor: string;
    /** Zones, back to front. */
    zones: TemplateZone[];
}

/** Screen size in px. */
export interface ScreenSize {
    /** Width. */
    width: number;
    /** Height. */
    height: number;
}

/** A screen aspect ratio preset in Template settings */
export interface AspectPresetOption {
    /** Ratio label shown on the button, e.g. `16:9` */
    label: string;
    /** Resolution the preset applies */
    size: ScreenSize;
    /** Whether the preset is a portrait screen */
    isPortrait: boolean;
    /** Test id */
    testId: string;
}

/** Which resize handle is being dragged. */
export type ResizeHandle = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw';

/** Active pointer interaction on the canvas. */
export type DragMode = 'move' | ResizeHandle;

/** A snap guide line drawn while dragging, in screen px. */
export interface SnapGuide {
    /** `x` is a vertical line, `y` a horizontal one. */
    axis: 'x' | 'y';
    /** Line position. */
    position: number;
}

/** Closest snap found on one axis. */
export interface SnapHit {
    /** Shift to apply. */
    offset: number;
    /** Line snapped to. */
    target: number;
}

/** Lines a zone can snap to. */
export interface SnapTargets {
    /** Vertical lines (x positions). */
    x: number[];
    /** Horizontal lines (y positions). */
    y: number[];
}

/** Inputs a move or resize needs besides the zone itself. */
export interface DragContext {
    /** The template being edited. */
    template: ScreenTemplate;
    /** Snap distance in screen px. */
    threshold: number;
    /** Whether smart snapping is on. */
    snap: boolean;
    /** Whether grid snapping is on. */
    grid: boolean;
}

/** Result of a move or resize calculation. */
export interface ZoneDragResult {
    /** The zone after the drag. */
    zone: TemplateZone;
    /** Guides the zone snapped to. */
    guides: SnapGuide[];
}

/** A drag in progress on the canvas. */
export interface ActiveDrag {
    /** Move or the dragged handle. */
    mode: DragMode;
    /** Dragged zone at drag start. */
    start: TemplateZone;
    /** Pointer x at drag start, in viewport px. */
    pointerX: number;
    /** Pointer y at drag start, in viewport px. */
    pointerY: number;
    /** Whether the pointer has moved past the drag threshold. */
    hasMoved: boolean;
}

/** Snapshot stored in the undo and redo stacks. */
export interface EditorSnapshot {
    /** The template. */
    template: ScreenTemplate;
    /** The selected zone's id. */
    selectedZoneId: string | null;
}

/** Preview overlay display options. */
export interface PreviewOptions {
    /** Shows zone names and sizes. */
    showLabels: boolean;
    /** Shows animated sample content. */
    showSample: boolean;
    /** Drops the TV frame (edge to edge). */
    hideFrame: boolean;
}

/** How a zone is aligned or stretched on the screen. */
export type ZoneAlignment =
    'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom' | 'fullWidth' | 'fullHeight';

/** An align/stretch button in the zone panel. */
export interface ZoneAlignmentOption {
    /** Alignment applied. */
    alignment: ZoneAlignment;
    /** Sprite icon id. */
    icon: string;
    /** Button label. */
    label: string;
}

/** Zone label text tone, picked for contrast with the zone colour. */
export type LabelTone = 'light' | 'dark';

/** A zone position as canvas percentages. */
export interface PercentRect {
    /** Left edge, % of screen width. */
    left: number;
    /** Top edge, % of screen height. */
    top: number;
    /** Width, % of screen width. */
    width: number;
    /** Height, % of screen height. */
    height: number;
}

/** What a read-only screen render shows inside each zone. */
export type ZoneRenderMode = 'label' | 'labelDims' | 'sample' | 'none';

/** Media file played inside a zone in sample mode. */
export interface ZoneSampleMedia {
    /** File url. */
    url: string;
    /** Whether the file plays as a video or shows as an image. */
    type: 'video' | 'image';
}

/** A zone resolved for read-only rendering. */
export interface ZoneView {
    /** The zone. */
    zone: TemplateZone;
    /** Position as screen percentages. */
    rect: PercentRect;
    /** Label tone. */
    tone: LabelTone;
    /** Whether it previews as a ticker. */
    isTicker: boolean;
    /** Whether it is the full-screen background zone. */
    isBackground: boolean;
}

/** Numeric zone field editable in the zone panel. */
export type ZoneMetric = 'x' | 'y' | 'width' | 'height';

/** A labelled numeric zone field. */
export interface ZoneMetricField {
    /** Field. */
    metric: ZoneMetric;
    /** Short label shown inside the input. */
    label: string;
}

/** A pair of numeric fields under one heading. */
export interface ZoneMetricGroup {
    /** Group heading. */
    label: string;
    /** Fields in the group. */
    fields: ZoneMetricField[];
}

/** Top bar icon button action. */
export type EditorToolAction = 'undo' | 'redo' | 'zoomOut' | 'zoomIn' | 'fit' | 'grid' | 'snap';

/** Top bar icon button. */
export interface EditorTool {
    /** Action run on click. */
    action: EditorToolAction;
    /** Sprite icon id. */
    icon: string;
    /** Button label. */
    label: string;
    /** Test id. */
    testId: string;
}

/** Zone button action in the layer rows, floating toolbar and zone panel. */
export type ZoneAction = 'up' | 'down' | 'front' | 'back' | 'lock' | 'duplicate' | 'delete';

/** Zone action button. */
export interface ZoneActionOption {
    /** Action run on click. */
    action: ZoneAction;
    /** Sprite icon id. */
    icon: string;
    /** Button label. */
    label: string;
    /** Row position where the button is disabled. */
    disableAt?: 'first' | 'last';
    /** Whether the button is styled as destructive. */
    isDanger?: boolean;
}

/** Create dialog copy. */
export type CreateDialogLabels = Readonly<
    Record<'title' | 'hint' | 'blank' | 'cancel' | 'create' | 'close', string>
>;

/** Preview copy. */
export type PreviewLabels = Readonly<
    Record<
        | 'zoneNames'
        | 'sample'
        | 'hideFrame'
        | 'fullscreen'
        | 'exitFullscreen'
        | 'useEdit'
        | 'close'
        | 'previous'
        | 'next'
        | 'fullscreenRefused'
        | 'zoneNamesText'
        | 'sampleText'
        | 'hideFrameText'
        | 'fullscreenText',
        string
    >
>;

/** Editor UI copy. */
export type EditorLabels = Readonly<
    Record<
        | 'back'
        | 'breadcrumb'
        | 'templateName'
        | 'undo'
        | 'redo'
        | 'zoomIn'
        | 'zoomOut'
        | 'fit'
        | 'grid'
        | 'snap'
        | 'preview'
        | 'save'
        | 'layers'
        | 'zonesHeading'
        | 'zonesHint'
        | 'addZone'
        | 'layoutsHeading'
        | 'layoutsHint'
        | 'keyboardShortcuts'
        | 'layersHint'
        | 'layersEmpty'
        | 'bringForward'
        | 'sendBackward'
        | 'bringToFront'
        | 'sendToBack'
        | 'duplicate'
        | 'delete'
        | 'lock'
        | 'unlock'
        | 'mainZone'
        | 'templateSettings'
        | 'description'
        | 'descriptionPlaceholder'
        | 'resolution'
        | 'background'
        | 'settingsTipLabel'
        | 'settingsTip'
        | 'zone'
        | 'name'
        | 'colour'
        | 'alignOnScreen'
        | 'stretch'
        | 'actions'
        | 'leaveTitle'
        | 'leaveMessage'
        | 'leaveConfirm'
        | 'leaveCancel'
        | 'backgroundZone'
        | 'backgroundZoneHint'
        | 'backgroundZoneName'
        | 'overlapWarning'
        | 'overlapDismiss'
        | 'saveOverlapTitle'
        | 'saveOverlapMessage'
        | 'saveOverlapConfirm'
        | 'saveOverlapCancel'
        | 'switchLayoutTitle'
        | 'switchLayoutMessage'
        | 'switchLayoutConfirm'
        | 'switchLayoutCancel'
        | 'savedTitle'
        | 'savedMessage'
        | 'savedConfirm'
        | 'saveError'
        | 'mainZoneRequired'
        | 'zoneNameDuplicate'
        | 'zoneNameTooLong'
        | 'zoneBackgroundTooLong'
        | 'loadError'
        | 'applied'
        | 'snapOn'
        | 'snapOff'
        | 'duplicateZone',
        string
    >
>;

/** Why a template can't be saved, and which zone to fix */
export interface TemplateSaveError {
    /** Message shown to the user */
    message: string;
    /** Zone to select so the user can fix it, or null */
    zoneId: string | null;
}

/** Allowed range of a number, inclusive. */
export interface NumberRange {
    /** Smallest value. */
    min: number;
    /** Largest value. */
    max: number;
}

/** A point on the canvas, in on-screen px. */
export interface CanvasPoint {
    /** Left offset. */
    left: number;
    /** Top offset. */
    top: number;
}

/** Floating toolbar position over the selected zone. */
export interface FloatbarPosition extends CanvasPoint {
    /** Whether the toolbar sits inside the zone instead of above it. */
    below: boolean;
}

/** Preview display toggle button. */
export interface PreviewToggleOption {
    /** Option toggled. */
    option: keyof PreviewOptions;
    /** Sprite icon id. */
    icon: string;
    /** Icon size in px. */
    iconSize: number;
    /** Button text. */
    text: string;
    /** Tooltip with the shortcut. */
    title: string;
    /** Test id. */
    testId: string;
}

/** Preview previous/next button. */
export interface PreviewNavOption {
    /** Templates to move by. */
    step: number;
    /** BEM modifier and test id suffix. */
    modifier: 'prev' | 'next';
    /** Sprite icon id. */
    icon: string;
    /** Button label. */
    label: string;
}
