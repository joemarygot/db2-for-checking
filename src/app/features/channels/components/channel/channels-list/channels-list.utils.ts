/** Local Imports */
import { formatRunningTime } from '@features/channels/utils';
import { CREATED_BY_PLACEHOLDER } from './channels-list.constants';
import { CreatorRef } from './channels-list.interfaces';

/**
 * Formats a channel running time for the list view, in the same format as the channel tiles.
 *
 * @param durationSeconds - The time in seconds.
 * @returns The label, e.g. `7:11 mins`, or `'—'` when missing.
 */
export function toDurationDisplay(durationSeconds: string): string {
    return formatRunningTime(durationSeconds);
}

/**
 * @description Formats a date string to a readable display value.
 * @param dateString - ISO date string
 * @returns Formatted date or '-'
 */
export function toDisplayDate(dateString: string | undefined): string {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
    });
}

/**
 * @description Splits a comma-separated genre string into a list of trimmed genre names.
 * @param genreString - Comma-separated genre string
 * @returns Genre list
 */
export function toGenreList(genreString: string): string[] {
    if (!genreString) return [];
    return genreString
        .split(',')
        .map((genre) => genre.trim())
        .filter((genre) => genre.length > 0);
}

/** Single fallback color pair for a genre the API hasn't assigned colors to */
const GENRE_FALLBACK_STYLE: Record<string, string> = {
    backgroundColor: '#F1F5F9',
    color: '#4E5D78',
};

/**
 * @description Resolves a genre tag's display colors from the API's own `GenreObject` list,
 * falling back to a neutral pair when the genre isn't in that list.
 * @param genre - Genre name to style
 * @param genreObjects - Genre objects resolved from the API, each carrying its own bgColor/textColor
 * @returns Inline style object with `backgroundColor` and `color`
 */
export function resolveGenreTagStyle(
    genre: string,
    genreObjects: { genreName: string; bgColor: string; textColor: string }[] = [],
): Record<string, string> {
    const match = genreObjects.find((g) => g.genreName.toLowerCase() === genre.toLowerCase());
    if (match?.bgColor && match?.textColor) {
        return { backgroundColor: match.bgColor, color: match.textColor };
    }

    return GENRE_FALLBACK_STYLE;
}

/** Matches a bare UUID, which is what `createdBy` holds when the API sends an unresolved id */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * @description Resolves the "Created by" cell from the creator name the channels endpoint
 * returns, falling back to an expanded `createdBy` object and finally to the placeholder.
 * @remarks A bare `createdBy` id is never shown — it resolves to {@link CREATED_BY_PLACEHOLDER}
 * rather than leaking a UUID into the table.
 * @param createdByName - The creator display name from `GET /api/channels`
 * @param createdBy - The raw creator reference, either a bare id or an expanded object
 * @returns The display name, or `'—'` when none is available
 */
export function resolveUploaderName(
    createdByName: string | undefined,
    createdBy: CreatorRef,
): string {
    const name = createdByName?.trim();
    if (name) return name;

    if (typeof createdBy === 'string') {
        const trimmed = createdBy.trim();
        return trimmed && !UUID_PATTERN.test(trimmed) ? trimmed : CREATED_BY_PLACEHOLDER;
    }

    if (createdBy) {
        const fullName = [createdBy.firstName, createdBy.lastName]
            .map((part) => part?.trim())
            .filter((part): part is string => !!part)
            .join(' ');

        return (
            fullName ||
            createdBy.creatorName?.trim() ||
            createdBy.fullName?.trim() ||
            createdBy.userName?.trim() ||
            createdBy.email?.trim() ||
            CREATED_BY_PLACEHOLDER
        );
    }

    return CREATED_BY_PLACEHOLDER;
}
