/** Matches a hex colour in `#rgb` or `#rrggbb` form, in either case. */
const HEX_COLOR_PATTERN = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/**
 * @public
 * @description Whether a value is a hex colour {@link hexToRgba} can convert.
 *
 * @remarks Worth calling on any colour that arrives from an API rather than the theme — a tag or
 * chip carrying no colour, or one stored in some other notation, should fall back to a palette
 * value instead of reaching `hexToRgba`.
 *
 * @param value - Candidate colour.
 * @returns True for `#rgb` / `#rrggbb`, false for anything else including nullish input.
 */
export function isHexColor(value: string | null | undefined): boolean {
    return !!value && HEX_COLOR_PATTERN.test(value.trim());
}

/**
 * @public
 * @description Converts a hex colour to `rgba()` at the given alpha — how a base colour becomes
 * the translucent fill behind its own label.
 *
 * @remarks Expects a colour {@link isHexColor} accepts; shorthand is expanded before parsing, so
 * `#fff` reads as white rather than as the `#000fff` that a raw `parseInt` would see. A value that
 * is not hex comes back unchanged, which keeps a stray `rgb()` or named colour renderable at full
 * opacity rather than turning it into `rgba(NaN, NaN, NaN)` the browser drops.
 *
 * @param hex - Hex colour with a leading `#`.
 * @param alpha - Opacity between 0 and 1.
 * @returns The `rgba()` string.
 */
export function hexToRgba(hex: string, alpha: number): string {
    if (!isHexColor(hex)) return hex;

    const digits = hex.trim().slice(1);
    const full =
        digits.length === 3
            ? digits
                  .split('')
                  .map((digit) => digit + digit)
                  .join('')
            : digits;

    const value = parseInt(full, 16);
    const r = (value >> 16) & 255;
    const g = (value >> 8) & 255;
    const b = value & 255;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** A colour in hue (0-360), saturation (0-1) and value (0-1). */
export interface HsvColor {
    /** Hue in degrees, 0 to 360. */
    h: number;
    /** Saturation, 0 to 1. */
    s: number;
    /** Value (brightness), 0 to 1. */
    v: number;
}

/**
 * Converts a hex colour to hue, saturation and value.
 *
 * @param hex - Hex colour in `#rgb` or `#rrggbb` form.
 * @returns The HSV colour, or null when the value is not a hex colour.
 */
export function hexToHsv(hex: string): HsvColor | null {
    if (!isHexColor(hex)) return null;

    const rgba = hexToRgba(hex, 1).match(/\d+/g);
    if (!rgba) return null;

    const [r, g, b] = rgba.slice(0, 3).map((channel) => Number(channel) / 255);
    const max = Math.max(r, g, b);
    const delta = max - Math.min(r, g, b);
    let h = 0;
    if (delta !== 0) {
        if (max === r) h = ((g - b) / delta) % 6;
        else if (max === g) h = (b - r) / delta + 2;
        else h = (r - g) / delta + 4;
        h = (h * 60 + 360) % 360;
    }
    return { h, s: max === 0 ? 0 : delta / max, v: max };
}

/**
 * Converts hue, saturation and value to an uppercase `#RRGGBB` hex colour.
 *
 * @param h - Hue in degrees.
 * @param s - Saturation, 0 to 1.
 * @param v - Value, 0 to 1.
 * @returns The hex colour.
 */
export function hsvToHex(h: number, s: number, v: number): string {
    const channel = (offset: number): number => {
        const k = (offset + h / 60) % 6;
        return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
    };
    return (
        '#' +
        [channel(5), channel(3), channel(1)]
            .map((value) =>
                Math.round(value * 255)
                    .toString(16)
                    .padStart(2, '0'),
            )
            .join('')
            .toUpperCase()
    );
}
