/**
 * Picks a readable text colour for a tag pill. Preset colours use white; very light custom
 * colours switch to the dark primary.
 *
 * @param color - Pill colour as `#RRGGBB`.
 * @returns The text colour.
 */
export function getTagTextColor(color: string): string {
    const value = parseInt(color.slice(1, 7), 16);
    const channels = [value >> 16, (value >> 8) & 255, value & 255].map((channel) => {
        const ratio = channel / 255;
        return ratio <= 0.03928 ? ratio / 12.92 : Math.pow((ratio + 0.055) / 1.055, 2.4);
    });
    const luminance = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];

    return luminance > 0.65 ? '#091635' : '#ffffff';
}
