/** Angular Imports */
import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

/** Core Imports */
import { ApiGetAllResponse, ApiSingleResponse } from '@core/services/interfaces';

/** Local Imports */
import {
    ApiGlobalSettings,
    ApiPlayerSummary,
    ApiReferenceItem,
    DeleteReferenceDto,
    DeleteReferenceResult,
    FleetAction,
    FleetActionResult,
    ReferenceKind,
    ReferenceValuesByKind,
    SaveGlobalSettingsDto,
    SaveReferenceDto,
    SendScriptDto,
    SendScriptResult,
} from './admin-tools.interfaces';

/**
 * @description Fleet actions, global settings and reference data for administrators.
 * @remarks The `/api/tools` endpoints are a proposed contract served by the mock backend.
 * A real implementation must authorize Super Admins on the server and audit every call,
 * since fleet actions and scripts affect all players.
 * @example this._toolsService.getPlayers().subscribe((players) => this.players.set(players));
 */
@Injectable({ providedIn: 'root' })
export class AdminToolsService {
    private readonly _http = inject(HttpClient);
    private readonly _baseUrl = '/api/tools';

    /** @returns Player counts. */
    public getPlayers(): Observable<ApiPlayerSummary> {
        return this._http
            .get<ApiSingleResponse<ApiPlayerSummary>>(`${this._baseUrl}/players`)
            .pipe(map((response) => response.data));
    }

    /** @returns Global settings. */
    public getSettings(): Observable<ApiGlobalSettings> {
        return this._http
            .get<ApiSingleResponse<ApiGlobalSettings>>(`${this._baseUrl}/settings`)
            .pipe(map((response) => response.data));
    }

    /**
     * @param data - New settings.
     * @returns Completion of the request.
     */
    public saveSettings(data: SaveGlobalSettingsDto): Observable<ApiGlobalSettings> {
        return this._http
            .put<ApiSingleResponse<ApiGlobalSettings>>(`${this._baseUrl}/settings`, data)
            .pipe(map((response) => response.data));
    }

    /**
     * @param action - Action to run on every online player.
     * @returns Completion of the request.
     */
    public runAction(action: FleetAction): Observable<FleetActionResult> {
        return this._http
            .post<ApiSingleResponse<FleetActionResult>>(`${this._baseUrl}/actions/${action}`, {})
            .pipe(map((response) => response.data));
    }

    /**
     * @param script - Script to send to every online player.
     * @returns Completion of the request.
     */
    public sendScript(script: string): Observable<SendScriptResult> {
        const body: SendScriptDto = { script };
        return this._http
            .post<ApiSingleResponse<SendScriptResult>>(`${this._baseUrl}/script`, body)
            .pipe(map((response) => response.data));
    }

    /**
     * @param kind - Reference list to read.
     * @returns Its records.
     */
    public getReference<K extends ReferenceKind>(kind: K): Observable<ApiReferenceItem<K>[]> {
        return this._http
            .get<ApiGetAllResponse<ApiReferenceItem<K>>>(`${this._baseUrl}/reference/${kind}`)
            .pipe(map((response) => response.data));
    }

    /**
     * Creates a record, or updates it when an id is given.
     *
     * @param kind - Reference list.
     * @param values - Text fields.
     * @param itemId - Record to update.
     * @returns Completion of the request.
     */
    public saveReference<K extends ReferenceKind>(
        kind: K,
        values: ReferenceValuesByKind[K],
        itemId?: string,
    ): Observable<ApiReferenceItem<K>> {
        const url = `${this._baseUrl}/reference/${kind}`;
        const body: SaveReferenceDto<K> = { values };
        const request = itemId
            ? this._http.put<ApiSingleResponse<ApiReferenceItem<K>>>(`${url}/${itemId}`, body)
            : this._http.post<ApiSingleResponse<ApiReferenceItem<K>>>(url, body);

        return request.pipe(map((response) => response.data));
    }

    /**
     * @param kind - Reference list.
     * @param itemIds - Records to delete.
     * @returns Completion of the request.
     */
    public deleteReference(
        kind: ReferenceKind,
        itemIds: string[],
    ): Observable<DeleteReferenceResult> {
        const body: DeleteReferenceDto = { itemIds };
        return this._http
            .post<ApiSingleResponse<DeleteReferenceResult>>(
                `${this._baseUrl}/reference/${kind}/delete`,
                body,
            )
            .pipe(map((response) => response.data));
    }
}
