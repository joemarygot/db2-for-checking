import {
    fromBoundaryGeo,
    getTerritoryAreaKm2,
    getTerritoryCenter,
    toBoundaryGeo,
} from './territory-geo.util';

/** A 0.1° square near the equator, as the map draws it: `[lat, lng]` corners, not closed. */
const SQUARE: number[][] = [
    [0, 0],
    [0, 0.1],
    [0.1, 0.1],
    [0.1, 0],
];

describe('toBoundaryGeo', () => {
    it('swaps to [lng, lat] and closes the ring', () => {
        const geo = JSON.parse(
            toBoundaryGeo([
                [40.85, -74.17],
                [40.8, -74.1],
                [40.75, -74.2],
            ]),
        );

        expect(geo).toEqual({
            type: 'Polygon',
            coordinates: [
                [
                    [-74.17, 40.85],
                    [-74.1, 40.8],
                    [-74.2, 40.75],
                    [-74.17, 40.85],
                ],
            ],
        });
    });

    it('does not mutate the drawn corners', () => {
        const corners = SQUARE.map((point) => [...point]);
        toBoundaryGeo(corners);

        expect(corners).toEqual(SQUARE);
    });

    it('[NTV-519 E15] does not repeat the first point when the ring is already closed', () => {
        const closed = [...SQUARE, SQUARE[0]];
        const ring = JSON.parse(toBoundaryGeo(closed)).coordinates[0];

        expect(ring.length).toBe(5);
        expect(ring[0]).toEqual(ring[4]);
    });
});

describe('fromBoundaryGeo', () => {
    it('round-trips what toBoundaryGeo produces', () => {
        expect(fromBoundaryGeo(toBoundaryGeo(SQUARE))).toEqual(SQUARE);
    });

    it('reads the object form the API returns', () => {
        expect(fromBoundaryGeo(JSON.parse(toBoundaryGeo(SQUARE)))).toEqual(SQUARE);
    });

    it('returns no corners for a missing or malformed shape', () => {
        expect(fromBoundaryGeo(null)).toEqual([]);
        expect(fromBoundaryGeo(undefined)).toEqual([]);
        expect(fromBoundaryGeo('not json')).toEqual([]);
        expect(fromBoundaryGeo('{"type":"Point"}')).toEqual([]);
    });

    it('[NTV-519 E16] keeps every point of a ring that is not closed', () => {
        const open = {
            type: 'Polygon' as const,
            coordinates: [SQUARE.map(([lat, lng]) => [lng, lat])],
        };

        expect(fromBoundaryGeo(open)).toEqual(SQUARE);
    });
});

describe('getTerritoryCenter', () => {
    it('returns the centroid as latitude and longitude', () => {
        const center = getTerritoryCenter(SQUARE);

        expect(center?.latitude).toBeCloseTo(0.05, 6);
        expect(center?.longitude).toBeCloseTo(0.05, 6);
    });

    it('returns null for fewer than 3 corners', () => {
        expect(getTerritoryCenter(SQUARE.slice(0, 2))).toBeNull();
    });
});

describe('getTerritoryAreaKm2', () => {
    it('returns the area in km²', () => {
        expect(getTerritoryAreaKm2(SQUARE)).toBeCloseTo(123.6, 0);
    });

    it('returns null for fewer than 3 corners', () => {
        expect(getTerritoryAreaKm2([])).toBeNull();
    });
});
