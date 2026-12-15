/** Third Party Imports */
import { ScreenTemplateDefinition } from '@ntv360/component-pantry';

/** Local Imports */
import { ScreenTemplate } from '../components/template-editor/template-editor.interfaces';

/** Template card data: the pantry layout definition plus how many screens use it. */
export interface UITemplate extends ScreenTemplateDefinition {
    /** Number of screens using the template. */
    screenCount: number;
    /** Why the template can't be deleted, or null when it can */
    deleteBlockedReason: string | null;
    /** The template in the editor model, drawn with sample media on hover */
    screen: ScreenTemplate;
}

/** Action in a template card's menu */
export type TemplateCardAction = 'hide' | 'delete';

/** An item in a template card's menu */
export interface TemplateCardActionOption {
    /** Action run on click */
    action: TemplateCardAction;
    /** Sprite icon id */
    icon: string;
    /** Item label */
    label: string;
    /** Test id */
    testId: string;
    /** Whether the item is styled as destructive */
    isDanger?: boolean;
}

/** Template list page copy */
export type TemplatesLabels = Readonly<
    Record<
        | 'menu'
        | 'deleteTitle'
        | 'deleteMessage'
        | 'deleteConfirm'
        | 'deleteCancel'
        | 'deleted'
        | 'deleteError'
        | 'hidden',
        string
    >
>;

/** Hide from Dealers modal copy */
export type HideTemplateLabels = Readonly<
    Record<
        | 'title'
        | 'subtitle'
        | 'template'
        | 'dealers'
        | 'placeholder'
        | 'hiddenFor'
        | 'noneSelected',
        string
    >
>;

/** Action in the Hide from Dealers modal footer */
export type HideTemplateAction = 'cancel' | 'confirm';

/** A button in the Hide from Dealers modal footer */
export interface HideTemplateActionOption {
    /** Action run on click */
    action: HideTemplateAction;
    /** Button label */
    label: string;
    /** Test id */
    testId: string;
}

/** A zone as the Single Template page shows it. */
export interface UITemplateZone {
    /** Zone id. */
    id: string;
    /** Zone name. */
    name: string;
    /** Zone background colour. */
    background: string;
    /** Whether this is the template's main zone. */
    isMainZone: boolean;
    /** Left offset in canvas px. */
    xPos: number;
    /** Top offset in canvas px. */
    yPos: number;
    /** Width in canvas px. */
    width: number;
    /** Height in canvas px. */
    height: number;
    /** Stacking order. */
    order: number;
    /** Left edge as a percentage of the canvas width. */
    left: number;
    /** Top edge as a percentage of the canvas height. */
    top: number;
    /** Width as a percentage of the canvas width. */
    widthPercent: number;
    /** Height as a percentage of the canvas height. */
    heightPercent: number;
}

/** The Single Template page's view of a template. */
export interface UISingleTemplate {
    /** Template id. */
    id: string;
    /** Template name. */
    name: string;
    /** Template description. */
    description: string;
    /** Canvas width in px. */
    canvasWidth: number;
    /** Canvas height in px. */
    canvasHeight: number;
    /** Canvas background colour. */
    backgroundColor: string;
    /** Zones in stacking order. */
    zones: UITemplateZone[];
}

/** A read-only number in the single template zone settings. */
export interface ZoneSettingField {
    /** Axis label. */
    axis: string;
    /** Zone value shown. */
    key: 'width' | 'height' | 'xPos' | 'yPos';
}

/** A labelled pair of numbers in the single template zone settings. */
export interface ZoneSettingGroup {
    /** Chip text. */
    label: string;
    /** Test id. */
    testId: string;
    /** Values in the group. */
    fields: ZoneSettingField[];
}

/** A dealer row in the Hide from Dealers search list */
export interface DealerPickerOption {
    /** Dealer id. */
    id: string;
    /** Dealer name. */
    name: string;
    /** Whether the template is hidden from the dealer. */
    isOn: boolean;
}

/** A dealer the template is hidden from */
export interface HiddenDealer {
    /** Dealer id. */
    id: string;
    /** Dealer name. */
    name: string;
}

/** Single template page copy */
export type SingleTemplateLabels = Readonly<
    Record<
        | 'templateName'
        | 'description'
        | 'zones'
        | 'zonesHint'
        | 'noZones'
        | 'loadError'
        | 'main'
        | 'templateSettings'
        | 'resolution'
        | 'background'
        | 'tip'
        | 'zoneName'
        | 'mainZone'
        | 'colour'
        | 'clearSelection'
        | 'hideHeading'
        | 'hideHint'
        | 'visibleToAll'
        | 'hideEmpty'
        | 'searchDealers'
        | 'showing'
        | 'dealers'
        | 'noDealerMatch'
        | 'selected'
        | 'clearAll'
        | 'apply'
        | 'remove',
        string
    >
>;
