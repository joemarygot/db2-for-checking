/** Angular Imports */
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

/** Local Imports */
import { ApiSingleResponse } from '../interfaces';
import {
    ApiLocatorAdminTerritory,
    ApiLocatorDealer,
    CreateLocatorTerritoryDto,
    MergeLocatorTerritoriesDto,
    UnassignLocatorTerritoriesDto,
    UpdateLocatorTerritoryDto,
} from './locator.interfaces';

/** Dealers and territories of the Super Admin Locator. Uncached, so screen health is current. */
@Injectable({ providedIn: 'root' })
export class LocatorService {
    /** Angular HTTP client. */
    private readonly _http = inject(HttpClient);

    /** Base endpoint of the Locator. */
    private readonly _baseUrl = '/api/locator';

    /**
     * Loads every dealer with its counts.
     *
     * @returns The dealers.
     */
    public getDealers(): Observable<ApiLocatorDealer[]> {
        return this._http
            .get<ApiSingleResponse<ApiLocatorDealer[]>>(`${this._baseUrl}/dealers`)
            .pipe(map((res) => res.data));
    }

    /**
     * Loads every territory with its hosts and license states.
     *
     * @returns The territories.
     */
    public getTerritories(): Observable<ApiLocatorAdminTerritory[]> {
        return this._http
            .get<ApiSingleResponse<ApiLocatorAdminTerritory[]>>(`${this._baseUrl}/territories`)
            .pipe(map((res) => res.data));
    }

    /**
     * Creates a territory from a drawn outline.
     *
     * @param data - Name, owner and outline.
     * @returns The new territory.
     */
    public create(data: CreateLocatorTerritoryDto): Observable<ApiLocatorAdminTerritory> {
        return this._http
            .post<ApiSingleResponse<ApiLocatorAdminTerritory>>(`${this._baseUrl}/territories`, data)
            .pipe(map((res) => res.data));
    }

    /**
     * Renames, reshapes, assigns or unassigns a territory.
     *
     * @param id - Territory id.
     * @param data - Fields to change.
     * @returns The changed territory.
     */
    public update(
        id: string,
        data: UpdateLocatorTerritoryDto,
    ): Observable<ApiLocatorAdminTerritory> {
        return this._http
            .patch<ApiSingleResponse<ApiLocatorAdminTerritory>>(
                `${this._baseUrl}/territories/${id}`,
                data,
            )
            .pipe(map((res) => res.data));
    }

    /**
     * Deletes a territory.
     *
     * @param id - Territory id.
     * @returns The id of the deleted territory.
     */
    public delete(id: string): Observable<string> {
        return this._http
            .delete<ApiSingleResponse<string>>(`${this._baseUrl}/territories/${id}`)
            .pipe(map((res) => res.data));
    }

    /**
     * Merges territories into one.
     *
     * @param data - Territories, name and colour.
     * @returns The merged territory.
     */
    public merge(data: MergeLocatorTerritoriesDto): Observable<ApiLocatorAdminTerritory> {
        return this._http
            .post<ApiSingleResponse<ApiLocatorAdminTerritory>>(
                `${this._baseUrl}/territories/merge`,
                data,
            )
            .pipe(map((res) => res.data));
    }

    /**
     * Removes the dealers from several territories.
     *
     * @param data - Territories to unassign.
     * @returns The changed territories.
     */
    public unassign(data: UnassignLocatorTerritoriesDto): Observable<ApiLocatorAdminTerritory[]> {
        return this._http
            .post<ApiSingleResponse<ApiLocatorAdminTerritory[]>>(
                `${this._baseUrl}/territories/unassign`,
                data,
            )
            .pipe(map((res) => res.data));
    }
}
