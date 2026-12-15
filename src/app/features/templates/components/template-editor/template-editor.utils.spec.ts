/** Core Imports */
import { ApiTemplate } from '@core';

/** Local Imports */
import { DragContext, ScreenTemplate, TemplateZone } from './template-editor.interfaces';
import {
    alignZone,
    aspectLabel,
    bringToFront,
    createBackgroundZone,
    createZone,
    duplicateName,
    findTemplateSaveError,
    findZoneOverlaps,
    isBackgroundZone,
    moveZone,
    moveZoneToLayer,
    nearestSnap,
    parseTemplateMetadata,
    readableTextColor,
    reorderZone,
    resizeZone,
    scaleZonesToScreen,
    toCreateTemplateDto,
    toScreenTemplate,
    withBackgroundFirst,
    zonesOverlap,
} from './template-editor.utils';

const zone = (overrides: Partial<TemplateZone> = {}): TemplateZone => ({
    id: 'a',
    name: 'Main',
    color: '#2E4482',
    x: 100,
    y: 100,
    width: 400,
    height: 200,
    isMainZone: false,
    isLocked: false,
    ...overrides,
});

const template = (zones: TemplateZone[] = []): ScreenTemplate => ({
    id: null,
    name: 'T',
    description: '',
    width: 1920,
    height: 1080,
    backgroundColor: '#FFFFFF',
    zones,
});

const ctx = (zones: TemplateZone[] = [], overrides: Partial<DragContext> = {}): DragContext => ({
    template: template(zones),
    threshold: 8,
    snap: false,
    grid: false,
    ...overrides,
});

