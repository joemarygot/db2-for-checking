/**
 * Resolves the name of a copy of `baseName`: the name with the smallest numeric suffix, starting
 * at 2, that no existing "`baseName` N" already takes (e.g. "Space Block" → "Space Block 2").
 *
 * @remarks
 * Only names in use count, not how many copies were ever made — renaming "Space Block 2" away
 * frees the 2 for the next copy instead of the suffix only ever growing.
 *
 * @param baseName - Name of the item being copied.
 * @param existingNames - Names already in use among items of the same kind.
 * @returns The copy's name.
 */
export function resolveNextCopyName(baseName: string, existingNames: string[]): string {
    const escaped = baseName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const suffixPattern = new RegExp(`^${escaped} (\\d+)$`);

    const usedSuffixes = new Set<number>();
    for (const name of existingNames) {
        const match = name.match(suffixPattern);
        if (match) usedSuffixes.add(Number(match[1]));
    }

    let suffix = 2;
    while (usedSuffixes.has(suffix)) suffix++;

    return `${baseName} ${suffix}`;
}

/** Matches a trailing " - Copy" or " - Copy N" label, capturing N when present. */
const COPY_LABEL_PATTERN = / - Copy(?: (\d+))?$/;

/**
 * Strips a trailing " - Copy" / " - Copy N" label, recovering the name the copy chain started
 * from (e.g. "435 playlist - Copy 2" → "435 playlist").
 *
 * @param name - Name of an item that may itself be a copy.
 * @returns The name without its copy label.
 */
export function stripCopyLabel(name: string): string {
    return name.replace(COPY_LABEL_PATTERN, '');
}

/**
 * Resolves the name of a copy using the " - Copy" label: the original name followed by
 * " - Copy" for the first copy, then " - Copy 2", " - Copy 3"… — whichever is the smallest
 * number no existing name takes.
 *
 * @remarks
 * Copying a copy numbers from the original rather than stacking labels: copying
 * "435 playlist - Copy" yields "435 playlist - Copy 2", never "435 playlist - Copy - Copy".
 * As with {@link resolveNextCopyName}, only names in use count, so a renamed or deleted copy
 * frees its number.
 *
 * @param sourceName - Name of the item being copied, which may itself be a copy.
 * @param existingNames - Names already in use among items of the same kind.
 * @returns The copy's name.
 */
export function resolveNextCopyLabelName(sourceName: string, existingNames: string[]): string {
    const baseName = stripCopyLabel(sourceName);
    const escaped = baseName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const copyPattern = new RegExp(`^${escaped} - Copy(?: (\\d+))?$`);

    const usedNumbers = new Set<number>();
    for (const name of existingNames) {
        const match = name.match(copyPattern);
        if (match) usedNumbers.add(match[1] ? Number(match[1]) : 1);
    }

    let copyNumber = 1;
    while (usedNumbers.has(copyNumber)) copyNumber++;

    return copyNumber === 1 ? `${baseName} - Copy` : `${baseName} - Copy ${copyNumber}`;
}
