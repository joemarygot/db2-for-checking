/** Core Imports */
import { ApiTemplate, ApiTemplateMetadata, CreateTemplateDto } from '@core';

/** Local Imports */
import {
    BACKGROUND_ZONE_COLOR,
    BACKGROUND_ZONE_META_KEY,
    BLANK_TEMPLATE_BACKGROUND,
    BLANK_TEMPLATE_SIZE,
    DUPLICATE_OFFSET,
    DUPLICATE_SUFFIX,
    EDITOR_LABELS,
    GRID_DIVISIONS,
    GRID_MIN_SIZE,
    LABEL_LUMINANCE_THRESHOLD,
    NEW_TEMPLATE_NAME,
    NEW_ZONE_COLOR_COUNT,
    NEW_ZONE_NAME_PREFIX,
    NEW_ZONE_OFFSET_CYCLE,
    NEW_ZONE_OFFSET_RATIO,
    NEW_ZONE_RATIO,
    TICKER_RATIO,
    ZONE_BACKGROUND_MAX_LENGTH,
    ZONE_MIN_SIZE,
    ZONE_NAME_MAX_LENGTH,
    ZONE_SWATCHES,
} from './template-editor.constants';
import {
    DragContext,
    LabelTone,
    PercentRect,
    ResizeHandle,
    ScreenSize,
    ScreenTemplate,
    SnapGuide,
    SnapHit,
    SnapTargets,
    TemplateSaveError,
    TemplateZone,
    ZoneAlignment,
    ZoneDragResult,
    ZoneOverlap,
} from './template-editor.interfaces';

/**
 * Restricts a value to a range.
 *
 * @param value - The value.
 * @param min - The lower bound.
 * @param max - The upper bound.
 * @returns The clamped value.
 */
export function clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max);
}

/**
 * Canvas scale: fits the screen in the available space, times the zoom.
 *
 * @param screenW - Screen width in px.
 * @param screenH - Screen height in px.
 * @param availW - Available width in px.
 * @param availH - Available height in px.
 * @param zoom - Zoom factor.
 * @returns On-screen px per screen px.
 */
export function fitScale(
    screenW: number,
    screenH: number,
    availW: number,
    availH: number,
    zoom: number,
): number {
    return Math.max(0.02, Math.min(availW / screenW, availH / screenH)) * zoom;
}

/**
 * Grid step for a screen.
 *
 * @param w - Screen width in px.
 * @param h - Screen height in px.
 * @returns Step in screen px.
 */
export function gridSize(w: number, h: number): number {
    return Math.max(GRID_MIN_SIZE, Math.round(Math.max(w, h) / GRID_DIVISIONS / 10) * 10);
}

/**
 * Lines a zone can snap to: the screen edges and centre plus every other zone's edges and centre.
 *
 * @param template - The template.
 * @param excludeId - The dragged zone, left out.
 * @returns Snap lines per axis.
 */
export function snapTargets(template: ScreenTemplate, excludeId: string): SnapTargets {
    const x = [0, template.width / 2, template.width];
    const y = [0, template.height / 2, template.height];
    for (const zone of template.zones) {
        if (zone.id === excludeId) continue;
        x.push(zone.x, zone.x + zone.width / 2, zone.x + zone.width);
        y.push(zone.y, zone.y + zone.height / 2, zone.y + zone.height);
    }
    return { x, y };
}

/**
 * Closest snap line within the threshold for any of the given edges.
 *
 * @param values - Edge positions of the dragged zone.
 * @param targets - Snap lines.
 * @param threshold - Largest distance that snaps.
 * @returns The snap, or null when nothing is close enough.
 */
export function nearestSnap(
    values: number[],
    targets: number[],
    threshold: number,
): SnapHit | null {
    let best: SnapHit | null = null;
    for (const value of values) {
        for (const target of targets) {
            const offset = target - value;
            if (Math.abs(offset) < threshold && (!best || Math.abs(offset) < Math.abs(best.offset)))
                best = { offset, target };
        }
    }
    return best;
}

/**
 * Moves a zone: smart snap to edges and centres, else grid snap, then keeps it on screen.
 *
 * @param start - The zone at drag start.
 * @param dx - Horizontal drag in screen px.
 * @param dy - Vertical drag in screen px.
 * @param ctx - Template, threshold and snap toggles.
 * @returns The moved zone and its guides.
 */
