/**
 * Characters that are stripped by toSlug but give the name visual uniqueness,
 * causing different names to produce identical slugs (e.g. "[Harrold]" and "[][]Harrold"
 * both become "harrold"). Used for navigation fallback and input validation.
 */
export const BLOCKED_NAME_CHARS = /[\[\]{}<>*+=^~|\\%$;`]/;

/**
 * @description Returns true when a name contains characters that would be silently
 * stripped by toSlug, creating routing collisions between distinct names.
 * @param name - Channel or content name to check
 * @returns true if the name has slug-collision characters
 */
export function hasSlugCollisionChars(name: string): boolean {
    return BLOCKED_NAME_CHARS.test(name ?? '');
}

/**
 * @description Converts a name into a URL-safe slug for routing.
 * Only inserts '-' where there is whitespace or explicit separators in the input.
 * Examples:
 *   "My Image 11"   → "my-image-11"
 *   "MyImage11"     → "myimage11"
 *   "myimage11.jpg" → "myimage11"  (extension stripped)
 *   "hello world"   → "hello-world"
 * @param name - Original name
 * @returns Slugified name
 */
export function toSlug(name: string): string {
    let value = (name ?? '').trim();

    // Strip common file extensions before slugifying
    value = value.replace(/\.(jpe?g|png|mp4|webm)$/i, '');

    // Normalize unicode (accented chars → ascii)
    value = value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');

    return value
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, ' ')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '');
}

/**
 * @description Converts a slugified name back into a search-friendly fragment.
 * Produces a pattern with '%' wildcards between each word so that
 * an _ilike filter can match titles regardless of the original
 * spacing, casing or separator style.
 *
 * It also tries to insert boundaries between letters and digits if they are missing.
 *
 * Example: "myimage11" → "%myimage%11%"
 *
 * @param slug - Slug from the route
 * @returns Name fragment suitable for _ilike filters
 */
export function fromSlug(slug: string): string {
    if (!slug || typeof slug !== 'string') {
        return '';
    }

    let decoded: string;
    try {
        decoded = decodeURIComponent(slug);
    } catch {
        decoded = slug;
    }

    // Replace all non-alphanumeric with spaces, then split letter/digit boundaries
    let processed = decoded.replace(/[^a-zA-Z0-9]/g, ' ');
    processed = processed.replace(/([a-zA-Z])(\d)/g, '$1 $2');
    processed = processed.replace(/(\d)([a-zA-Z])/g, '$1 $2');

    const words = processed.trim().split(/\s+/).filter(Boolean);

    if (words.length === 0) {
        // Fallback: use the raw decoded string so non-latin / all-symbol names
        // can still be matched via _ilike (e.g. "中文内容" → "%中文内容%")
        const raw = decoded.trim();
        return raw ? `%${raw}%` : '';
    }

    // Return wildcard-separated pattern for flexible _ilike matching
    return `%${words.join('%')}%`;
}
