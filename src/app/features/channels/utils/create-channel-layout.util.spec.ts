/** Local Imports */
import {
    computePreviewThumbnailColumns,
    computePreviewThumbnailSurfaceHeight,
} from './create-channel-layout.util';

describe('create-channel-layout.util', () => {
    describe('computePreviewThumbnailColumns', () => {
        const stackedCases: readonly (readonly [number, number])[] = [
            [320, 2],
            [479, 2],
            [480, 3],
            [639, 3],
            [640, 4],
            [1023, 4],
            [1024, 5],
            [1920, 5],
        ];

        const wideCases: readonly (readonly [number, number])[] = [
            [1024, 4],
            [1279, 4],
            [1280, 5],
            [1440, 5],
            [1599, 5],
            [1600, 5],
            [1920, 5],
            [3840, 5],
        ];

        stackedCases.forEach(([width, expected]) => {
            it(`gives ${expected} columns at ${width}px when stacked`, () => {
                expect(computePreviewThumbnailColumns(width, true)).toBe(expected);
            });
        });

        wideCases.forEach(([width, expected]) => {
            it(`gives ${expected} columns at ${width}px when side by side`, () => {
                expect(computePreviewThumbnailColumns(width, false)).toBe(expected);
            });
        });

        it('never gives the side-by-side layout more than 5 columns, as the page stops growing at 1280px', () => {
            for (let width = 1024; width <= 5120; width += 64) {
                expect(computePreviewThumbnailColumns(width, false)).toBeLessThanOrEqual(5);
            }
        });

        it('never drops a column as the side-by-side viewport grows', () => {
            let previous = computePreviewThumbnailColumns(1024, false);
            for (let width = 1088; width <= 5120; width += 64) {
                const current = computePreviewThumbnailColumns(width, false);
                expect(current).toBeGreaterThanOrEqual(previous);
                previous = current;
            }
        });
    });

    describe('computePreviewThumbnailSurfaceHeight', () => {
        it('uses the fixed height when side by side', () => {
            expect(computePreviewThumbnailSurfaceHeight(1440, false)).toBe('37rem');
        });

        it('uses the compact height below 640px when stacked', () => {
            expect(computePreviewThumbnailSurfaceHeight(639, true)).toBe('min(36dvh, 16rem)');
        });

        it('uses the tall height from 640px up when stacked', () => {
            expect(computePreviewThumbnailSurfaceHeight(640, true)).toBe('min(42dvh, 22rem)');
        });
    });
});
