/** Seconds one draw pass of the auth loader's wordmark takes. */
export const AUTH_LOADER_DRAW_DURATION: number = 0.85;

/** Seconds the auth loader spreads its per-shape start delays across. */
export const AUTH_LOADER_DRAW_STAGGER: number = 0.65;

/**
 * Milliseconds one complete draw pass needs — the last shape starts at
 * `AUTH_LOADER_DRAW_STAGGER` and takes `AUTH_LOADER_DRAW_DURATION` to finish.
 *
 * @remarks
 * Auth flows that would otherwise navigate away sooner (the Auth0 hand-off,
 * sign-out, the session probe) hold the loader for at least this long so the
 * wordmark is never cut off mid-draw. Derived from the two values bound to
 * `<ntv-logo-loader>` so retiming the animation retimes the floor with it —
 * the pair above is tuned to land this at a flat 1.5 seconds.
 */
export const AUTH_LOADER_MIN_DISPLAY_MS =
    (AUTH_LOADER_DRAW_DURATION + AUTH_LOADER_DRAW_STAGGER) * 1000;
