/** Angular Imports */
import { HttpParams } from '@angular/common/http';

/** Local Imports */
import { MOCK_EXTERNAL_HOSTS } from './external.mock';
import { MockMethod, MockRequest, MockRoute } from './mock-backend.types';
import { MOCK_ROUTES } from './mock-routes';

/** Result of resolving a request against the mock routes. */
export interface MockResolution {
    /** Whether a mock route produced the body. */
    matched: boolean;
    /** Response body, undefined when nothing matched. */
    body: unknown;
    /** Latency the matched route asks for, if any. */
    latencyMs?: number;
}

/**
 * Tells whether a URL is answered by the mock backend instead of the network.
 *
 * @param rawUrl - Request URL, absolute or relative.
 * @returns True for `/api/*` paths and the known third-party hosts.
 */
export function isMockedUrl(rawUrl: string): boolean {
    if (rawUrl.startsWith('/api/')) return true;
    try {
        return MOCK_EXTERNAL_HOSTS.includes(new URL(rawUrl).hostname);
    } catch {
        return false;
    }
}

/**
 * Matches a route path with `:name` segments against a request.
 *
 * @param route - Route definition.
 * @param method - Request verb.
 * @param path - Request path.
 * @returns Captured params, or null when the route does not match.
 */
function matchRoute(
    route: MockRoute,
    method: MockMethod,
    path: string,
): Record<string, string> | null {
    if (route.method !== method) return null;
    const names: string[] = [];
    const pattern = route.path.replace(/:([A-Za-z0-9_]+)/g, (_m, name: string) => {
        names.push(name);
        return '([^/]+)';
    });
    const match = new RegExp(`^${pattern}/?$`).exec(path);
    if (!match) return null;
    return Object.fromEntries(names.map((name, i) => [name, decodeURIComponent(match[i + 1])]));
}

/**
 * Parses the `filters` query value.
 *
 * @param raw - Raw query value.
 * @returns Parsed filter tree, or null.
 */
function parseFilters(raw: string | null): MockRequest['filters'] {
    if (!raw) return null;
    try {
        return JSON.parse(raw) as MockRequest['filters'];
    } catch {
        return null;
    }
}

/**
 * Resolves a request against the registered mock routes.
 *
 * @param method - Request verb.
 * @param rawUrl - Request URL, absolute or relative.
 * @param body - Parsed request body.
 * @param extraParams - Query params supplied outside the URL, such as `HttpClient` params.
 * @returns The match flag and response body.
 */
export function resolveMock(
    method: MockMethod,
    rawUrl: string,
    body: unknown,
    extraParams?: HttpParams,
): MockResolution {
    const url = new URL(rawUrl, 'http://mock.local');
    let query = new HttpParams({ fromString: url.search.replace(/^\?/, '') });
    extraParams?.keys().forEach((key) => {
        query = query.set(key, extraParams.get(key) as string);
    });

    for (const route of MOCK_ROUTES) {
        const params = matchRoute(route, method, url.pathname);
        if (!params) continue;
        return {
            matched: true,
            latencyMs: route.latencyMs,
            body: route.handler({
                method,
                path: url.pathname,
                params,
                query,
                body,
                filters: parseFilters(query.get('filters')),
            }),
        };
    }
    return { matched: false, body: undefined };
}
