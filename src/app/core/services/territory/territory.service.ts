/** Angular Imports */
import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

/** Shared Imports */
import { buildQueryParams } from '@shared/utils';

/** Local Imports */
import { ApiGetAllResponse, ApiSingleResponse } from '../interfaces/pagination.interface';
import {
    ApiTerritory,
    ApiTerritoryGeoBoundary,
    CreateTerritoryDto,
    CreateTerritoryGeoBoundaryDto,
    TerritoryQueryParams,
} from './territory.interfaces';

@Injectable({ providedIn: 'root' })
export class TerritoryService {
    /** Inject http instance for api calls. */
    private readonly _http = inject(HttpClient);

    /** Base endpoint for the territories routes (BFF proxy, never the AWS host). */
    private readonly _baseUrl = '/api/territories';

    /** Base endpoint for the territory shapes. */
    private readonly _boundariesUrl = '/api/territory-geo-boundaries';

    /**
     * Retrieves a page of territories.
     *
     * @param params - Optional pagination and plain-equality filters.
     * @returns Observable of the paginated territories.
     */
    public getAll(params?: TerritoryQueryParams): Observable<ApiGetAllResponse<ApiTerritory>> {
        return this._http.get<ApiGetAllResponse<ApiTerritory>>(this._baseUrl, {
            params: this.toQueryParams(params),
        });
    }

    /**
     * Retrieves the territory owned by a dealer.
     *
     * @param ownerId - The dealer's user id (same id as the `/dealers/:id` route).
     * @returns Observable of the dealer's first territory, or null when it has none.
     */
    public getByOwnerId(ownerId: string): Observable<ApiTerritory | null> {
        return this.getAll({ filters: { ownerId }, limit: 1 }).pipe(
            map((res) => res.data[0] ?? null),
        );
    }

    /**
     * Creates a territory.
     *
     * @param data - Name, owner, state and metadata of the territory.
     * @returns Observable of the created territory.
     */
    public create(data: CreateTerritoryDto): Observable<ApiTerritory> {
        return this._http
            .post<ApiSingleResponse<ApiTerritory>>(this._baseUrl, data)
            .pipe(map((res) => res.data));
    }

    /**
     * Retrieves the drawn shape of a territory.
     *
     * @param territoryId - Territory id.
     * @returns Observable of the territory's first shape, or null when none was saved.
     */
    public getBoundaryByTerritoryId(
        territoryId: string,
    ): Observable<ApiTerritoryGeoBoundary | null> {
        return this._http
            .get<ApiGetAllResponse<ApiTerritoryGeoBoundary>>(this._boundariesUrl, {
                params: this.toQueryParams({ filters: { territoryId }, limit: 1 }),
            })
            .pipe(map((res) => res.data[0] ?? null));
    }

    /**
     * Saves the drawn shape of a territory.
     *
     * @param data - Territory id and the GeoJSON polygon string.
     * @returns Observable of the created shape.
     */
    public createBoundary(
        data: CreateTerritoryGeoBoundaryDto,
    ): Observable<ApiTerritoryGeoBoundary> {
        return this._http
            .post<ApiSingleResponse<ApiTerritoryGeoBoundary>>(this._boundariesUrl, data)
            .pipe(map((res) => res.data));
    }

    /**
     * Builds the query params; `filters` goes out as one JSON string of plain-equality pairs.
     *
     * @param params - Pagination and filters.
     * @returns The http params.
     */
    private toQueryParams(params?: TerritoryQueryParams): HttpParams {
        const { filters, ...rest } = params ?? {};
        const queryParams = buildQueryParams(rest);

        return filters && Object.keys(filters).length > 0
            ? queryParams.set('filters', JSON.stringify(filters))
            : queryParams;
    }
}
