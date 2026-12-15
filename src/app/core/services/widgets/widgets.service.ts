/** Angular Imports */
import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

/** Core Imports */
import { ApiGetAllResponse, ApiSingleResponse } from '@core/services/interfaces';

/** Shared Imports */
import { buildQueryParams } from '@shared/utils';

/** Local Imports */
import {
    ApiWidget,
    ApiWidgetFeed,
    ApiWidgetTemplate,
    CreateWidgetFeedDto,
    UpdateWidgetFeedDto,
    WidgetFeedQueryParams,
    WidgetKind,
} from './widgets.interfaces';

/** Reads the widget catalog and creates and edits the feeds dealers build from it. */
@Injectable({ providedIn: 'root' })
export class WidgetsService {
    private readonly _http = inject(HttpClient);

    /** Base address of the widget calls. */
    private readonly _baseUrl = '/api/widgets';

    /**
     * Reads the widget catalog.
     *
     * @returns Every widget, with counts scoped to the signed-in user.
     */
    public getAll(): Observable<ApiWidget[]> {
        return this._http
            .get<ApiGetAllResponse<ApiWidget>>(this._baseUrl)
            .pipe(map((response) => response.data));
    }

    /**
     * Reads the templates of a widget kind.
     *
     * @param kind - Weather or News.
     * @returns The templates.
     */
    public getTemplates(
        kind: Extract<WidgetKind, 'weather' | 'news'>,
    ): Observable<ApiWidgetTemplate[]> {
        return this._http
            .get<ApiGetAllResponse<ApiWidgetTemplate>>(`${this._baseUrl}/templates`, {
                params: buildQueryParams({ filters: { kind: { _eq: kind } } }),
            })
            .pipe(map((response) => response.data));
    }

    /**
     * Reads feeds. A dealer only ever gets their own.
     *
     * @param params - Optional kind and dealer filters.
     * @returns The feeds, newest first.
     */
    public getFeeds(params: WidgetFeedQueryParams = {}): Observable<ApiWidgetFeed[]> {
        const filters: Record<string, unknown> = {};
        if (params.kind) filters['kind'] = { _eq: params.kind };
        if (params.dealerId) filters['dealerId'] = { _eq: params.dealerId };
        return this._http
            .get<ApiGetAllResponse<ApiWidgetFeed>>(`${this._baseUrl}/feeds`, {
                params: buildQueryParams({ filters }),
            })
            .pipe(map((response) => response.data));
    }

    /**
     * Reads one feed.
     *
     * @param feedId - Feed to read.
     * @returns The feed.
     */
    public getFeed(feedId: string): Observable<ApiWidgetFeed> {
        return this._http
            .get<ApiSingleResponse<ApiWidgetFeed>>(`${this._baseUrl}/feeds/${feedId}`)
            .pipe(map((response) => response.data));
    }

    /**
     * Creates a feed.
     *
     * @param data - The feed setup.
     * @returns The created feed.
     */
    public createFeed(data: CreateWidgetFeedDto): Observable<ApiWidgetFeed> {
        return this._http
            .post<ApiSingleResponse<ApiWidgetFeed>>(`${this._baseUrl}/feeds`, data)
            .pipe(map((response) => response.data));
    }

    /**
     * Saves changes to a feed.
     *
     * @param feedId - Feed to change.
     * @param data - The new setup.
     * @returns The saved feed.
     */
    public updateFeed(feedId: string, data: UpdateWidgetFeedDto): Observable<ApiWidgetFeed> {
        return this._http
            .patch<ApiSingleResponse<ApiWidgetFeed>>(`${this._baseUrl}/feeds/${feedId}`, data)
            .pipe(map((response) => response.data));
    }
}
