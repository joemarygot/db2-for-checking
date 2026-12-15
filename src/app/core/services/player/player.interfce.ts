/**
 * A single player version string, as returned by the player version endpoints.
 *
 * @remarks
 * The endpoints answer with a flat `data: string[]`, so this is an alias rather than a
 * record — it exists to name the element type where `ApiGetAllResponse<T>` is used, e.g.
 * `Observable<ApiGetAllResponse<ApiPlayerVersion>>`.
 *
 * @example
 * // GET /api/licenses/player-ui-versions
 * // { "data": ["1.12.4", "2.10.0-pi5", "2.11.0"], "meta": { ... } }
 */
export type ApiPlayerVersion = string;

/**
 * The two player builds a license reports versions for.
 */
export type PlayerVersionKind = 'ui' | 'server';
