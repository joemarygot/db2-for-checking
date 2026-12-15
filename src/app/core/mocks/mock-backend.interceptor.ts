/** Angular Imports */
import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { of, throwError, timer } from 'rxjs';
import { delay, switchMap } from 'rxjs/operators';

/** Local Imports */
import { isMockedUrl, resolveMock } from './mock-backend.handler';
import { MockHttpError, MockMethod } from './mock-backend.types';
import { list, single } from './mock-backend.util';

/** Simulated network latency in milliseconds. */
const MOCK_LATENCY_MS = 150;

/** Answers every `/api/*` request from in-memory mock data so the app runs with no backend. */
export const mockBackendInterceptor: HttpInterceptorFn = (req, next) => {
    if (!isMockedUrl(req.url)) return next(req);

    const method = req.method.toUpperCase() as MockMethod;
    const { matched, body, latencyMs } = resolveMock(method, req.url, req.body, req.params);
    const fallback = method === 'GET' ? list([]) : single({});

    if (matched && body instanceof MockHttpError) {
        return timer(latencyMs ?? MOCK_LATENCY_MS).pipe(
            switchMap(() =>
                throwError(
                    () =>
                        new HttpErrorResponse({
                            status: body.status,
                            error: body.body,
                            url: req.url,
                        }),
                ),
            ),
        );
    }

    return of(new HttpResponse({ status: 200, body: matched ? body : fallback })).pipe(
        delay(latencyMs ?? MOCK_LATENCY_MS),
    );
};
