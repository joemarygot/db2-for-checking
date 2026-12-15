/** Angular Imports */
import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

/** Core Imports */
import { ApiGetAllResponse, ApiSingleResponse } from '@core/services/interfaces';

/** Local Imports */
import {
    ApiTag,
    ApiTagAssignment,
    ApiTagStat,
    ClearAssignmentsDto,
    ClearAssignmentsResult,
    DeleteTagResult,
    SaveTagDto,
    SetAssignmentTagsDto,
} from './tags.interfaces';

/**
 * @description Reads and manages tags and the records they are assigned to.
 * @remarks The `/api/tags` endpoints are a proposed contract served by the mock backend;
 * confirm it against the real API before connecting.
 * @example this._tagsService.getTags().subscribe((tags) => this.tags.set(tags));
 */
@Injectable({ providedIn: 'root' })
export class TagsService {
    private readonly _http = inject(HttpClient);
    private readonly _baseUrl = '/api/tags';

    /** @returns Every tag with its usage total. */
    public getTags(): Observable<ApiTag[]> {
        return this._http
            .get<ApiGetAllResponse<ApiTag>>(this._baseUrl)
            .pipe(map((response) => response.data));
    }

    /** @returns Every record that can carry tags. */
    public getAssignments(): Observable<ApiTagAssignment[]> {
        return this._http
            .get<ApiGetAllResponse<ApiTagAssignment>>(`${this._baseUrl}/assignments`)
            .pipe(map((response) => response.data));
    }

    /** @returns Tagged-record counts per kind. */
    public getStats(): Observable<ApiTagStat[]> {
        return this._http
            .get<ApiGetAllResponse<ApiTagStat>>(`${this._baseUrl}/stats`)
            .pipe(map((response) => response.data));
    }

    /**
     * Creates a tag.
     *
     * @param data - Name and colour.
     * @returns The created tag.
     */
    public create(data: SaveTagDto): Observable<ApiTag> {
        return this._http
            .post<ApiSingleResponse<ApiTag>>(this._baseUrl, data)
            .pipe(map((response) => response.data));
    }

    /**
     * Updates a tag.
     *
     * @param tagId - Tag to update.
     * @param data - Name and colour.
     * @returns The updated tag.
     */
    public update(tagId: string, data: SaveTagDto): Observable<ApiTag> {
        return this._http
            .put<ApiSingleResponse<ApiTag>>(`${this._baseUrl}/${tagId}`, data)
            .pipe(map((response) => response.data));
    }

    /**
     * Deletes a tag and removes it from every record.
     *
     * @param tagId - Tag to delete.
     * @returns Completion of the request.
     */
    public delete(tagId: string): Observable<DeleteTagResult> {
        return this._http
            .delete<ApiSingleResponse<DeleteTagResult>>(`${this._baseUrl}/${tagId}`)
            .pipe(map((response) => response.data));
    }

    /**
     * Replaces the tags of one record.
     *
     * @param assignmentId - Record to update.
     * @param tagIds - Tags the record should have.
     * @returns Completion of the request.
     */
    public setAssignmentTags(assignmentId: string, tagIds: string[]): Observable<ApiTagAssignment> {
        const body: SetAssignmentTagsDto = { tagIds };
        return this._http
            .put<ApiSingleResponse<ApiTagAssignment>>(
                `${this._baseUrl}/assignments/${assignmentId}`,
                body,
            )
            .pipe(map((response) => response.data));
    }

    /**
     * Removes every non-system tag from the given records.
     *
     * @param assignmentIds - Records to clear.
     * @returns Completion of the request.
     */
    public clearAssignments(assignmentIds: string[]): Observable<ClearAssignmentsResult> {
        const body: ClearAssignmentsDto = { assignmentIds };
        return this._http
            .post<ApiSingleResponse<ClearAssignmentsResult>>(
                `${this._baseUrl}/assignments/clear`,
                body,
            )
            .pipe(map((response) => response.data));
    }
}
