/** Angular Imports */
import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

/** Core Imports */
import { ApiGetAllResponse, ApiSingleResponse } from '@core/services/interfaces';

/** Local Imports */
import {
    ApiChecklistTemplate,
    BulkDeleteChecklistTemplatesDto,
    CreateChecklistTemplateDto,
    UpdateChecklistTemplateDto,
} from './checklist-templates.interfaces';

/** Reads and manages installation checklist templates; the `/api/checklist-templates` endpoints are a proposed contract served by the mock backend. */
@Injectable({ providedIn: 'root' })
export class ChecklistTemplatesService {
    private readonly _http = inject(HttpClient);
    private readonly _baseUrl = '/api/checklist-templates';

    /** @returns Every saved template. */
    public getAll(): Observable<ApiChecklistTemplate[]> {
        return this._http
            .get<ApiGetAllResponse<ApiChecklistTemplate>>(this._baseUrl)
            .pipe(map((res) => res.data));
    }

    /**
     * Saves a new template.
     *
     * @param data - Name and sections of the template.
     * @returns The saved template.
     */
    public create(data: CreateChecklistTemplateDto): Observable<ApiChecklistTemplate> {
        return this._http
            .post<ApiSingleResponse<ApiChecklistTemplate>>(this._baseUrl, data)
            .pipe(map((res) => res.data));
    }

    /**
     * Renames a template, makes it the default or marks it used.
     *
     * @param id - Template id.
     * @param data - Fields to change.
     * @returns The updated template.
     */
    public update(id: string, data: UpdateChecklistTemplateDto): Observable<ApiChecklistTemplate> {
        return this._http
            .patch<ApiSingleResponse<ApiChecklistTemplate>>(`${this._baseUrl}/${id}`, data)
            .pipe(map((res) => res.data));
    }

    /**
     * Deletes one template.
     *
     * @param id - Template id.
     */
    public delete(id: string): Observable<void> {
        return this._http.delete<void>(`${this._baseUrl}/${id}`);
    }

    /**
     * Deletes several templates at once.
     *
     * @param data - Ids of the templates to delete.
     */
    public bulkDelete(data: BulkDeleteChecklistTemplatesDto): Observable<void> {
        return this._http.post<void>(`${this._baseUrl}/bulk-delete`, data);
    }
}
