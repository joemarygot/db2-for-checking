/**
 * Raw genre row as returned by `ChannelService.getGenres()`.
 *
 * @remarks
 * The service types the call `Observable<unknown>` because the endpoint's envelope varies,
 * so every caller narrows it itself — see `SingleChannelComponent` for the same pattern.
 * `genreId` and `id` are both optional since the two shapes disagree on which one they send.
 */
export interface ApiGenreRaw {
    genreId?: string;
    id?: string;
    genreName?: string;
    bgColor?: string;
    textColor?: string;
}

/** Envelope wrapping the genre rows. */
export interface ApiGenreRawResponse {
    data?: ApiGenreRaw[];
}
