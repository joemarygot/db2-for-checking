/** Angular Imports */
import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

/** Core Imports */
import { ApiSingleResponse } from '@core/services/interfaces';

/** Local Imports */
import { ApiAppFavorites, ApiAppRegistry, SaveAppFavoritesDto } from './app-switcher.interfaces';

/**
 * Reads the NTV360 app registry and saves the user's pinned apps.
 *
 * @remarks The `/api/apps` and `/api/me/app-favorites` calls are a proposed contract served by
 * the mock backend; confirm it against the registry API before connecting.
 */
@Injectable({ providedIn: 'root' })
export class AppSwitcherService {
    private readonly _http = inject(HttpClient);
    private readonly _appsUrl = '/api/apps';
    private readonly _favoritesUrl = '/api/me/app-favorites';

    /** @returns Categories, apps the user can open, and the default favorites. */
    public getRegistry(): Observable<ApiAppRegistry> {
        return this._http
            .get<ApiSingleResponse<ApiAppRegistry>>(this._appsUrl)
            .pipe(map((response) => response.data));
    }

    /** @returns The user's pinned app ids, in order. */
    public getFavorites(): Observable<ApiAppFavorites> {
        return this._http
            .get<ApiSingleResponse<ApiAppFavorites>>(this._favoritesUrl)
            .pipe(map((response) => response.data));
    }

    /**
     * Saves the pinned apps.
     *
     * @param data - Pinned app ids, in order.
     * @returns The saved favorites.
     */
    public saveFavorites(data: SaveAppFavoritesDto): Observable<ApiAppFavorites> {
        return this._http
            .put<ApiSingleResponse<ApiAppFavorites>>(this._favoritesUrl, data)
            .pipe(map((response) => response.data));
    }
}
