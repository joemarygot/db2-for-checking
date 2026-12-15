/** Third Party Imports */
import { AutocompleteOption } from '@ntv360/component-pantry';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';

/** Local Imports */
import { ZoneSampleMedia } from '../components/template-editor/template-editor.interfaces';
import {
    HideTemplateActionOption,
    HideTemplateLabels,
    SingleTemplateLabels,
    TemplateCardActionOption,
    TemplatesLabels,
    ZoneSettingGroup,
} from '../interfaces/templates.interfaces';

/** Items in a template card's menu */
export const TEMPLATE_CARD_ACTIONS: TemplateCardActionOption[] = [
    {
        action: 'hide',
        icon: SVG_ICONS.eyeOffGlyph,
        label: 'Hide from Dealers',
        testId: 'templates-card-menu-hide',
    },
    {
        action: 'delete',
        icon: SVG_ICONS.trash,
        label: 'Delete',
        testId: 'templates-card-menu-delete',
        isDanger: true,
    },
];

/** Selector of a card menu's content, where clicks keep the menu open */
export const TEMPLATES_MENU_SELECTOR: string = '.templates-menu';

/** Template list page copy */
export const TEMPLATES_LABELS: TemplatesLabels = {
    menu: 'More actions',
    deleteTitle: 'Confirm to delete!',
    deleteMessage:
        'Are you sure you want to delete this Template? This action cannot be undone and will permanently remove the item from your system.',
    deleteConfirm: 'Delete',
    deleteCancel: 'Cancel',
    deleted: 'Template deleted',
    deleteError: 'Unable to delete the template. Please try again.',
    hidden: 'Template hidden from',
} as const;

/** Hide from Dealers modal copy */
export const HIDE_TEMPLATE_LABELS: HideTemplateLabels = {
    title: 'Hide from Dealers',
    subtitle: 'Picked dealers won’t see this template.',
    template: 'Template',
    dealers: 'Dealers',
    placeholder: 'Search dealers...',
    hiddenFor: 'Hidden for:',
    noneSelected: 'No dealers picked yet.',
} as const;

/** Footer buttons in the Hide from Dealers modal */
export const HIDE_TEMPLATE_ACTIONS: HideTemplateActionOption[] = [
    { action: 'cancel', label: 'Cancel', testId: 'hide-template-cancel' },
    { action: 'confirm', label: 'Hide', testId: 'hide-template-confirm' },
];

/** Placeholder dealers for the Hide from Dealers picker until the API is ready */
export const TEMPLATE_DUMMY_DEALERS: AutocompleteOption[] = [
    { value: 'dealer-1', label: 'Acme Media Group' },
    { value: 'dealer-2', label: 'BrightSign Partners' },
    { value: 'dealer-3', label: 'Coastal Displays' },
    { value: 'dealer-4', label: 'Digital Edge Signage' },
    { value: 'dealer-5', label: 'Evergreen Screens' },
    { value: 'dealer-6', label: 'Frontier AV Solutions' },
    { value: 'dealer-7', label: 'Great Lakes Digital' },
    { value: 'dealer-8', label: 'Horizon Retail Media' },
    { value: 'dealer-9', label: 'Metro Screen Network' },
    { value: 'dealer-10', label: 'Summit Visual Systems' },
];

/** How long template list toasts stay, in ms */
export const TEMPLATES_TOAST_DURATION: number = 3000;

/** Page size for the templates request; the API's default of 10 would cut the list short. */
export const TEMPLATES_PAGE_LIMIT: number = 100;

/** Sample image shown in every zone of a hovered template card */
export const TEMPLATES_HOVER_SAMPLES: ZoneSampleMedia[] = [
    { url: 'screen-template.png', type: 'image' },
];

/** Placeholder cards shown while templates load. */
export const TEMPLATES_SKELETON_COUNT: number[] = [1, 2, 3, 4, 5, 6, 7, 8];

/** Template canvas width, in px, when the template doesn't set one (pantry default). */
export const TEMPLATE_DEFAULT_CANVAS_WIDTH: number = 1920;

/** Template canvas height, in px, when the template doesn't set one (pantry default). */
export const TEMPLATE_DEFAULT_CANVAS_HEIGHT: number = 1080;

/** Zone colour shown when the API sends none. */
export const TEMPLATE_ZONE_DEFAULT_BACKGROUND: string = '#FFFFFF';

/** Breadcrumb shown while the template loads. */
export const SINGLE_TEMPLATE_LOADING_BREADCRUMB: string = 'Fetching...';

/** Zone list placeholders shown while the template loads. */
export const SINGLE_TEMPLATE_ZONE_SKELETONS: number[] = [1, 2, 3, 4];

/** Templates list route. */
export const TEMPLATES_ROUTE: string = '/templates';

/** Create Template editor route. */
export const TEMPLATES_CREATE_ROUTE: string = '/templates/create';

/** Dimension and position groups in the single template zone settings */
export const SINGLE_TEMPLATE_ZONE_GROUPS: ZoneSettingGroup[] = [
    {
        label: 'Position and size (px)',
        testId: 'single-template-settings-position-size',
        fields: [
            { axis: 'X', key: 'xPos' },
            { axis: 'Y', key: 'yPos' },
            { axis: 'W', key: 'width' },
            { axis: 'H', key: 'height' },
        ],
    },
];

/** Canvas background when the template doesn't set one */
export const TEMPLATE_DEFAULT_CANVAS_BACKGROUND: string = '#FFFFFF';

/** Single template page copy */
export const SINGLE_TEMPLATE_LABELS: SingleTemplateLabels = {
    templateName: 'Template Name',
    description: 'Description',
    zones: 'Zones',
    zonesHint: 'Top of the list shows in front on the TV.',
    noZones: 'No zones.',
    loadError: 'Unable to load template.',
    main: 'Main',
    templateSettings: 'Template settings',
    resolution: 'Resolution',
    background: 'Background colour',
    tip: 'Tip: click a zone on the TV or in the list to see its details.',
    zoneName: 'Zone name',
    mainZone: 'Main Zone',
    colour: 'Colour',
    clearSelection: 'Template settings',
    hideHeading: 'Hide from Dealers',
    hideHint: 'Picked dealers won’t see this template.',
    visibleToAll: 'Visible to all dealers',
    hideEmpty: 'No dealers are hidden from this template yet.',
    searchDealers: 'Search dealers...',
    showing: 'Showing',
    dealers: 'dealers',
    noDealerMatch: 'No dealers match your search.',
    selected: 'selected',
    clearAll: 'Clear all',
    apply: 'Apply',
    remove: 'Remove',
} as const;
