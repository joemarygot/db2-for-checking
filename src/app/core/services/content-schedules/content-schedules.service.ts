/** Angular Imports */
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';

/** Third Party Imports */
import { map, Observable } from 'rxjs';

/** Core Imports */
import { ApiGetAllResponse, ApiSingleResponse } from '@core/services/interfaces';

/** Local Imports */
import { ApiContentSchedule, CreateContentScheduleDto } from './content-schedules.interfaces';

/** Reads and saves the named schedules a playlist content can play on; the `/api/content-schedules` endpoints are a proposed contract served by the mock backend. */
@Injectable({ providedIn: 'root' })
export class ContentSchedulesService {
    /** HTTP client */
    private readonly _http = inject(HttpClient);

    /** Endpoint root */
    private readonly _baseUrl = '/api/content-schedules';

    /** @returns Every saved schedule. */
    public getAll(): Observable<ApiContentSchedule[]> {
        return this._http
            .get<ApiGetAllResponse<ApiContentSchedule>>(this._baseUrl)
            .pipe(map((res) => res.data));
    }

    /**
     * Saves a new schedule.
     *
     * @param data - The schedule's name and play window.
     * @returns The saved schedule.
     */
    public create(data: CreateContentScheduleDto): Observable<ApiContentSchedule> {
        return this._http
            .post<ApiSingleResponse<ApiContentSchedule>>(this._baseUrl, data)
            .pipe(map((res) => res.data));
    }
}
