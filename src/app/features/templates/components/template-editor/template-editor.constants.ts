/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';

/** Local Imports */
import {
    AspectPresetOption,
    CreateDialogLabels,
    EditorLabels,
    EditorTool,
    NumberRange,
    PreviewLabels,
    PreviewNavOption,
    PreviewToggleOption,
    ResizeHandle,
    ScreenSize,
    ZoneActionOption,
    ZoneAlignmentOption,
    ZoneMetricGroup,
    ZoneSampleMedia,
} from './template-editor.interfaces';

/** Smallest zone width or height, in screen px. */
export const ZONE_MIN_SIZE: number = 20;

/** On-screen px within which a dragged edge snaps (divide by scale for screen px). */
export const SNAP_THRESHOLD_PX: number = 8;

/** On-screen px a pointer must move before a press becomes a drag. */
export const DRAG_THRESHOLD_PX: number = 2;

/** Grid step = longest screen side / this, rounded to the nearest 10. */
export const GRID_DIVISIONS: number = 48;

/** Smallest grid step, in screen px. */
export const GRID_MIN_SIZE: number = 10;

/** Arrow-key nudge, in screen px. */
export const NUDGE_STEP: number = 1;

/** Shift + arrow-key nudge, in screen px. */
export const NUDGE_STEP_LARGE: number = 10;

/** Arrow keys and the direction they nudge. */
export const NUDGE_KEYS: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
};

/** Smallest zoom. */
export const ZOOM_MIN: number = 0.25;

/** Largest zoom. */
export const ZOOM_MAX: number = 4;

/** Zoom multiplier per zoom in/out click. */
export const ZOOM_STEP: number = 1.2;

/** Canvas padding inside the workspace when fitted, in px. */
export const CANVAS_FIT_PADDING: number = 12;

/** On-screen px the floating toolbar needs above a zone; less and it sits inside the zone. */
export const FLOATBAR_SPACE: number = 44;

/** Most snapshots the undo history keeps. */
export const HISTORY_LIMIT: number = 80;

/** New zone size as a share of the screen width and height. */
export const NEW_ZONE_RATIO: number = 0.4;

/** Offset between consecutive new zones, as a share of the screen width. */
export const NEW_ZONE_OFFSET_RATIO: number = 0.02;

/** New zones cycle their offset after this many. */
export const NEW_ZONE_OFFSET_CYCLE: number = 5;

/** How many of the swatches new zones cycle through. */
export const NEW_ZONE_COLOR_COUNT: number = 6;

/** Offset of a duplicated zone, in screen px. */
export const DUPLICATE_OFFSET: number = 40;

/** Suffix added to a duplicated zone's name, then numbered: `-copy`, `-copy(1)`, ... */
export const DUPLICATE_SUFFIX: string = '-copy';

/** Name prefix of added zones, followed by their number. */
export const NEW_ZONE_NAME_PREFIX: string = 'Zone';

/** Longest zone name the API accepts */
export const ZONE_NAME_MAX_LENGTH: number = 100;

/** Longest zone background colour the API accepts */
export const ZONE_BACKGROUND_MAX_LENGTH: number = 20;

/** Size of a blank template. */
export const BLANK_TEMPLATE_SIZE: ScreenSize = { width: 1920, height: 1080 };

/** Background colour of a blank template (user data). */
export const BLANK_TEMPLATE_BACKGROUND: string = '#FFFFFF';

/** Name of a new template. */
export const NEW_TEMPLATE_NAME: string = 'Untitled template';

/** Default fill of a new background zone */
export const BACKGROUND_ZONE_COLOR: string = '#5A5A5A';

/** Template metadata key marking that the back-most zone is the background zone */
export const BACKGROUND_ZONE_META_KEY: string = 'backgroundZone';

/** Aspect ratio presets offered in Template settings */
export const ASPECT_PRESETS: AspectPresetOption[] = [
    {
        label: '16:9',
        size: { width: 1920, height: 1080 },
        isPortrait: false,
        testId: 'props-aspect-16-9',
    },
    {
        label: '9:16',
        size: { width: 1080, height: 1920 },
        isPortrait: true,
        testId: 'props-aspect-9-16',
    },
];

/** Allowed screen resolution range, in px. */
export const RESOLUTION_LIMITS: NumberRange = { min: 100, max: 7680 };

