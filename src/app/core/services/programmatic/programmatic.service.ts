/** Angular Imports */
import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

/** Core Imports */
import { ApiGetAllResponse, ApiSingleResponse } from '@core/services/interfaces';

/** Local Imports */
import {
    ApiVendor,
    DeleteVendorsDto,
    DeleteVendorsResult,
    SaveVendorDto,
    SetVendorActiveDto,
} from './programmatic.interfaces';

/**
 * @description Manages the programmatic ad vendors.
 * @remarks The `/api/programmatic` endpoints are a proposed contract served by the mock
 * backend. A real implementation must authorize Super Admins on the server, since vendor
 * changes affect every dealer host.
 * @example this._programmaticService.getVendors().subscribe((list) => this.vendors.set(list));
 */
@Injectable({ providedIn: 'root' })
export class ProgrammaticService {
    private readonly _http = inject(HttpClient);
    private readonly _baseUrl = '/api/programmatic/vendors';

    /** @returns Every vendor. */
    public getVendors(): Observable<ApiVendor[]> {
        return this._http
            .get<ApiGetAllResponse<ApiVendor>>(this._baseUrl)
            .pipe(map((response) => response.data));
    }

    /**
     * Creates a vendor, or updates it when an id is given.
     *
     * @param data - Vendor details.
     * @param vendorId - Vendor to update.
     * @returns Completion of the request.
     */
    public save(data: SaveVendorDto, vendorId?: string): Observable<ApiVendor> {
        const request = vendorId
            ? this._http.put<ApiSingleResponse<ApiVendor>>(`${this._baseUrl}/${vendorId}`, data)
            : this._http.post<ApiSingleResponse<ApiVendor>>(this._baseUrl, data);

        return request.pipe(map((response) => response.data));
    }

    /**
     * @param vendorId - Vendor to change.
     * @param isActive - New state.
     * @returns Completion of the request.
     */
    public setActive(vendorId: string, isActive: boolean): Observable<ApiVendor> {
        const body: SetVendorActiveDto = { isActive };
        return this._http
            .patch<ApiSingleResponse<ApiVendor>>(`${this._baseUrl}/${vendorId}`, body)
            .pipe(map((response) => response.data));
    }

    /**
     * @param vendorIds - Vendors to delete.
     * @returns Completion of the request.
     */
    public delete(vendorIds: string[]): Observable<DeleteVendorsResult> {
        const body: DeleteVendorsDto = { vendorIds };
        return this._http
            .post<ApiSingleResponse<DeleteVendorsResult>>(`${this._baseUrl}/delete`, body)
            .pipe(map((response) => response.data));
    }
}