export function moveZone(
    start: TemplateZone,
    dx: number,
    dy: number,
    ctx: DragContext,
): ZoneDragResult {
    const { template } = ctx;
    let x = start.x + dx;
    let y = start.y + dy;
    const guides: SnapGuide[] = [];

    if (ctx.snap) {
        const targets = snapTargets(template, start.id);
        const step = gridSize(template.width, template.height);
        const hitX = nearestSnap(
            [x, x + start.width / 2, x + start.width],
            targets.x,
            ctx.threshold,
        );
        const hitY = nearestSnap(
            [y, y + start.height / 2, y + start.height],
            targets.y,
            ctx.threshold,
        );
        if (hitX) {
            x += hitX.offset;
            guides.push({ axis: 'x', position: hitX.target });
        } else if (ctx.grid) x = Math.round(x / step) * step;
        if (hitY) {
            y += hitY.offset;
            guides.push({ axis: 'y', position: hitY.target });
        } else if (ctx.grid) y = Math.round(y / step) * step;
    }

    return {
        zone: {
            ...start,
            x: Math.round(clamp(x, 0, template.width - start.width)),
            y: Math.round(clamp(y, 0, template.height - start.height)),
        },
        guides,
    };
}

/**
 * Resizes a zone from a handle, snapping edges and keeping it on screen and above minimum size.
 *
 * @param start - The zone at drag start.
 * @param handle - The dragged handle.
 * @param dx - Horizontal drag in screen px.
 * @param dy - Vertical drag in screen px.
 * @param keepRatio - Whether a corner drag keeps the aspect ratio.
 * @param ctx - Template, threshold and snap toggles.
 * @returns The resized zone and its guides.
 */
export function resizeZone(
    start: TemplateZone,
    handle: ResizeHandle,
    dx: number,
    dy: number,
    keepRatio: boolean,
    ctx: DragContext,
): ZoneDragResult {
    const { template } = ctx;
    const west = handle.includes('w');
    const east = handle.includes('e');
    const north = handle.includes('n');
    const south = handle.includes('s');
    let x = start.x;
    let y = start.y;
    let w = start.width;
    let h = start.height;
    const guides: SnapGuide[] = [];

    if (east) w = start.width + dx;
    if (south) h = start.height + dy;
    if (west) {
        x = start.x + dx;
        w = start.width - dx;
    }
    if (north) {
        y = start.y + dy;
        h = start.height - dy;
    }
    if (keepRatio && handle.length === 2) {
        const ratio = start.width / start.height;
        if (Math.abs(w - start.width) > Math.abs(h - start.height) * ratio) h = w / ratio;
        else w = h * ratio;
        if (west) x = start.x + start.width - w;
        if (north) y = start.y + start.height - h;
    }

    if (ctx.snap) {
        const targets = snapTargets(template, start.id);
        const hitE = east ? nearestSnap([x + w], targets.x, ctx.threshold) : null;
        const hitW = west ? nearestSnap([x], targets.x, ctx.threshold) : null;
        const hitS = south ? nearestSnap([y + h], targets.y, ctx.threshold) : null;
        const hitN = north ? nearestSnap([y], targets.y, ctx.threshold) : null;
        if (hitE) {
            w += hitE.offset;
            guides.push({ axis: 'x', position: hitE.target });
        }
        if (hitW) {
            x += hitW.offset;
            w -= hitW.offset;
            guides.push({ axis: 'x', position: hitW.target });
        }
        if (hitS) {
            h += hitS.offset;
            guides.push({ axis: 'y', position: hitS.target });
        }
        if (hitN) {
            y += hitN.offset;
            h -= hitN.offset;
            guides.push({ axis: 'y', position: hitN.target });
        }
    }

    if (x < 0) {
        w += x;
        x = 0;
    }
    if (y < 0) {
        h += y;
        y = 0;
    }
    if (x + w > template.width) w = template.width - x;
    if (y + h > template.height) h = template.height - y;
    if (w < ZONE_MIN_SIZE) {
        if (west) x = start.x + start.width - ZONE_MIN_SIZE;
        w = ZONE_MIN_SIZE;
    }
    if (h < ZONE_MIN_SIZE) {
        if (north) y = start.y + start.height - ZONE_MIN_SIZE;
        h = ZONE_MIN_SIZE;
    }

    return {
        zone: {
            ...start,
            x: Math.round(x),
            y: Math.round(y),
            width: Math.round(w),
            height: Math.round(h),
        },
        guides,
    };
}

