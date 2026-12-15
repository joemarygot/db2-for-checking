/** Round multipliers a Y-axis step can snap to. */
const AXIS_STEPS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];

/**
 * Picks a whole, readable step for an axis with three equal intervals.
 *
 * @param largest - Largest value plotted.
 * @returns The step between two gridlines, at least 1.
 */
export function getAxisStep(largest: number): number {
    const target = (Math.max(largest, 1) * 1.05) / 3;
    const magnitude = Math.pow(10, Math.floor(Math.log10(target)));
    const multiplier = AXIS_STEPS.find((step) => target / magnitude <= step) ?? 10;
    return Math.max(1, Math.ceil(multiplier * magnitude));
}

/**
 * Builds an SVG path through the points as a monotone cubic curve, so the line never
 * overshoots below the lowest value.
 *
 * @param points - `[x, y]` pairs ordered by x.
 * @returns The path `d` attribute.
 */
export function buildSmoothPath(points: Array<[number, number]>): string {
    const format = (value: number): string => value.toFixed(1);

    if (points.length < 3) {
        return points
            .map(([x, y], index) => `${index ? 'L' : 'M'}${format(x)} ${format(y)}`)
            .join(' ');
    }

    const widths = points.slice(1).map(([x], index) => x - points[index][0]);
    const slopes = points.slice(1).map(([, y], index) => (y - points[index][1]) / widths[index]);
    const tangents = points.map((_, index) => {
        if (index === 0) return slopes[0];
        if (index === points.length - 1) return slopes[slopes.length - 1];
        const before = slopes[index - 1];
        const after = slopes[index];
        return before * after <= 0 ? 0 : (before + after) / 2;
    });

    slopes.forEach((slope, index) => {
        if (slope === 0) {
            tangents[index] = 0;
            tangents[index + 1] = 0;
            return;
        }
        const start = tangents[index] / slope;
        const end = tangents[index + 1] / slope;
        const length = start * start + end * end;
        if (length > 9) {
            const scale = 3 / Math.sqrt(length);
            tangents[index] = scale * start * slope;
            tangents[index + 1] = scale * end * slope;
        }
    });

    return widths.reduce(
        (path, width, index) => {
            const [x, y] = points[index];
            const [nextX, nextY] = points[index + 1];
            const third = width / 3;
            return (
                `${path} C${format(x + third)} ${format(y + tangents[index] * third)} ` +
                `${format(nextX - third)} ${format(nextY - tangents[index + 1] * third)} ` +
                `${format(nextX)} ${format(nextY)}`
            );
        },
        `M${format(points[0][0])} ${format(points[0][1])}`,
    );
}
