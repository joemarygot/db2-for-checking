/** Local Imports */
import { isMockedUrl, resolveMock } from './mock-backend.handler';
import { MockMethod } from './mock-backend.types';
import { list, single } from './mock-backend.util';

/** Simulated network latency in milliseconds. */
const MOCK_LATENCY_MS = 150;

/**
 * Parses a `fetch` request body.
 *
 * @param init - Fetch init options.
 * @returns The parsed JSON body, the raw body, or undefined.
 */
function readBody(init?: RequestInit): unknown {
    if (typeof init?.body !== 'string') return init?.body ?? undefined;
    try {
        return JSON.parse(init.body);
    } catch {
        return init.body;
    }
}

/** Routes `fetch` calls to `/api/*` and known third-party hosts through the mock routes. */
export function installMockFetch(): void {
    const realFetch: typeof fetch = window.fetch.bind(window);

    window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const rawUrl: string =
            typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        if (!isMockedUrl(rawUrl)) return realFetch(input, init);

        const method = (init?.method ?? 'GET').toUpperCase() as MockMethod;
        const { matched, body } = resolveMock(method, rawUrl, readBody(init));
        await new Promise<void>((resolve) => setTimeout(resolve, MOCK_LATENCY_MS));

        const payload: unknown = matched ? body : method === 'GET' ? list([]) : single({});
        if (payload instanceof Blob) return new Response(payload, { status: 200 });
        return new Response(JSON.stringify(payload ?? null), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
        });
    };
}
