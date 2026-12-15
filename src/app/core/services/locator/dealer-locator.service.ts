/** Angular Imports */
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

/** Local Imports */
import { ApiSingleResponse } from '../interfaces';
import { ApiLocatorTerritory } from './dealer-locator.interfaces';

/** Territories of the signed-in dealer. Uncached, so screen health is always current. */
@Injectable({ providedIn: 'root' })
export class DealerLocatorService {
    /** Angular HTTP client. */
    private readonly _http = inject(HttpClient);

    /** Base endpoint of the Locator. */
    private readonly _baseUrl = '/api/locator';

    /**
     * Loads the dealer's territories with their hosts and license states.
     *
     * @returns The territories.
     */
    public getMyTerritories(): Observable<ApiLocatorTerritory[]> {
        return this._http
            .get<ApiSingleResponse<ApiLocatorTerritory[]>>(`${this._baseUrl}/my-territories`)
            .pipe(map((res) => res.data));
    }
}
