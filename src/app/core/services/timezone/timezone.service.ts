/** Angular Imports */
import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, shareReplay, tap } from 'rxjs';

/** Shared Imports */
import { Logger } from '@shared/utils';

/** Core Imports */
import { EnvironmentService } from '../environment/environment.service';
import { ApiGetAllResponse, ApiSingleResponse } from '../interfaces';

/** Local Imports */
import { ApiTimezone, ApiTimezoneDbResponse } from './timezone.interfaces';

/**
 * THIRD-PARTY API — TimezoneDB (`https://api.timezonedb.com`).
 *
 * @remarks
 * Not routed through our BFF proxy; called directly. The API key comes from the runtime
 * env config (`timezoneKey`), served by the SSR server — not embedded in the bundle.
 */
const TIMEZONEDB_BASE_URL = 'https://api.timezonedb.com/v2.1/get-time-zone';

/**
 * Maps a US standard-time abbreviation (TimezoneDB `nextAbbreviation`) to the backend
 * `timezoneName`. `MST` always resolves to `US/Mountain` (US/Arizona is not disambiguated).
 */
const ABBREVIATION_TO_TIMEZONE_NAME: Record<string, string> = {
    EST: 'US/Eastern',
    CST: 'US/Central',
    MST: 'US/Mountain',
    PST: 'US/Pacific',
    AKST: 'US/Alaska',
    UTC: 'UTC',
    GMT: 'UTC',
};

/**
 * Service for fetching timezone data from the backend.
 *
 * @remarks
 * All requests go through the BFF proxy (`/api/...`) which forwards
 * them to the AWS backend. The result is cached via `shareReplay(1)`
 * since timezones rarely change during a session.
 *
 * @example
 * ```typescript
 * private readonly _timezoneService = inject(TimezoneService);
 *
 * this._timezoneService.getAll().subscribe(res => {
 *     console.log(res.data); // ApiTimezone[]
 * });
 * ```
 */
@Injectable({ providedIn: 'root' })
export class TimezoneService {
    /**
     * Angular HTTP client for API communication.
     */
    private readonly _http = inject(HttpClient);

    /** Runtime env config — source of the TimezoneDB API key. */
    private readonly _env = inject(EnvironmentService);

    /**
     * Base URL for the timezones API endpoint.
     * Routed through the BFF proxy in `server.ts`.
     */
    private readonly _baseUrl = '/api/timezones';

    /**
     * Cached observable for timezone data.
     * Uses shareReplay(1) to avoid redundant API calls.
     */
    private _cachedTimezones$: Observable<ApiGetAllResponse<ApiTimezone>> | null = null;

    /**
     * Per-id cache of single timezone lookups.
     * Uses shareReplay(1) to avoid redundant API calls.
     */
    private readonly _cachedTimezoneById = new Map<
        number,
        Observable<ApiSingleResponse<ApiTimezone>>
    >();

    /**
     * Retrieves all timezones from the backend.
     * The result is cached for the lifetime of the service instance.
     *
     * @returns Observable of timezone list response
     */
    public getAll(): Observable<ApiGetAllResponse<ApiTimezone>> {
        if (!this._cachedTimezones$) {
            this._cachedTimezones$ = this._http
                .get<ApiGetAllResponse<ApiTimezone>>(this._baseUrl)
                .pipe(shareReplay({ bufferSize: 1, refCount: true }));
        }
        return this._cachedTimezones$;
    }

    /**
     * Retrieves a single timezone by its numeric id.
     * The result is cached per id for the lifetime of the service instance.
     *
     * @param id - The numeric id of the timezone.
     * @returns Observable of the timezone record.
     */
    public getById(id: number): Observable<ApiSingleResponse<ApiTimezone>> {
        let cached$ = this._cachedTimezoneById.get(id);
        if (!cached$) {
            cached$ = this._http
                .get<ApiSingleResponse<ApiTimezone>>(`${this._baseUrl}/${id}`)
                .pipe(shareReplay({ bufferSize: 1, refCount: true }));
            this._cachedTimezoneById.set(id, cached$);
        }
        return cached$;
    }

    /**
     * Resolves the timezone for a geographic position via TimezoneDB.
     *
     * @remarks
     * THIRD-PARTY API — hits `https://api.timezonedb.com` directly (not the BFF proxy).
     * Used to auto-fill the timezone from a host's latitude/longitude.
     *
     * @param lat - Latitude in decimal degrees.
     * @param lng - Longitude in decimal degrees.
     * @returns Observable of the TimezoneDB lookup response.
     */
    public getByPosition(lat: number, lng: number): Observable<ApiTimezoneDbResponse> {
        const params = new HttpParams()
            .set('key', this._env.config.timezoneKey)
            .set('format', 'json')
            .set('by', 'position')
            .set('lat', lat)
            .set('lng', lng);

        return this._http.get<ApiTimezoneDbResponse>(TIMEZONEDB_BASE_URL, { params });
    }

    /**
     * Resolves a position to a backend `timezoneName` via TimezoneDB.
     *
     * @remarks
     * Maps the standard-time abbreviation (`nextAbbreviation`, falling back to
     * `abbreviation`) through {@link ABBREVIATION_TO_TIMEZONE_NAME}, e.g. `CST` → `US/Central`.
     *
     * @param lat - Latitude in decimal degrees.
     * @param lng - Longitude in decimal degrees.
     * @returns Observable of the matching `timezoneName`, or `null` when unresolved.
     */
    public getTimezoneNameByPosition(lat: number, lng: number): Observable<string | null> {
        return this.getByPosition(lat, lng).pipe(
            tap((response) =>
                Logger.log('TimezoneService', 'TimezoneDB response for', { lat, lng }, response),
            ),
            map((response) => {
                if (response?.status !== 'OK') return null;
                const abbreviation = (
                    response.nextAbbreviation ||
                    response.abbreviation ||
                    ''
                ).toUpperCase();
                const timezoneName = ABBREVIATION_TO_TIMEZONE_NAME[abbreviation] ?? null;
                Logger.log(
                    'TimezoneService',
                    `Resolved abbreviation "${abbreviation}" ->`,
                    timezoneName,
                );
                return timezoneName;
            }),
        );
    }
}