/** Preview controls hide after this long without pointer movement, in ms. */
export const PREVIEW_IDLE_MS: number = 2600;

/** Zones at least this many times wider than tall preview as a scrolling ticker. */
export const TICKER_RATIO: number = 5;

/** Zone colours brighter than this relative luminance get dark labels. */
export const LABEL_LUMINANCE_THRESHOLD: number = 0.45;

/** How long editor toasts stay, in ms. */
export const EDITOR_TOAST_DURATION: number = 1800;

/** Zone and background swatches (user-selectable data values). */
export const ZONE_SWATCHES: string[] = [
    '#2E4482',
    '#4F6FC0',
    '#8BA4E8',
    '#B8CCF5',
    '#3A4256',
    '#0E1530',
    '#C8102E',
    '#F15A24',
    '#F5A524',
    '#1F9D7A',
    '#7C4DDB',
    '#FFFFFF',
];

/** Valid `#RRGGBB` colour. */
export const HEX_COLOR_PATTERN: RegExp = /^#[0-9a-f]{6}$/i;

/** Resize handles, clockwise from top-left. */
export const RESIZE_HANDLES: ResizeHandle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

/** Each handle's position along the zone, as width and height fractions. */
export const HANDLE_POSITIONS: Record<ResizeHandle, [number, number]> = {
    nw: [0, 0],
    n: [0.5, 0],
    ne: [1, 0],
    e: [1, 0.5],
    se: [1, 1],
    s: [0.5, 1],
    sw: [0, 1],
    w: [0, 0.5],
};

/** Align-on-screen buttons. */
export const ZONE_ALIGN_OPTIONS: ZoneAlignmentOption[] = [
    { alignment: 'left', icon: 'align-left', label: 'Align left' },
    { alignment: 'center', icon: 'align-center', label: 'Centre horizontally' },
    { alignment: 'right', icon: 'align-right', label: 'Align right' },
    { alignment: 'top', icon: 'align-top', label: 'Align top' },
    { alignment: 'middle', icon: 'align-middle', label: 'Centre vertically' },
    { alignment: 'bottom', icon: 'align-bottom', label: 'Align bottom' },
];

/** Stretch buttons. */
export const ZONE_STRETCH_OPTIONS: ZoneAlignmentOption[] = [
    { alignment: 'fullWidth', icon: 'fill-width', label: 'Full width' },
    { alignment: 'fullHeight', icon: 'fill-height', label: 'Full height' },
];

/** Position and size fields in the zone panel. */
export const ZONE_METRIC_GROUPS: ZoneMetricGroup[] = [
    {
        label: 'Position and size (px)',
        fields: [
            { metric: 'x', label: 'X' },
            { metric: 'y', label: 'Y' },
            { metric: 'width', label: 'W' },
            { metric: 'height', label: 'H' },
        ],
    },
];

/** Shortcut hints in the Design tab. */
export const EDITOR_SHORTCUT_HINTS: string[][] = [
    ['Drag', 'move'],
    ['Handles', 'resize'],
    ['Arrows', 'nudge'],
    ['Ctrl+C', 'copy'],
    ['Ctrl+V', 'paste'],
    ['Ctrl+D', 'duplicate'],
    ['Del', 'remove'],
];

/** TV frame thickness in the preview, in px. */
export const PREVIEW_FRAME_PX: number = 8;

/** Short public sample clips played in the preview's sample-content mode, one per zone in turn */
export const PREVIEW_SAMPLE_VIDEOS: readonly string[] = [
    'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
    'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
    'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4',
    'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4',
    'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4',
];

/** Stock clips played in sample mode when no real media is given. */
export const PREVIEW_SAMPLE_MEDIA: readonly ZoneSampleMedia[] = PREVIEW_SAMPLE_VIDEOS.map(
    (url) => ({ url, type: 'video' }),
);

/** Create dialog copy. */
export const CREATE_DIALOG_LABELS: CreateDialogLabels = {
    title: 'Create a template',
    hint: 'Copy the zones from an existing template, or start from scratch.',
    blank: 'Blank',
    cancel: 'Cancel',
    create: 'Create & open Editor',
    close: 'Close',
} as const;