/**
 * Aligns or stretches a zone on the screen.
 *
 * @param zone - The zone.
 * @param screen - The screen size.
 * @param alignment - Where to put it.
 * @returns The aligned zone.
 */
export function alignZone(
    zone: TemplateZone,
    screen: ScreenSize,
    alignment: ZoneAlignment,
): TemplateZone {
    switch (alignment) {
        case 'left':
            return { ...zone, x: 0 };
        case 'center':
            return { ...zone, x: Math.round((screen.width - zone.width) / 2) };
        case 'right':
            return { ...zone, x: screen.width - zone.width };
        case 'top':
            return { ...zone, y: 0 };
        case 'middle':
            return { ...zone, y: Math.round((screen.height - zone.height) / 2) };
        case 'bottom':
            return { ...zone, y: screen.height - zone.height };
        case 'fullWidth':
            return { ...zone, x: 0, width: screen.width };
        case 'fullHeight':
            return { ...zone, y: 0, height: screen.height };
    }
}

/**
 * Scales zones from one screen size to another.
 *
 * @param zones - The zones.
 * @param fromW - Source width.
 * @param fromH - Source height.
 * @param toW - Target width.
 * @param toH - Target height.
 * @returns The scaled zones.
 */
export function scaleZonesToScreen(
    zones: TemplateZone[],
    fromW: number,
    fromH: number,
    toW: number,
    toH: number,
): TemplateZone[] {
    const sx = toW / fromW;
    const sy = toH / fromH;
    return zones.map((zone) => ({
        ...zone,
        x: Math.round(zone.x * sx),
        y: Math.round(zone.y * sy),
        width: Math.round(zone.width * sx),
        height: Math.round(zone.height * sy),
    }));
}

/**
 * Keeps a zone on screen and at least the minimum size.
 *
 * @param zone - The zone.
 * @param screen - The screen size.
 * @returns The clamped zone.
 */
export function clampZone(zone: TemplateZone, screen: ScreenSize): TemplateZone {
    const width = clamp(Math.round(zone.width), ZONE_MIN_SIZE, screen.width);
    const height = clamp(Math.round(zone.height), ZONE_MIN_SIZE, screen.height);
    return {
        ...zone,
        width,
        height,
        x: clamp(Math.round(zone.x), 0, screen.width - width),
        y: clamp(Math.round(zone.y), 0, screen.height - height),
    };
}

/**
 * A blank template.
 *
 * @returns A 1920×1080 white template with no zones.
 */
export function blankTemplate(): ScreenTemplate {
    return {
        id: null,
        name: NEW_TEMPLATE_NAME,
        description: '',
        width: BLANK_TEMPLATE_SIZE.width,
        height: BLANK_TEMPLATE_SIZE.height,
        backgroundColor: BLANK_TEMPLATE_BACKGROUND,
        zones: [],
    };
}

/**
 * A new, unsaved template copied from another: same size, background and zones with new ids.
 *
 * @param source - The template to copy.
 * @returns The copy.
 */
export function cloneTemplateAsNew(source: ScreenTemplate): ScreenTemplate {
    return {
        ...source,
        id: null,
        name: NEW_TEMPLATE_NAME,
        zones: source.zones.map((zone) => ({ ...zone, id: crypto.randomUUID(), isLocked: false })),
    };
}

/**
 * A new zone: 40% of the screen, centred, offset per existing zone, next colour and unique name.
 *
 * @param template - The template it goes into.
 * @returns The zone.
 */
export function createZone(template: ScreenTemplate): TemplateZone {
    const width = Math.round(template.width * NEW_ZONE_RATIO);
    const height = Math.round(template.height * NEW_ZONE_RATIO);
    const offset =
        (template.zones.length % NEW_ZONE_OFFSET_CYCLE) *
        Math.round(template.width * NEW_ZONE_OFFSET_RATIO);
    const names = new Set(template.zones.map((zone) => zone.name));
    let number = template.zones.length + 1;
    while (names.has(`${NEW_ZONE_NAME_PREFIX} ${number}`)) number++;

    return {
        id: crypto.randomUUID(),
        name: `${NEW_ZONE_NAME_PREFIX} ${number}`,
        color: ZONE_SWATCHES[template.zones.length % NEW_ZONE_COLOR_COUNT],
        x: Math.min(template.width - width, Math.round((template.width - width) / 2) + offset),
        y: Math.min(template.height - height, Math.round((template.height - height) / 2) + offset),
        width,
        height,
        isMainZone: false,
        isLocked: false,
        isBackground: false,
    };
}

