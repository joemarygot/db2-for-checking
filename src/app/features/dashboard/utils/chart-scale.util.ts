import { DashboardAxisTick } from '@features/dashboard/interfaces/dashboard.interfaces';

/** Round multipliers an axis step can snap to. */
const COUNT_STEPS = [1, 2, 5, 10];

/** Number of intervals an axis aims for. */
const COUNT_INTERVALS = 4;

/**
 * Builds a whole-number axis from zero that covers the largest value.
 *
 * @param largest - Largest value plotted.
 * @returns The end of the axis and its numbered ticks.
 */
export function buildCountAxis(largest: number): { max: number; ticks: DashboardAxisTick[] } {
    const target = Math.max(largest, COUNT_INTERVALS) / COUNT_INTERVALS;
    const magnitude = Math.pow(10, Math.floor(Math.log10(target)));
    const multiplier = COUNT_STEPS.find((step) => target / magnitude <= step) ?? 10;
    const step = multiplier * magnitude;
    const intervals = Math.max(1, Math.ceil(largest / step));
    const ticks = Array.from({ length: intervals + 1 }, (_, index) => ({
        label: (index * step).toLocaleString(),
        offset: `${(index / intervals) * 100}%`,
    }));

    return { max: intervals * step, ticks };
}

/**
 * Formats a value as its share of a total, keeping one decimal below 1%.
 *
 * @param value - Part of the total.
 * @param total - Whole amount.
 * @returns The share, e.g. `42%`.
 */
export function formatShare(value: number, total: number): string {
    const share = total ? (value / total) * 100 : 0;

    return `${share > 0 && share < 1 ? share.toFixed(1) : Math.round(share)}%`;
}
