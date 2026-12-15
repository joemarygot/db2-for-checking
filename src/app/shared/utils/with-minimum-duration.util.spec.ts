import { firstValueFrom, of, throwError, timer } from 'rxjs';
import { map } from 'rxjs/operators';

import { withMinimumDuration } from './with-minimum-duration.util';

/**
 * Real timers rather than `fakeAsync`/`tick`, which need zone-testing — this app runs zoneless.
 * The floors are kept short so the suite stays fast, and only lower bounds are asserted tightly
 * (a timer never fires early; how late it fires depends on the machine).
 */
const FLOOR_MS = 120;
const TOLERANCE_MS = 5;

describe('withMinimumDuration', () => {
    it('holds an instant value until the floor is reached', async () => {
        const startedAt = Date.now();

        const value = await firstValueFrom(of('done').pipe(withMinimumDuration(FLOOR_MS)));

        expect(value).toBe('done');
        expect(Date.now() - startedAt).toBeGreaterThanOrEqual(FLOOR_MS - TOLERANCE_MS);
    });

    it('adds nothing to a source that already outran the floor', async () => {
        const startedAt = Date.now();

        const value = await firstValueFrom(
            timer(FLOOR_MS).pipe(
                map(() => 'done'),
                withMinimumDuration(40),
            ),
        );
        const elapsed = Date.now() - startedAt;

        expect(value).toBe('done');
        expect(elapsed).toBeGreaterThanOrEqual(FLOOR_MS - TOLERANCE_MS);
        // Would be ~160ms if the floor were added on top rather than absorbed.
        expect(elapsed).toBeLessThan(FLOOR_MS + 40);
    });

    it('holds an instant error for the same floor', async () => {
        const startedAt = Date.now();
        let message = '';

        try {
            await firstValueFrom(
                throwError(() => new Error('boom')).pipe(withMinimumDuration(FLOOR_MS)),
            );
        } catch (err: unknown) {
            message = (err as Error).message;
        }

        expect(message).toBe('boom');
        expect(Date.now() - startedAt).toBeGreaterThanOrEqual(FLOOR_MS - TOLERANCE_MS);
    });

    it('emits synchronously when the floor is zero', () => {
        let received = '';

        of('done')
            .pipe(withMinimumDuration(0))
            .subscribe((v) => (received = v));

        expect(received).toBe('done');
    });

    it('restarts the floor for each subscription', async () => {
        const source$ = of('done').pipe(withMinimumDuration(FLOOR_MS));

        const firstStartedAt = Date.now();
        await firstValueFrom(source$);
        expect(Date.now() - firstStartedAt).toBeGreaterThanOrEqual(FLOOR_MS - TOLERANCE_MS);

        const secondStartedAt = Date.now();
        await firstValueFrom(source$);
        expect(Date.now() - secondStartedAt).toBeGreaterThanOrEqual(FLOOR_MS - TOLERANCE_MS);
    });
});
