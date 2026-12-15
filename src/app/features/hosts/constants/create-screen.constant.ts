/** Core Imports */
import { ApiTemplateZone } from '@core';

/** Name of the zone that spans the whole screen and is drawn behind the others. */
export const BACKGROUND_ZONE_NAME = 'Background';

/** Width of the canvas template zones are positioned on, in pixels. */
export const TEMPLATE_CANVAS_WIDTH = 1920;

/** Height of the canvas template zones are positioned on, in pixels. */
export const TEMPLATE_CANVAS_HEIGHT = 1080;

/** A template zone positioned as percentages of the screen, for the card preview. */
export interface TemplatePreviewZone {
    /** Zone name printed on the zone. */
    name: string;
    /** Left edge, as a percentage of the screen width. */
    left: number;
    /** Top edge, as a percentage of the screen height. */
    top: number;
    /** Width, as a percentage of the screen width. */
    width: number;
    /** Height, as a percentage of the screen height. */
    height: number;
    /** Index into the preview palette. */
    tone: number;
}

/**
 * A selectable layout template shown in the Step 2 "Choose a template" grid,
 * mapped from the templates endpoint (`TemplatesService.getAll`).
 */
export interface ScreenTemplateOption {
    /** Stable template id persisted into the screen draft. */
    id: string;
    /** Display name shown under the template card. */
    name: string;
    /** Raw positioned zones (order-sorted) — persisted into the screen draft. */
    zones: ApiTemplateZone[];
    /** The zones drawn on the card preview, without the full-screen background. */
    previewZones: TemplatePreviewZone[];
}

/**
 * Converts template zones into the percentage-positioned zones drawn on a card preview.
 *
 * @param zones - The template's order-sorted zones.
 * @returns The zones to draw, leaving out the background zone.
 */
export function toPreviewZones(zones: ApiTemplateZone[]): TemplatePreviewZone[] {
    return zones
        .filter((zone) => zone.name !== BACKGROUND_ZONE_NAME)
        .map((zone, index) => ({
            name: zone.name,
            left: (zone.xPos / TEMPLATE_CANVAS_WIDTH) * 100,
            top: (zone.yPos / TEMPLATE_CANVAS_HEIGHT) * 100,
            width: (zone.width / TEMPLATE_CANVAS_WIDTH) * 100,
            height: (zone.height / TEMPLATE_CANVAS_HEIGHT) * 100,
            tone: index,
        }));
}
