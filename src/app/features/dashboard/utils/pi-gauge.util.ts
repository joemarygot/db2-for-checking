/** Angle the gauge starts at, in degrees clockwise from the top. */
const GAUGE_START = -135;

/** Degrees covered by the whole gauge. */
const GAUGE_SWEEP = 270;

/** Radius of the arc inside the 200 x 200 view box. */
const GAUGE_RADIUS = 82;

/** Centre of the view box on both axes. */
const GAUGE_CENTER = 100;

/** Degrees trimmed from each end of a segment to separate neighbours. */
const GAUGE_GAP = 1.5;

/**
 * Converts a gauge angle to a point on the arc.
 *
 * @param degrees - Angle clockwise from the top.
 * @returns The `x y` coordinates.
 */
function gaugePoint(degrees: number): string {
    const radians = ((degrees - 90) * Math.PI) / 180;
    const x = GAUGE_CENTER + GAUGE_RADIUS * Math.cos(radians);
    const y = GAUGE_CENTER + GAUGE_RADIUS * Math.sin(radians);

    return `${x.toFixed(2)} ${y.toFixed(2)}`;
}

/**
 * Builds the SVG path of an arc between two gauge angles.
 *
 * @param from - Start angle.
 * @param to - End angle.
 * @returns The path data.
 */
function gaugeArc(from: number, to: number): string {
    const largeArc = to - from > 180 ? 1 : 0;

    return `M${gaugePoint(from)} A${GAUGE_RADIUS} ${GAUGE_RADIUS} 0 ${largeArc} 1 ${gaugePoint(to)}`;
}

/** Path of the empty track behind the segments. */
export const PI_GAUGE_TRACK = gaugeArc(GAUGE_START, GAUGE_START + GAUGE_SWEEP);

/**
 * Splits the gauge into one arc per value, keeping very small values visible.
 *
 * @param values - Player count per version.
 * @returns One SVG path per value, in the same order.
 */
export function buildPiGaugeArcs(values: number[]): string[] {
    const total = values.reduce((sum, value) => sum + value, 0) || 1;
    let angle = GAUGE_START;

    return values.map((value) => {
        const sweep = (value / total) * GAUGE_SWEEP;
        let from = angle + GAUGE_GAP;
        let to = angle + sweep - GAUGE_GAP;

        if (to - from < 1) {
            const middle = angle + sweep / 2;
            from = middle - 0.5;
            to = middle + 0.5;
        }

        angle += sweep;
        return gaugeArc(from, to);
    });
}