/** Preview copy. */
export const PREVIEW_LABELS: PreviewLabels = {
    zoneNames: 'Zone names (L)',
    sample: 'Sample content (S)',
    hideFrame: 'Edge-to-edge (I)',
    fullscreen: 'Browser full screen (F)',
    exitFullscreen: 'Exit full screen',
    useEdit: 'Use / edit',
    close: 'Close preview (Esc)',
    zoneNamesText: 'Zone names',
    sampleText: 'Sample content',
    hideFrameText: 'Hide frame',
    fullscreenText: 'Full screen',
    previous: 'Previous template',
    next: 'Next template',
    fullscreenRefused: 'Full screen isn’t allowed here — showing edge-to-edge instead',
} as const;

/** UI copy. */
export const EDITOR_LABELS: EditorLabels = {
    back: 'Templates',
    breadcrumb: 'Create Template',
    templateName: 'Template Name',
    undo: 'Undo (Ctrl+Z)',
    redo: 'Redo (Ctrl+Shift+Z)',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    fit: 'Fit to screen',
    grid: 'Show grid',
    snap: 'Smart snapping',
    preview: 'Preview',
    save: 'Save',
    layers: 'Layers',
    zonesHeading: 'Zones',
    zonesHint: 'Each zone is an area of the TV that plays its own content.',
    addZone: 'Add a zone',
    layoutsHeading: 'Layouts',
    layoutsHint: 'Click a template to replace the zones. Unsaved changes ask for confirmation.',
    keyboardShortcuts: 'Keyboard shortcuts',
    layersHint: 'Top of the list shows in front on the TV.',
    layersEmpty: 'No zones yet',
    bringForward: 'Bring forward',
    sendBackward: 'Send backward',
    bringToFront: 'Bring to front',
    sendToBack: 'Send to back',
    duplicate: 'Duplicate (Ctrl+D)',
    duplicateZone: 'Duplicate',
    delete: 'Delete',
    lock: 'Lock',
    unlock: 'Unlock',
    mainZone: 'Set as the Main Zone',
    templateSettings: 'Template settings',
    description: 'Description',
    descriptionPlaceholder: 'Describe your template…',
    resolution: 'Resolution',
    background: 'Background colour',
    settingsTipLabel: 'Tip :',
    settingsTip: 'Click a zone on the TV to edit it, or drag on its edges to resize.',
    zone: 'Zone',
    name: 'Zone name',
    colour: 'Colour',
    alignOnScreen: 'Align on screen',
    stretch: 'Stretch',
    actions: 'Actions',
    leaveTitle: 'Leave without saving?',
    leaveMessage: 'Your changes to this template will be lost.',
    leaveConfirm: 'Discard changes',
    leaveCancel: 'Cancel',
    backgroundZone: 'Add background zone',
    backgroundZoneHint:
        'A full-screen zone behind everything else. It is the only zone allowed to overlap others.',
    backgroundZoneName: 'Background',
    overlapWarning: 'These zones overlap:',
    overlapDismiss: 'Dismiss',
    saveOverlapTitle: 'Zones overlap',
    saveOverlapMessage:
        'Some zones overlap each other, so part of their content will be hidden on the TV. Only the background zone should overlap other zones. Save anyway?',
    saveOverlapConfirm: 'Save anyway',
    saveOverlapCancel: 'Keep editing',
    switchLayoutTitle: 'Switch layout?',
    switchLayoutMessage:
        'Your unsaved changes will be replaced by this layout. You can still undo it afterwards.',
    switchLayoutConfirm: 'Switch layout',
    switchLayoutCancel: 'Cancel',
    savedTitle: 'Template Created',
    savedMessage: 'Template has been successfully created.',
    savedConfirm: 'Ok',
    saveError: 'Unable to save the template. Please try again.',
    mainZoneRequired: 'Set one zone as the Main Zone before saving.',
    zoneNameDuplicate: 'Zone names must be unique. Rename',
    zoneNameTooLong: `Zone names can be at most ${ZONE_NAME_MAX_LENGTH} characters. Shorten`,
    zoneBackgroundTooLong: 'Zone colour is too long. Pick a new colour for',
    loadError: 'Unable to load the starting template. Starting blank.',
    applied: 'Applied',
    snapOn: 'Smart snapping on',
    snapOff: 'Smart snapping off',
} as const;

