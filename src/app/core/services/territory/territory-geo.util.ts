/** Third Party Imports */
import { area, centroid, polygon } from '@turf/turf';

/** Local Imports */
import { GeoJsonPolygon } from './territory.interfaces';

/** Center of a territory shape. */
export interface TerritoryCenter {
    /** Latitude */
    latitude: number;
    /** Longitude */
    longitude: number;
}

/** Fewest corners a shape needs to be a polygon. */
const MIN_POLYGON_POINTS: number = 3;

/**
 * Closes a ring by repeating its first point at the end, when it is not closed already.
 *
 * @param ring - Points of the ring.
 * @returns A new, closed ring.
 */
function closeRing(ring: number[][]): number[][] {
    const first = ring[0];
    const last = ring[ring.length - 1];

    return first[0] === last[0] && first[1] === last[1] ? [...ring] : [...ring, first];
}

/**
 * Turns the map's `[latitude, longitude]` corners into the GeoJSON string
 * `POST /api/territory-geo-boundaries` takes: `[longitude, latitude]` points in one closed ring.
 *
 * @param latLngs - Corners as drawn on the map.
 * @returns The GeoJSON Polygon as a JSON string.
 */
export function toBoundaryGeo(latLngs: number[][]): string {
    const ring = closeRing(latLngs.map(([lat, lng]) => [lng, lat]));
    const geo: GeoJsonPolygon = { type: 'Polygon', coordinates: [ring] };

    return JSON.stringify(geo);
}

/**
 * Turns a saved GeoJSON shape back into the map's `[latitude, longitude]` corners.
 *
 * @param boundaryGeo - The shape as the API returns it (object or JSON string).
 * @returns The outer ring's corners without the closing point, or an empty array when the shape
 * is missing or not a polygon.
 */
export function fromBoundaryGeo(
    boundaryGeo: GeoJsonPolygon | string | null | undefined,
): number[][] {
    let geo: unknown = boundaryGeo;

    if (typeof geo === 'string') {
        try {
            geo = JSON.parse(geo);
        } catch {
            return [];
        }
    }

    const ring = (geo as Partial<GeoJsonPolygon> | null)?.coordinates?.[0];
    if (!Array.isArray(ring) || ring.length === 0) return [];

    const latLngs = ring.map(([lng, lat]) => [lat, lng]);
    const first = latLngs[0];
    const last = latLngs[latLngs.length - 1];
    const isClosed = latLngs.length > 1 && first[0] === last[0] && first[1] === last[1];

    return isClosed ? latLngs.slice(0, -1) : latLngs;
}

/**
 * Center of a territory shape.
 *
 * @param latLngs - Corners as `[latitude, longitude]`.
 * @returns The centroid, or null when the shape has fewer than 3 corners.
 */
export function getTerritoryCenter(latLngs: number[][]): TerritoryCenter | null {
    if (latLngs.length < MIN_POLYGON_POINTS) return null;

    const ring = closeRing(latLngs.map(([lat, lng]) => [lng, lat]));
    const [longitude, latitude] = centroid(polygon([ring])).geometry.coordinates;

    return { latitude, longitude };
}

/**
 * Area of a territory shape in square kilometres.
 *
 * @param latLngs - Corners as `[latitude, longitude]`.
 * @returns The area in km², or null when the shape has fewer than 3 corners.
 */
export function getTerritoryAreaKm2(latLngs: number[][]): number | null {
    if (latLngs.length < MIN_POLYGON_POINTS) return null;

    const ring = closeRing(latLngs.map(([lat, lng]) => [lng, lat]));

    return area(polygon([ring])) / 1_000_000;
}
