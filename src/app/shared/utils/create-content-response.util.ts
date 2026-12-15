import { ApiContent } from '@core/services/media-library/media-library.interface';

/**
 * Every body shape `createContent` has answered with — the row itself, a `{ data }`
 * wrapper, raw text, or nothing.
 */
type CreateContentResponse =
    | ApiContent
    | string
    | null
    | {
          data?: { contentId?: string | number; id?: string | number };
          contentId?: string | number;
          id?: string | number;
      };

/**
 * Pulls the persisted content id out of a `createContent` response, checking the
 * nested wrapper before the top level.
 *
 * @param response - Parsed JSON body, nested wrapper, or raw text from the API.
 */
export function readContentIdFromCreateResponse(
    response: CreateContentResponse,
): string | undefined {
    if (response === null || response === undefined || typeof response === 'string') {
        return undefined;
    }

    if ('data' in response && response.data) {
        const nestedId = response.data.contentId ?? response.data.id;
        if (nestedId != null && String(nestedId).trim() !== '') {
            return String(nestedId);
        }
    }

    const topLevel = response as ApiContent & { id?: string | number };
    const topLevelId = topLevel.contentId ?? topLevel.id;
    if (topLevelId != null && String(topLevelId).trim() !== '') {
        return String(topLevelId);
    }

    return undefined;
}