/** Top bar icon buttons, in separator-divided groups. */
export const EDITOR_TOOL_GROUPS: EditorTool[][] = [
    [
        { action: 'undo', icon: SVG_ICONS.undo, label: EDITOR_LABELS.undo, testId: 'editor-undo' },
        { action: 'redo', icon: SVG_ICONS.redo, label: EDITOR_LABELS.redo, testId: 'editor-redo' },
    ],
    [
        {
            action: 'zoomOut',
            icon: SVG_ICONS.minus,
            label: EDITOR_LABELS.zoomOut,
            testId: 'editor-zoom-out',
        },
        {
            action: 'zoomIn',
            icon: SVG_ICONS.plus,
            label: EDITOR_LABELS.zoomIn,
            testId: 'editor-zoom-in',
        },
        {
            action: 'fit',
            icon: SVG_ICONS.editorFit,
            label: EDITOR_LABELS.fit,
            testId: 'editor-fit',
        },
    ],
    [
        {
            action: 'grid',
            icon: SVG_ICONS.editorGrid,
            label: EDITOR_LABELS.grid,
            testId: 'editor-grid',
        },
        {
            action: 'snap',
            icon: SVG_ICONS.editorMagnet,
            label: EDITOR_LABELS.snap,
            testId: 'editor-snap',
        },
    ],
];

/** Layer row buttons. */
export const LAYER_ACTIONS: ZoneActionOption[] = [
    {
        action: 'up',
        icon: SVG_ICONS.chevronUp,
        label: EDITOR_LABELS.bringForward,
        disableAt: 'first',
    },
    {
        action: 'down',
        icon: SVG_ICONS.chevronDown,
        label: EDITOR_LABELS.sendBackward,
        disableAt: 'last',
    },
    { action: 'lock', icon: SVG_ICONS.lockOpen, label: EDITOR_LABELS.lock },
    { action: 'duplicate', icon: SVG_ICONS.copy, label: EDITOR_LABELS.duplicate },
    { action: 'delete', icon: SVG_ICONS.trash, label: EDITOR_LABELS.delete, isDanger: true },
];

/** Floating toolbar buttons over the selected zone. */
export const FLOATBAR_ACTIONS: ZoneActionOption[] = [
    { action: 'duplicate', icon: SVG_ICONS.copy, label: EDITOR_LABELS.duplicate },
    { action: 'front', icon: SVG_ICONS.bringFront, label: EDITOR_LABELS.bringToFront },
    { action: 'back', icon: SVG_ICONS.sendBack, label: EDITOR_LABELS.sendToBack },
    { action: 'lock', icon: SVG_ICONS.lockOpen, label: EDITOR_LABELS.lock },
    { action: 'delete', icon: SVG_ICONS.trash, label: EDITOR_LABELS.delete, isDanger: true },
];

/** Zone panel action buttons. */
export const ZONE_PANEL_ACTIONS: ZoneActionOption[] = [
    { action: 'lock', icon: SVG_ICONS.lockOpen, label: EDITOR_LABELS.lock },
    { action: 'duplicate', icon: SVG_ICONS.copy, label: EDITOR_LABELS.duplicateZone },
    { action: 'delete', icon: SVG_ICONS.trash, label: EDITOR_LABELS.delete, isDanger: true },
];

/** Preview display toggle buttons. */
export const PREVIEW_TOGGLES: PreviewToggleOption[] = [
    {
        option: 'showLabels',
        icon: SVG_ICONS.tag,
        iconSize: 15,
        text: PREVIEW_LABELS.zoneNamesText,
        title: PREVIEW_LABELS.zoneNames,
        testId: 'template-preview-labels',
    },
    {
        option: 'showSample',
        icon: SVG_ICONS.play,
        iconSize: 13,
        text: PREVIEW_LABELS.sampleText,
        title: PREVIEW_LABELS.sample,
        testId: 'template-preview-sample',
    },
    {
        option: 'hideFrame',
        icon: SVG_ICONS.tv,
        iconSize: 15,
        text: PREVIEW_LABELS.hideFrameText,
        title: PREVIEW_LABELS.hideFrame,
        testId: 'template-preview-frame',
    },
];

/** Preview previous and next buttons. */
export const PREVIEW_NAV: PreviewNavOption[] = [
    { step: -1, modifier: 'prev', icon: SVG_ICONS.chevronLeft, label: PREVIEW_LABELS.previous },
    { step: 1, modifier: 'next', icon: SVG_ICONS.chevronRight, label: PREVIEW_LABELS.next },
];
