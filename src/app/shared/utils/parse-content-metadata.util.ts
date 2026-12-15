import { ContentMetadata } from '@core/services/channels/channel-library.interfaces';

/**
 * @description Normalizes a content record's `metadata`, which different write paths persist
 * either as an object or as a JSON string.
 *
 * @param metadata - The raw metadata value from the API
 * @returns The parsed metadata, or undefined when absent or unparseable
 */
export function parseContentMetadata(
    metadata?: ContentMetadata | string | null,
): ContentMetadata | undefined {
    if (!metadata) return undefined;
    if (typeof metadata !== 'string') return metadata;

    try {
        return JSON.parse(metadata) as ContentMetadata;
    } catch {
        return undefined;
    }
}