/**
 * Name for a duplicate: `[name]-copy`, then `[name]-copy(1)`, `[name]-copy(2)`, ...
 *
 * @param name - The source zone's name.
 * @param taken - Names already used.
 * @returns The first free name.
 */
export function duplicateName(name: string, taken: string[]): string {
    const used = new Set(taken);
    const base = `${name}${DUPLICATE_SUFFIX}`;
    if (!used.has(base)) return base;
    let count = 1;
    while (used.has(`${base}(${count})`)) count++;
    return `${base}(${count})`;
}

/**
 * A copy of a zone offset by 40px, kept on screen, never main and unlocked.
 *
 * @param zone - The zone to copy.
 * @param template - The template it goes into.
 * @returns The copy.
 */
export function duplicateZone(zone: TemplateZone, template: ScreenTemplate): TemplateZone {
    return clampZone(
        {
            ...zone,
            id: crypto.randomUUID(),
            name: duplicateName(
                zone.name,
                template.zones.map((item) => item.name),
            ),
            x: zone.x + DUPLICATE_OFFSET,
            y: zone.y + DUPLICATE_OFFSET,
            isMainZone: false,
            isLocked: false,
            isBackground: false,
        },
        template,
    );
}

/**
 * A full-screen, locked background zone that sits behind every other zone.
 *
 * @param screen - The screen it fills.
 * @returns The zone.
 */
export function createBackgroundZone(screen: ScreenSize): TemplateZone {
    return {
        id: crypto.randomUUID(),
        name: EDITOR_LABELS.backgroundZoneName,
        color: BACKGROUND_ZONE_COLOR,
        x: 0,
        y: 0,
        width: screen.width,
        height: screen.height,
        isMainZone: false,
        isLocked: true,
        isBackground: true,
    };
}

/**
 * Whether a zone is the background zone: added by the toggle, or named "Background" as in
 * existing templates. Only the background zone may overlap other zones.
 *
 * @param zone - The zone.
 * @returns True for the background zone.
 */
export function isBackgroundZone(zone: TemplateZone): boolean {
    return (
        !!zone.isBackground ||
        zone.name.trim().toLowerCase() === EDITOR_LABELS.backgroundZoneName.toLowerCase()
    );
}

/**
 * Keeps the background zone back-most, leaving the other zones in order.
 *
 * @param zones - Zones, back to front.
 * @returns The zones with the background zone first (the same array when already so).
 */
export function withBackgroundFirst(zones: TemplateZone[]): TemplateZone[] {
    const index = zones.findIndex((zone) => isBackgroundZone(zone));
    if (index <= 0) return zones;
    return [zones[index], ...zones.filter((_, i) => i !== index)];
}

/**
 * Whether two zones share any area; touching edges do not count.
 *
 * @param a - First zone.
 * @param b - Second zone.
 * @returns True when they overlap.
 */
export function zonesOverlap(a: TemplateZone, b: TemplateZone): boolean {
    return (
        a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
    );
}

/**
 * Every pair of overlapping zones, ignoring the background zone.
 *
 * @param zones - Zones, back to front.
 * @returns The overlapping pairs, back zone first.
 */
export function findZoneOverlaps(zones: TemplateZone[]): ZoneOverlap[] {
    const content = zones.filter((zone) => !isBackgroundZone(zone));
    return content.flatMap((first, i) =>
        content
            .slice(i + 1)
            .filter((second) => zonesOverlap(first, second))
            .map((second) => ({ first, second })),
    );
}

/**
 * Moves a zone by an arrow-key step, kept on screen.
 *
 * @param zone - The zone.
 * @param dx - Horizontal step.
 * @param dy - Vertical step.
 * @param screen - The screen size.
 * @returns The moved zone.
 */
export function nudgeZone(
    zone: TemplateZone,
    dx: number,
    dy: number,
    screen: ScreenSize,
): TemplateZone {
    return {
        ...zone,
        x: clamp(zone.x + dx, 0, screen.width - zone.width),
        y: clamp(zone.y + dy, 0, screen.height - zone.height),
    };
}

