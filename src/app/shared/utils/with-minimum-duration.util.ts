import { catchError, concatMap, defer, map, Observable, of, throwError, timer } from 'rxjs';

/**
 * A custom RxJS operator that holds a stream open until at least `minMs` has elapsed since
 * subscription, then releases its outcome unchanged.
 *
 * @remarks
 * Written for blocking progress modals: a save that resolves in 80ms would otherwise flash the
 * modal on and straight back off, which reads as a glitch rather than as feedback. Unlike
 * `delay`, this is a floor rather than an addition — a stream that already took longer than
 * `minMs` passes through with no extra wait.
 *
 * Errors are held for the same floor as values, so a fast failure does not flash the progress
 * modal before the error surfaces. Intended for single-emission completion flows such as an
 * HTTP save; on a multi-emission source only the first emission can still be waiting on the
 * floor, and later ones pass straight through.
 *
 * @param minMs - Minimum milliseconds to keep the stream open, measured from subscription
 * @returns A pipeable RxJS operator that defers the source's outcome until the floor is met
 *
 * @example
 * this.dealerService.patchDealer(userId, body).pipe(
 *     withMinimumDuration(2000),
 *     withLoading(this.isSaving),
 * ).subscribe();
 */
export function withMinimumDuration<T>(minMs: number) {
    return (source: Observable<T>): Observable<T> =>
        defer(() => {
            const startedAt = Date.now();
            const remaining = (): number => Math.max(0, minMs - (Date.now() - startedAt));

            return source.pipe(
                concatMap((value) => {
                    const wait = remaining();
                    return wait > 0 ? timer(wait).pipe(map(() => value)) : of(value);
                }),
                catchError((error: unknown) => {
                    const wait = remaining();
                    const rethrow$ = throwError(() => error);
                    return wait > 0 ? timer(wait).pipe(concatMap(() => rethrow$)) : rethrow$;
                }),
            );
        });
}
