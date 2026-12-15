import { clipRing, ringArea } from './locator.utils';

describe('clipRing', () => {
    const square: [number, number][] = [
        [30, -98],
        [30, -97],
        [31, -97],
        [31, -98],
    ];

    it('adds corners where the shape meets the border of another territory', () => {
        const neighbour: [number, number][] = [
            [29, -97.5],
            [29, -96],
            [32, -96],
            [32, -97.5],
        ];

        const clipped = clipRing(square, [neighbour]);

        expect(clipped).not.toBeNull();
        expect(clipped!.length).toBe(4);
        expect(clipped!.every(([, lng]) => lng <= -97.5 + 1e-6)).toBe(true);
        expect(ringArea(clipped!)).toBeLessThan(ringArea(square));
    });

    it('returns the shape unchanged in size when nothing overlaps', () => {
        const far: [number, number][] = [
            [40, -80],
            [40, -79],
            [41, -79],
            [41, -80],
        ];

        const clipped = clipRing(square, [far]);

        expect(clipped).not.toBeNull();
        expect(ringArea(clipped!)).toBeCloseTo(ringArea(square), 0);
    });

    it('returns null when another territory covers the whole shape', () => {
        const cover: [number, number][] = [
            [29, -99],
            [29, -96],
            [32, -96],
            [32, -99],
        ];

        expect(clipRing(square, [cover])).toBeNull();
    });
});