describe('template-editor.utils', () => {
    describe('nearestSnap', () => {
        it('returns the closest target within the threshold', () => {
            expect(nearestSnap([98, 300], [0, 100, 305], 8)).toEqual({ offset: 2, target: 100 });
        });

        it('returns null when nothing is close enough', () => {
            expect(nearestSnap([50], [0, 100], 8)).toBeNull();
        });
    });

    describe('moveZone', () => {
        it('moves by the drag delta', () => {
            expect(moveZone(zone(), 50, 30, ctx()).zone).toMatchObject({ x: 150, y: 130 });
        });

        it('keeps the zone on screen', () => {
            expect(moveZone(zone(), 5000, -5000, ctx()).zone).toMatchObject({ x: 1520, y: 0 });
        });

        it('snaps to another zone edge and reports a guide', () => {
            const other = zone({ id: 'b', x: 700, y: 600, width: 100, height: 100 });
            const result = moveZone(zone(), 197, 33, ctx([zone(), other], { snap: true }));
            expect(result.zone.x + result.zone.width).toBe(700);
            expect(result.guides).toContainEqual({ axis: 'x', position: 700 });
        });

        it('snaps to the grid when no guide is near', () => {
            const result = moveZone(
                zone(),
                23,
                0,
                ctx([], { snap: true, grid: true, threshold: 1 }),
            );
            expect(result.zone.x % 40).toBe(0);
        });
    });

    describe('resizeZone', () => {
        it('resizes from the south-east corner', () => {
            expect(resizeZone(zone(), 'se', 100, 50, false, ctx()).zone).toMatchObject({
                x: 100,
                y: 100,
                width: 500,
                height: 250,
            });
        });

        it('resizes from the west edge keeping the east edge fixed', () => {
            expect(resizeZone(zone(), 'w', -50, 999, false, ctx()).zone).toMatchObject({
                x: 50,
                width: 450,
                height: 200,
            });
        });

        it('keeps the aspect ratio on a corner when asked', () => {
            const result = resizeZone(zone(), 'se', 400, 0, true, ctx()).zone;
            expect(result.width / result.height).toBe(2);
        });

        it('never goes below the minimum size', () => {
            expect(resizeZone(zone(), 'e', -1000, 0, false, ctx()).zone.width).toBe(20);
        });

        it('keeps the zone on screen', () => {
            expect(resizeZone(zone(), 'se', 5000, 5000, false, ctx()).zone).toMatchObject({
                width: 1820,
                height: 980,
            });
        });
    });

    describe('alignZone', () => {
        const screen = { width: 1920, height: 1080 };

        it('aligns right and bottom', () => {
            expect(alignZone(zone(), screen, 'right').x).toBe(1520);
            expect(alignZone(zone(), screen, 'bottom').y).toBe(880);
        });

        it('centres', () => {
            expect(alignZone(zone(), screen, 'center').x).toBe(760);
            expect(alignZone(zone(), screen, 'middle').y).toBe(440);
        });

        it('stretches', () => {
            expect(alignZone(zone(), screen, 'fullWidth')).toMatchObject({ x: 0, width: 1920 });
            expect(alignZone(zone(), screen, 'fullHeight')).toMatchObject({ y: 0, height: 1080 });
        });
    });

    describe('scaleZonesToScreen', () => {
        it('scales zones between resolutions', () => {
            expect(scaleZonesToScreen([zone()], 1920, 1080, 3840, 2160)[0]).toMatchObject({
                x: 200,
                y: 200,
                width: 800,
                height: 400,
            });
        });
    });

    describe('zones', () => {
        it('names duplicates -copy, then -copy(1)', () => {
            expect(duplicateName('Main', ['Main'])).toBe('Main-copy');
            expect(duplicateName('Main', ['Main', 'Main-copy'])).toBe('Main-copy(1)');
            expect(duplicateName('Main', ['Main', 'Main-copy', 'Main-copy(1)'])).toBe(
                'Main-copy(2)',
            );
        });

        it('creates a centred zone with a unique name', () => {
            const created = createZone(template([zone({ name: 'Zone 2' })]));
            expect(created.name).toBe('Zone 3');
            expect(created.width).toBe(768);
        });

        it('reorders and brings to front', () => {
            const zones = [zone({ id: 'a' }), zone({ id: 'b' }), zone({ id: 'c' })];
            expect(reorderZone(zones, 'a', 1).map((z) => z.id)).toEqual(['b', 'a', 'c']);
            expect(bringToFront(zones, 'a').map((z) => z.id)).toEqual(['b', 'c', 'a']);
        });

        it('moves a zone to any layer position', () => {
            const zones = [zone({ id: 'a' }), zone({ id: 'b' }), zone({ id: 'c' })];
            expect(moveZoneToLayer(zones, 'a', 2).map((z) => z.id)).toEqual(['b', 'c', 'a']);
            expect(moveZoneToLayer(zones, 'c', 0).map((z) => z.id)).toEqual(['c', 'a', 'b']);
            expect(moveZoneToLayer(zones, 'a', 9).map((z) => z.id)).toEqual(['b', 'c', 'a']);
            expect(moveZoneToLayer(zones, 'b', 1)).toBe(zones);
            expect(moveZoneToLayer(zones, 'x', 0)).toBe(zones);
        });
    });

    it('picks readable label tones', () => {
        expect(readableTextColor('#FFFFFF')).toBe('dark');
        expect(readableTextColor('#0E1530')).toBe('light');
    });

    it('labels aspect ratios', () => {
        expect(aspectLabel(1920, 1080)).toBe('16:9');
        expect(aspectLabel(1080, 1920)).toBe('9:16');
    });

    it('round-trips size and background through metadata and description at top level', () => {
        const api: ApiTemplate = {
            templateId: 't1',
            name: 'Portrait',
            description: 'D',
            metadata: { width: 1080, height: 1920, backgroundColor: '#B8CCF5' },
            zones: [],
            createdAt: '',
            createdBy: '',
            updatedAt: null,
            updatedBy: null,
            deletedAt: null,
            deletedBy: null,
        };
        const mapped = toScreenTemplate(api);
        expect(mapped).toMatchObject({ width: 1080, height: 1920, backgroundColor: '#B8CCF5' });
        const dto = toCreateTemplateDto(mapped);
        expect(dto.description).toBe('D');
        expect(typeof dto.metadata).toBe('string');
        expect(JSON.parse(dto.metadata)).toMatchObject({ width: 1080 });
        expect(JSON.parse(dto.metadata)).not.toHaveProperty('description');
    });

    it('reads metadata sent back as a JSON string, and ignores invalid JSON', () => {
        expect(parseTemplateMetadata('{"width":1080}')).toEqual({ width: 1080 });
        expect(parseTemplateMetadata({ width: 1080 })).toEqual({ width: 1080 });
        expect(parseTemplateMetadata('not json')).toEqual({});
        expect(parseTemplateMetadata(null)).toEqual({});
    });

    describe('findTemplateSaveError', () => {
        const main = (): TemplateZone => zone({ id: 'm', name: 'Main', isMainZone: true });

        it('passes a template with one main zone and unique names', () => {
            expect(
                findTemplateSaveError(template([main(), zone({ id: 's', name: 'Side' })])),
            ).toBeNull();
        });

        it('requires exactly one main zone', () => {
            expect(findTemplateSaveError(template([zone()]))?.message).toContain('Main Zone');
            const twoMains = [main(), zone({ id: 'n', name: 'Other', isMainZone: true })];
            expect(findTemplateSaveError(template(twoMains))?.message).toContain('Main Zone');
        });

        it('flags duplicate names ignoring case and outer spaces', () => {
            const error = findTemplateSaveError(
                template([main(), zone({ id: 'dup', name: '  main ' })]),
            );
            expect(error).toMatchObject({ zoneId: 'dup' });
            expect(error?.message).toContain('unique');
        });

        it('flags a blank name that falls back onto a taken default', () => {
            const zones = [
                main(),
                zone({ id: 'z', name: 'Zone 3' }),
                zone({ id: 'blank', name: ' ' }),
            ];
            expect(findTemplateSaveError(template(zones))).toMatchObject({ zoneId: 'blank' });
        });

        it('flags names over 100 characters and colours over 20', () => {
            const longName = zone({ id: 'long', name: 'x'.repeat(101) });
            expect(findTemplateSaveError(template([main(), longName]))).toMatchObject({
                zoneId: 'long',
            });
            const longColor = zone({ id: 'c', name: 'Side', color: '#'.repeat(21) });
            expect(findTemplateSaveError(template([main(), longColor]))).toMatchObject({
                zoneId: 'c',
            });
        });
    });

    describe('background zone and overlaps', () => {
        const background = (): TemplateZone => createBackgroundZone({ width: 1920, height: 1080 });

        it('creates a full-screen, locked background zone', () => {
            expect(background()).toMatchObject({
                x: 0,
                y: 0,
                width: 1920,
                height: 1080,
                isLocked: true,
                isBackground: true,
            });
        });

        it('moves the background zone to the back and keeps the rest in order', () => {
            const bg = background();
            const zones = [zone({ id: 'a' }), bg, zone({ id: 'b' })];
            expect(withBackgroundFirst(zones).map((z) => z.id)).toEqual([bg.id, 'a', 'b']);
            const sorted = [bg, zone({ id: 'a' })];
            expect(withBackgroundFirst(sorted)).toBe(sorted);
        });

        it('treats a zone named "Background" as the background zone', () => {
            expect(isBackgroundZone(zone({ name: 'Background' }))).toBe(true);
            expect(isBackgroundZone(zone({ name: '  background ' }))).toBe(true);
            expect(isBackgroundZone(zone({ name: 'Main' }))).toBe(false);
            expect(isBackgroundZone(background())).toBe(true);
        });

        it('lets only the "Background" zone overlap others', () => {
            const bg = zone({
                id: 'bg',
                name: 'Background',
                x: 0,
                y: 0,
                width: 1920,
                height: 1080,
            });
            const main = zone({ id: 'main', name: 'Main', x: 0, y: 0, width: 960, height: 1080 });
            const side = zone({ id: 'side', name: 'Side', x: 960, y: 0, width: 960, height: 1080 });
            expect(findZoneOverlaps([bg, main, side])).toEqual([]);

            const moved = { ...side, x: 900 };
            expect(findZoneOverlaps([bg, main, moved]).map((o) => o.second.id)).toEqual(['side']);
        });

        it('treats shared area as overlap but touching edges as not', () => {
            const left = zone({ id: 'l', x: 0, y: 0, width: 100, height: 100 });
            expect(zonesOverlap(left, zone({ x: 50, y: 50, width: 100, height: 100 }))).toBe(true);
            expect(zonesOverlap(left, zone({ x: 100, y: 0, width: 100, height: 100 }))).toBe(false);
        });

        it('finds overlapping pairs but ignores the background zone', () => {
            const a = zone({ id: 'a', x: 0, y: 0, width: 200, height: 200 });
            const b = zone({ id: 'b', x: 100, y: 100, width: 200, height: 200 });
            const c = zone({ id: 'c', x: 1000, y: 0, width: 200, height: 200 });
            const overlaps = findZoneOverlaps([background(), a, b, c]);
            expect(overlaps.map((o) => [o.first.id, o.second.id])).toEqual([['a', 'b']]);
        });

        it('saves the background zone first and flags it in metadata, then reads it back', () => {
            const bg = background();
            const dto = toCreateTemplateDto(template([zone({ id: 'a' }), bg]));
            expect(JSON.parse(dto.metadata)).toMatchObject({ backgroundZone: true });
            expect(dto.zones[0]).toMatchObject({ name: 'Background' });
            expect(dto.zones[0]).not.toHaveProperty('order');

            const api: ApiTemplate = {
                templateId: 't1',
                name: 'With background',
                description: dto.description,
                metadata: dto.metadata,
                zones: dto.zones.map((z, i) => ({
                    ...z,
                    templateZoneId: `z${i}`,
                    templateId: 't1',
                    description: null,
                    order: i,
                })),
                createdAt: '',
                createdBy: '',
                updatedAt: null,
                updatedBy: null,
                deletedAt: null,
                deletedBy: null,
            };
            const mapped = toScreenTemplate(api);
            expect(mapped.zones.map((z) => !!z.isBackground)).toEqual([true, false]);
        });

        it('does not mark any zone as background without the metadata flag', () => {
            const dto = toCreateTemplateDto(template([zone({ id: 'a' })]));
            expect(JSON.parse(dto.metadata)).toMatchObject({ backgroundZone: false });
        });
    });
});