/**
 * Moves a zone one layer forward or backward.
 *
 * @param zones - Zones, back to front.
 * @param id - The zone.
 * @param direction - 1 forward, -1 backward.
 * @returns The reordered zones (unchanged at either end).
 */
export function reorderZone(zones: TemplateZone[], id: string, direction: 1 | -1): TemplateZone[] {
    const index = zones.findIndex((zone) => zone.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= zones.length) return zones;
    const next = [...zones];
    [next[index], next[target]] = [next[target], next[index]];
    return next;
}

/**
 * Moves a zone to a layer position.
 *
 * @param zones - Zones, back to front.
 * @param id - The zone.
 * @param toIndex - Target index in the back-to-front order, clamped to the list.
 * @returns The reordered zones (unchanged when the zone is missing or already there).
 */
export function moveZoneToLayer(
    zones: TemplateZone[],
    id: string,
    toIndex: number,
): TemplateZone[] {
    const index = zones.findIndex((zone) => zone.id === id);
    const target = clamp(toIndex, 0, zones.length - 1);
    if (index < 0 || index === target) return zones;
    const next = [...zones];
    const [zone] = next.splice(index, 1);
    next.splice(target, 0, zone);
    return next;
}

/**
 * Moves a zone in front of all others.
 *
 * @param zones - Zones, back to front.
 * @param id - The zone.
 * @returns The reordered zones.
 */
export function bringToFront(zones: TemplateZone[], id: string): TemplateZone[] {
    const zone = zones.find((item) => item.id === id);
    return zone ? [...zones.filter((item) => item.id !== id), zone] : zones;
}

/**
 * Label tone readable on a colour: dark on bright colours, light otherwise.
 *
 * @param color - `#RRGGBB` colour.
 * @returns The tone.
 */
export function readableTextColor(color: string): LabelTone {
    const hex = color.replace('#', '');
    if (hex.length < 6) return 'dark';
    const [r, g, b] = [0, 2, 4]
        .map((i) => parseInt(hex.substring(i, i + 2), 16) / 255)
        .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > LABEL_LUMINANCE_THRESHOLD ? 'dark' : 'light';
}

/**
 * Aspect ratio as text.
 *
 * @param w - Width.
 * @param h - Height.
 * @returns E.g. `16:9`, or `1.78:1` when the reduced ratio is unwieldy.
 */
export function aspectLabel(w: number, h: number): string {
    const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
    const d = gcd(w, h);
    const a = w / d;
    const b = h / d;
    return a <= 32 && b <= 32 ? `${a}:${b}` : `${(w / h).toFixed(2)}:1`;
}

/**
 * Whether a screen is portrait.
 *
 * @param screen - The screen size.
 * @returns True when taller than wide.
 */
export function isPortrait(screen: ScreenSize): boolean {
    return screen.height > screen.width;
}

/**
 * Whether a zone previews as a scrolling ticker.
 *
 * @param zone - The zone.
 * @returns True for wide, short zones.
 */
export function isTickerZone(zone: TemplateZone): boolean {
    return zone.width / zone.height >= TICKER_RATIO;
}

/**
 * A zone's position as screen percentages.
 *
 * @param zone - The zone.
 * @param screen - The screen size.
 * @returns Left, top, width and height in %.
 */
export function zonePercentRect(zone: TemplateZone, screen: ScreenSize): PercentRect {
    return {
        left: (zone.x / screen.width) * 100,
        top: (zone.y / screen.height) * 100,
        width: (zone.width / screen.width) * 100,
        height: (zone.height / screen.height) * 100,
    };
}

/**
 * Maps an API template to the editor model, falling back to zone extents and blank defaults.
 *
 * @param api - The API template.
 * @returns The editor template.
 */
