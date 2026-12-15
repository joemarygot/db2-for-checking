/** Angular Imports */
import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

/** Local Imports */
import { ApiSingleResponse } from '../interfaces';
import {
    ApiAdReading,
    ApiContentOwnership,
    ApiContentScan,
    ReadAdsDto,
    ScanContentDto,
    UpdateContentOwnershipDto,
} from './media-ownership.interfaces';

/** Who each media file is for, and what can be read from an ad. Uncached. */
@Injectable({ providedIn: 'root' })
export class MediaOwnershipService {
    /** Angular HTTP client. */
    private readonly _http = inject(HttpClient);

    /** Base endpoint of content ownership. */
    private readonly _baseUrl = '/api/content-ownership';

    /**
     * Loads the owner of each listed file.
     *
     * @param contentIds - Content ids.
     * @returns One record per id.
     */
    public getOwnership(contentIds: string[]): Observable<ApiContentOwnership[]> {
        return this._http
            .get<ApiSingleResponse<ApiContentOwnership[]>>(this._baseUrl, {
                params: new HttpParams().set('contentIds', contentIds.join(',')),
            })
            .pipe(map((res) => res.data));
    }

    /**
     * Sets who a file is for.
     *
     * @param contentId - Content id.
     * @param body - New owner.
     * @returns The saved record.
     */
    public setOwnership(
        contentId: string,
        body: UpdateContentOwnershipDto,
    ): Observable<ApiContentOwnership> {
        return this._http
            .put<ApiSingleResponse<ApiContentOwnership>>(`${this._baseUrl}/${contentId}`, body)
            .pipe(map((res) => res.data));
    }

    /**
     * Reads business details from ads.
     *
     * @param body - File names.
     * @returns One reading per file, in the same order.
     */
    public readAds(body: ReadAdsDto): Observable<ApiAdReading[]> {
        return this._http
            .post<ApiSingleResponse<ApiAdReading[]>>(`${this._baseUrl}/read`, body)
            .pipe(map((res) => res.data));
    }

    /**
     * Scans one uploaded file for the business it advertises or the host it belongs to.
     *
     * @param body - Dealer, file name and file address.
     * @returns What was found in the file.
     */
    public scanContent(body: ScanContentDto): Observable<ApiContentScan> {
        return this._http
            .post<ApiSingleResponse<ApiContentScan>>(`${this._baseUrl}/scan`, body)
            .pipe(map((res) => res.data));
    }
}
