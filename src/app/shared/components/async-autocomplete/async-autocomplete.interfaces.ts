/** Third Party Imports */
import { AutocompleteOption } from '@ntv360/component-pantry';

/** Third Party Imports */
import { Observable } from 'rxjs';

/**
 * A single fetched page for {@link AsyncAutocompleteComponent}.
 */
export interface AsyncAutocompletePage {
    /** The mapped options for this page. */
    options: AutocompleteOption[];
    /** Whether another page follows the current one (drives infinite scroll). */
    hasNextPage: boolean;
}

/**
 * Request passed to an {@link AsyncAutocompleteFetcher} for one page.
 */
export interface AsyncAutocompleteRequest {
    /** 1-based page number. */
    page: number;
    /** Page size. */
    limit: number;
    /** Active search term (empty for the default list). */
    search: string;
}

/**
 * Fetches one page of options, honoring the search term and pagination.
 *
 * @remarks
 * Owns the entity-specific API call + option mapping; the component drives paging,
 * search, scroll and selection around it.
 */
export type AsyncAutocompleteFetcher = (
    request: AsyncAutocompleteRequest,
) => Observable<AsyncAutocompletePage>;

/**
 * Resolves a selected value to its option — used to recover a selection's label when it
 * isn't on the loaded page (e.g. restored from a draft). Returns `null` when unresolved.
 */
export type AsyncAutocompleteResolver = (value: string) => Observable<AutocompleteOption | null>;
