/** Angular Imports */
import { HttpParams } from '@angular/common/http';

/** Shared Imports */
import { QueryFilter } from '@shared/interfaces';

/** HTTP verbs the mock backend can route. */
export type MockMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** Request view handed to a mock route handler. */
export interface MockRequest {
    /** Upper-cased HTTP verb. */
    method: MockMethod;
    /** Request path without the query string, for example `/api/licenses/abc`. */
    path: string;
    /** Values captured from `:name` segments of the route path. */
    params: Record<string, string>;
    /** Merged query string and `HttpParams`. */
    query: HttpParams;
    /** Parsed request body. */
    body: unknown;
    /** Parsed `filters` query value, or null when absent. */
    filters: QueryFilter | null;
}

/** Single mock route definition. */
export interface MockRoute {
    /** HTTP verb to match. */
    method: MockMethod;
    /** Path pattern such as `/api/licenses/:id`. First matching route wins. */
    path: string;
    /** Simulated latency in milliseconds; the interceptor default applies when omitted. */
    latencyMs?: number;
    /** Returns the response body. */
    handler: (req: MockRequest) => unknown;
}

/** Returned by a mock handler to answer with an HTTP error instead of a body. */
export class MockHttpError {
    /** HTTP status of the error response. */
    public readonly status: number;
    /** Body of the error response. */
    public readonly body: unknown;

    /**
     * Creates the error answer.
     *
     * @param status - HTTP status of the error response.
     * @param body - Body of the error response.
     */
    constructor(status: number, body: unknown = null) {
        this.status = status;
        this.body = body;
    }
}
