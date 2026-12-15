/** Third Party Imports */
import { SCREEN_TEMPLATE_DEFAULT_CANVAS } from '@ntv360/component-pantry';

/** Core Imports */
import { ApiTemplate } from '@core';

/** Local Imports */
import { CREATE_SCREEN_ALLOWED_TEMPLATES } from '../constants/create-screen.constants';
import {
    filterAllowedTemplates,
    includeCurrentTemplate,
    toScreenTemplateDefinition,
} from './screen-template.util';

/** A template with the given name and creation time. */
function template(templateId: string, name: string, createdAt: string): ApiTemplate {
    return { templateId, name, createdAt, zones: [] } as unknown as ApiTemplate;
}

/** A template zone placed at the given position and size. */
function zone(
    name: string,
    order: number,
    box: { x: number; y: number; w: number; h: number },
    background: string | null = '#000000',
): ApiTemplate['zones'][number] {
    return {
        templateZoneId: `zone-${name}`,
        name,
        order,
        xPos: box.x,
        yPos: box.y,
        width: box.w,
        height: box.h,
        background,
    } as unknown as ApiTemplate['zones'][number];
}

describe('screen-template.util', () => {
    describe('filterAllowedTemplates', () => {
        it('[E6] drops templates not on the allowed list and matches names case- and space-insensitively', () => {
            const result = filterAllowedTemplates([
                template('t-1', '  nct standard TEMPLATE ', '2026-01-01'),
                template('t-2', 'Test Layout', '2026-01-01'),
            ]);

            expect(result.map((t) => t.templateId)).toEqual(['t-1']);
        });

        it('[E7] keeps only the oldest template when names repeat', () => {
            const result = filterAllowedTemplates([
                template('newer', 'Fullscreen', '2026-03-01T00:00:00Z'),
                template('oldest', 'Fullscreen', '2026-01-01T00:00:00Z'),
                template('middle', 'fullscreen', '2026-02-01T00:00:00Z'),
            ]);

            expect(result.map((t) => t.templateId)).toEqual(['oldest']);
        });

        it('[E8] orders templates as the allowed list does', () => {
            const reversed = [...CREATE_SCREEN_ALLOWED_TEMPLATES]
                .reverse()
                .map((name, index) => template(`t-${index}`, name, '2026-01-01'));

            expect(filterAllowedTemplates(reversed).map((t) => t.name)).toEqual(
                CREATE_SCREEN_ALLOWED_TEMPLATES,
            );
        });
    });

    describe('includeCurrentTemplate', () => {
        it('swaps in the current template for a same-named offered one, or leads with it when its name is not offered', () => {
            const oldest = template('oldest', 'Fullscreen', '2026-01-01');
            const current = template('current', 'Fullscreen', '2026-02-01');
            const legacy = template('legacy', 'Legacy Layout', '2026-01-01');
            const all = [oldest, current, legacy];

            expect(includeCurrentTemplate([oldest], all, 'current')).toEqual([current]);
            expect(includeCurrentTemplate([oldest], all, 'legacy')).toEqual([legacy, oldest]);
            expect(includeCurrentTemplate([oldest], all, 'oldest')).toEqual([oldest]);
            expect(includeCurrentTemplate([oldest], all, null)).toEqual([oldest]);
        });
    });

    describe('toScreenTemplateDefinition', () => {
        it('uses the template description when it has one', () => {
            const described = {
                ...template('t-1', 'Standard', '2026-01-01'),
                description: 'Main content area with a vertical sidebar',
                zones: [zone('Main', 1, { x: 0, y: 0, w: 100, h: 100 })],
            } as ApiTemplate;

            expect(toScreenTemplateDefinition(described).description).toBe(
                'Main content area with a vertical sidebar',
            );
        });

        it('[NTV-689 E1] falls back to the zone list when the description is only whitespace', () => {
            const blank = {
                ...template('t-1', 'Standard', '2026-01-01'),
                description: '   ',
                zones: [
                    zone('Main', 1, { x: 0, y: 0, w: 100, h: 100 }),
                    zone('Ticker', 2, { x: 0, y: 0, w: 100, h: 100 }),
                ],
            } as ApiTemplate;

            expect(toScreenTemplateDefinition(blank).description).toBe('2 zones: Main and Ticker');
        });

        it('[E9] describes the zones as "No zones", "1 zone: A" or "3 zones: A, B and C", sorted by order', () => {
            const none = template('t-0', 'Empty', '2026-01-01');
            const one = {
                ...none,
                zones: [zone('Main', 1, { x: 0, y: 0, w: 100, h: 100 })],
            } as ApiTemplate;
            const three = {
                ...none,
                zones: [
                    zone('Ticker', 3, { x: 0, y: 0, w: 100, h: 100 }),
                    zone('Main', 1, { x: 0, y: 0, w: 100, h: 100 }),
                    zone('Vertical', 2, { x: 0, y: 0, w: 100, h: 100 }),
                ],
            } as ApiTemplate;

            expect(toScreenTemplateDefinition(none).description).toBe('No zones');
            expect(toScreenTemplateDefinition(one).description).toBe('1 zone: Main');

            const definition = toScreenTemplateDefinition(three);
            expect(definition.description).toBe('3 zones: Main, Vertical and Ticker');
            expect(definition.zones.map((z) => z.name)).toEqual(['Main', 'Vertical', 'Ticker']);
        });

        it('[E10] grows the canvas only when a zone passes the default size, and maps a null background to ""', () => {
            const { width, height } = SCREEN_TEMPLATE_DEFAULT_CANVAS;
            const small = {
                ...template('t-1', 'Small', '2026-01-01'),
                zones: [zone('Main', 1, { x: 0, y: 0, w: 10, h: 10 }, null)],
            } as ApiTemplate;
            const large = {
                ...template('t-2', 'Large', '2026-01-01'),
                zones: [zone('Main', 1, { x: 100, y: 50, w: width, h: height })],
            } as ApiTemplate;

            const smallDef = toScreenTemplateDefinition(small);
            expect([smallDef.canvasWidth, smallDef.canvasHeight]).toEqual([width, height]);
            expect(smallDef.zones[0].backgroundColor).toBe('');

            const largeDef = toScreenTemplateDefinition(large);
            expect([largeDef.canvasWidth, largeDef.canvasHeight]).toEqual([
                width + 100,
                height + 50,
            ]);
            expect(largeDef.zones[0].containerWidth).toBe(width + 100);
        });
    });
});
