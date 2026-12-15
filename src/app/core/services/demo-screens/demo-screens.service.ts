/** Angular Imports */
import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

/** Core Imports */
import { ApiGetAllResponse, ApiSingleResponse } from '@core/services/interfaces';
import { ApiScreenInfo } from '@core/services/screens/screens.interfaces';

/** Local Imports */
import { ApiDemoScreen, AssignDemoScreenDto } from './demo-screens.interfaces';

/** Reads the demo screens and gives one to a license; the calls are a proposed contract served by the mock backend. */
@Injectable({ providedIn: 'root' })
export class DemoScreensService {
    private readonly _http = inject(HttpClient);
    private readonly _baseUrl = '/api/demo-screens';

    /** @returns Every demo screen a license can choose from. */
    public getAll(): Observable<ApiDemoScreen[]> {
        return this._http
            .get<ApiGetAllResponse<ApiDemoScreen>>(this._baseUrl)
            .pipe(map((res) => res.data));
    }

    /**
     * Gives a license a demo screen to play.
     *
     * @param licenseId - UUID of the license.
     * @param data - The demo screen to use.
     * @returns The screen the license now plays.
     */
    public assignToLicense(
        licenseId: string,
        data: AssignDemoScreenDto,
    ): Observable<ApiScreenInfo> {
        return this._http
            .post<ApiSingleResponse<ApiScreenInfo>>(`/api/licenses/${licenseId}/demo-screen`, data)
            .pipe(map((res) => res.data));
    }
}