export function toScreenTemplate(api: ApiTemplate): ScreenTemplate {
    const meta = parseTemplateMetadata(api.metadata);
    const zones = [...(api.zones ?? [])].sort((a, b) => a.order - b.order);
    const metaNumber = (key: string): number | null =>
        typeof meta[key] === 'number' && (meta[key] as number) > 0 ? (meta[key] as number) : null;
    const metaString = (key: string): string | null =>
        typeof meta[key] === 'string' ? (meta[key] as string) : null;
    const hasBackgroundZone = meta[BACKGROUND_ZONE_META_KEY] === true;

    return {
        id: api.templateId,
        name: api.name,
        description: api.description ?? metaString('description') ?? '',
        width:
            metaNumber('width') ??
            Math.max(BLANK_TEMPLATE_SIZE.width, ...zones.map((zone) => zone.xPos + zone.width)),
        height:
            metaNumber('height') ??
            Math.max(BLANK_TEMPLATE_SIZE.height, ...zones.map((zone) => zone.yPos + zone.height)),
        backgroundColor: metaString('backgroundColor') ?? BLANK_TEMPLATE_BACKGROUND,
        zones: zones.map((zone, index) => ({
            id: zone.templateZoneId,
            name: zone.name,
            color: zone.background || BLANK_TEMPLATE_BACKGROUND,
            x: zone.xPos,
            y: zone.yPos,
            width: zone.width,
            height: zone.height,
            isMainZone: zone.isMainZone,
            isLocked: false,
            isBackground: hasBackgroundZone && index === 0,
        })),
    };
}

/**
 * Builds the create payload; size and background go into metadata, zone order is array position.
 *
 * @param template - The editor template.
 * @returns The payload.
 */
export function toCreateTemplateDto(template: ScreenTemplate): CreateTemplateDto {
    return {
        name: template.name.trim() || NEW_TEMPLATE_NAME,
        description: template.description.trim(),
        metadata: JSON.stringify({
            width: template.width,
            height: template.height,
            backgroundColor: template.backgroundColor,
            [BACKGROUND_ZONE_META_KEY]: template.zones.some((zone) => isBackgroundZone(zone)),
        }),
        zones: withBackgroundFirst(template.zones).map((zone, index) => ({
            name: zoneSaveName(zone, index),
            isMainZone: zone.isMainZone,
            xPos: zone.x,
            yPos: zone.y,
            width: zone.width,
            height: zone.height,
            background: zone.color,
        })),
    };
}

/**
 * Reads a template's metadata, which the API may return as an object or a JSON string.
 *
 * @param metadata - The raw metadata.
 * @returns The metadata object, or an empty one when missing or not valid JSON.
 */
export function parseTemplateMetadata(
    metadata: ApiTemplateMetadata | string | null,
): ApiTemplateMetadata {
    if (!metadata) return {};
    if (typeof metadata !== 'string') return metadata;
    try {
        const parsed: unknown = JSON.parse(metadata);
        return parsed && typeof parsed === 'object' ? (parsed as ApiTemplateMetadata) : {};
    } catch {
        return {};
    }
}

/**
 * The name a zone is saved under; a blank name falls back to its numbered default.
 *
 * @param zone - The zone.
 * @param index - Its position in the saved zone list.
 * @returns The trimmed name, or the numbered default.
 */
export function zoneSaveName(zone: TemplateZone, index: number): string {
    return zone.name.trim() || `${NEW_ZONE_NAME_PREFIX} ${index + 1}`;
}

/**
 * Checks a template against the create API's rules: one main zone, unique names, field lengths.
 *
 * @param template - The editor template.
 * @returns The first problem found, or null when the template can be saved.
 */
export function findTemplateSaveError(template: ScreenTemplate): TemplateSaveError | null {
    const zones = withBackgroundFirst(template.zones);
    if (zones.filter((zone) => zone.isMainZone).length !== 1) {
        return { message: EDITOR_LABELS.mainZoneRequired, zoneId: null };
    }

    const seen = new Set<string>();
    for (const [index, zone] of zones.entries()) {
        const name = zoneSaveName(zone, index);
        if (name.length > ZONE_NAME_MAX_LENGTH) {
            return { message: `${EDITOR_LABELS.zoneNameTooLong} “${name}”.`, zoneId: zone.id };
        }
        const key = name.toLowerCase();
        if (seen.has(key)) {
            return { message: `${EDITOR_LABELS.zoneNameDuplicate} “${name}”.`, zoneId: zone.id };
        }
        seen.add(key);
        if (zone.color.length > ZONE_BACKGROUND_MAX_LENGTH) {
            return {
                message: `${EDITOR_LABELS.zoneBackgroundTooLong} “${name}”.`,
                zoneId: zone.id,
            };
        }
    }
    return null;
}
