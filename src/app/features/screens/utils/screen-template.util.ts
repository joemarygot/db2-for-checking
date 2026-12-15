/** Third Party Imports */
import { SCREEN_TEMPLATE_DEFAULT_CANVAS, ScreenTemplateDefinition } from '@ntv360/component-pantry';

/** Core Imports */
import { ApiTemplate } from '@core';

/** Local Imports */
import { CREATE_SCREEN_ALLOWED_TEMPLATES } from '../constants/create-screen.constants';

/**
 * Keeps only the templates a template picker offers, in the allow-list's order.
 *
 * @param templates - The raw templates.
 * @returns The allowed templates, matched by name regardless of case. When the API holds several
 * records under one name, only the oldest is kept.
 */
export function filterAllowedTemplates(templates: ApiTemplate[]): ApiTemplate[] {
    const allowed = CREATE_SCREEN_ALLOWED_TEMPLATES.map((name) => name.toLowerCase());
    const key = (template: ApiTemplate): string => template.name.trim().toLowerCase();
    const oldestByName = new Map<string, ApiTemplate>();
    for (const template of templates) {
        const current = oldestByName.get(key(template));
        const isOlder = !current || template.createdAt < current.createdAt;
        if (allowed.includes(key(template)) && isOlder) oldestByName.set(key(template), template);
    }
    return [...oldestByName.values()].sort(
        (a, b) => allowed.indexOf(key(a)) - allowed.indexOf(key(b)),
    );
}

/**
 * Puts a screen's own template among the offered ones, replacing a same-named record or leading the list.
 * @param offered - Templates the picker offers, from `filterAllowedTemplates`
 * @param all - Every template the API returned
 * @param currentId - Id of the screen's template, if any
 * @returns The offered templates, including the current one when the API returned it
 */
export function includeCurrentTemplate(
    offered: ApiTemplate[],
    all: ApiTemplate[],
    currentId: string | null | undefined,
): ApiTemplate[] {
    const current = all.find((template) => template.templateId === currentId);
    if (!current || offered.some((template) => template.templateId === currentId)) return offered;

    const key = (template: ApiTemplate): string => template.name.trim().toLowerCase();
    const index = offered.findIndex((template) => key(template) === key(current));
    if (index === -1) return [current, ...offered];
    return offered.map((template, i) => (i === index ? current : template));
}

/**
 * Maps a raw API template to the pantry definition the template picker and screen preview draw.
 * @param template - The raw template
 * @returns The definition with order-sorted zones, described by the template or else its zone names, on a canvas grown past 1920x1080 to fit
 */
export function toScreenTemplateDefinition(template: ApiTemplate): ScreenTemplateDefinition {
    const zones = [...(template.zones ?? [])].sort((a, b) => a.order - b.order);
    const zoneNames = zones.map((zone) => zone.name);
    const zoneList =
        zoneNames.length > 1
            ? `${zoneNames.slice(0, -1).join(', ')} and ${zoneNames.at(-1)}`
            : (zoneNames[0] ?? '');
    const canvasWidth = Math.max(
        SCREEN_TEMPLATE_DEFAULT_CANVAS.width,
        ...zones.map((zone) => zone.xPos + zone.width),
    );
    const canvasHeight = Math.max(
        SCREEN_TEMPLATE_DEFAULT_CANVAS.height,
        ...zones.map((zone) => zone.yPos + zone.height),
    );

    return {
        id: template.templateId,
        name: template.name,
        description:
            template.description?.trim() ||
            (zoneNames.length
                ? `${zoneNames.length} ${zoneNames.length === 1 ? 'zone' : 'zones'}: ${zoneList}`
                : 'No zones'),
        canvasWidth,
        canvasHeight,
        zones: zones.map((zone) => ({
            id: zone.templateZoneId,
            name: zone.name,
            backgroundColor: zone.background ?? '',
            xPos: zone.xPos,
            yPos: zone.yPos,
            width: zone.width,
            height: zone.height,
            zIndex: zone.order,
            containerWidth: canvasWidth,
            containerHeight: canvasHeight,
        })),
    };
}
