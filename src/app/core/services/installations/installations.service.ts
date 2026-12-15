/** Angular Imports */
import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, tap } from 'rxjs';

/** Core Imports */
import { ApiGetAllResponse } from '@core/services/interfaces';
import { ApiLicense } from '@core/services/licenses/licenses.interfaces';
import { LicensesService } from '@core/services/licenses/licenses.service';

/** Local Imports */
import { ApiInstallation, RescheduleInstallationDto } from './installations.interfaces';

/**
 * Reads the installations shown on the Installations page and moves them to another day.
 * `GET /api/installations` is a proposed contract served by the mock backend; rescheduling reuses
 * the existing `PATCH /api/licenses/:id`.
 */
@Injectable({ providedIn: 'root' })
export class InstallationsService {
    /** HTTP client. */
    private readonly _http = inject(HttpClient);

    /** Licenses service, whose cache is cleared after a reschedule. */
    private readonly _licensesService = inject(LicensesService);

    /** Installations endpoint. */
    private readonly _baseUrl = '/api/installations';

    /** Licenses endpoint, used to save a new installation date. */
    private readonly _licensesUrl = '/api/licenses';

    /**
     * Fetches every installation visible to the signed-in user.
     *
     * @returns The installations.
     */
    public getAll(): Observable<ApiInstallation[]> {
        return this._http
            .get<ApiGetAllResponse<ApiInstallation>>(this._baseUrl)
            .pipe(map((response) => response.data));
    }

    /**
     * Moves a license's installation to another day.
     *
     * @param licenseId - License being rescheduled.
     * @param data - The new installation date.
     * @returns The updated license.
     */
    public reschedule(licenseId: string, data: RescheduleInstallationDto): Observable<ApiLicense> {
        return this._http
            .patch<ApiLicense>(`${this._licensesUrl}/${licenseId}`, data)
            .pipe(tap(() => this._licensesService.clearCache(licenseId)));
    }
}
