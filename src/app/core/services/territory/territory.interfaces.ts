/**
 * A territory as returned by `GET /api/territories`.
 *
 * @remarks
 * `ownerId` is the owning dealer's `user.userId` (the same id as the `/dealers/:id` route).
 * The territory holds no shape; its polygon lives in `/api/territory-geo-boundaries`.
 */
export interface ApiTerritory {
    /** Territory id */
    territoryId: string;
    /** Territory name */
    territoryName: string;
    /** Owning dealer's user id */
    ownerId: string;
    /** Region label, e.g. "Region 2" */
    region: string | null;
    /** State code, e.g. "CA" */
    state: string | null;
    /** Country code, e.g. "US" */
    country: string | null;
    /** Free-form metadata, e.g. `{ mapColor: 'hsl(204, 70%, 50%)' }` */
    metadata: Record<string, unknown> | null;
    /** Status id (1 = active) */
    statusId: number;
    /** ISO creation timestamp */
    createdAt: string;
    /** ISO update timestamp */
    updatedAt: string | null;
}

/** A GeoJSON polygon; every ring is a list of `[longitude, latitude]` points, closed. */
export interface GeoJsonPolygon {
    /** Always `Polygon` */
    type: 'Polygon';
    /** Rings; the first is the outer boundary */
    coordinates: number[][][];
}

/** A territory's drawn shape, as returned by `GET /api/territory-geo-boundaries`. */
export interface ApiTerritoryGeoBoundary {
    /** Boundary id; hosts link to it through `boundaryId` */
    boundaryId: string;
    /** Territory the shape belongs to */
    territoryId: string;
    /** The shape; the API may send it as an object or a JSON string */
    boundaryGeo: GeoJsonPolygon | string;
    /** Optional label, e.g. "Luzon Area" */
    label: string | null;
    /** ISO creation timestamp */
    createdAt: string;
}

/** Body of `POST /api/territories`. */
export interface CreateTerritoryDto {
    /** Territory name */
    territoryName: string;
    /** Owning dealer's user id */
    ownerId: string;
    /** Region label */
    region?: string;
    /** State */
    state?: string;
    /** Country */
    country?: string;
    /** Metadata as a JSON string, e.g. `{"mapColor":"#FFEECC"}` (the read side returns an object) */
    metadata?: string;
    /** Status id (1 = active) */
    statusId: number;
}

/** Body of `POST /api/territory-geo-boundaries`. */
export interface CreateTerritoryGeoBoundaryDto {
    /** Territory the shape belongs to */
    territoryId: string;
    /** The shape as a GeoJSON Polygon JSON string */
    boundaryGeo: string;
    /** Optional label */
    label?: string;
}

/** Query params accepted by `GET /api/territories` and `GET /api/territory-geo-boundaries`. */
export interface TerritoryQueryParams {
    /** Page number (1-indexed) */
    page?: number;
    /** Items per page */
    limit?: number;
    /** Plain-equality filters, e.g. `{ ownerId: '<userId>' }` (the `_eq` form returns nothing) */
    filters?: Record<string, string | number>;
}
