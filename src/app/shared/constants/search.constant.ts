/**
 * Fewest characters a toolbar search must reach before it is sent to the API.
 *
 * @remarks
 * Below this, the term is treated as no search at all rather than as a narrower one — a one- or
 * two-character query matches most of the table and costs a request to say so. Backspacing under
 * the threshold therefore restores the unfiltered list instead of leaving the last result on
 * screen with an input that no longer describes it.
 */
export const SEARCH_MIN_LENGTH = 3;
