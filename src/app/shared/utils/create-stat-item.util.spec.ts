/** Local Imports */
import { buildWeeklyTrendStats, createTrendStat } from './create-stat-item.util';

describe('create-stat-item.util', () => {
    it('[E15] colours a trend with the given classes instead of the defaults', () => {
        const stat = createTrendStat('This Week', '4', 'down', {
            up: 'text-up-custom',
            down: 'text-down-custom',
        });

        expect(stat.trend).toEqual({ value: 'down', colorClass: 'text-down-custom' });
    });

    it('[E16] returns no rows while the stat is still loading (null)', () => {
        expect(buildWeeklyTrendStats(null)).toEqual([]);
        expect(buildWeeklyTrendStats(null, true)).toEqual([]);
    });

    it('[E17] shows each week as its percent change from the week before, and 0 when the week before had none', () => {
        const percent = buildWeeklyTrendStats({ thisWeek: 15, lastWeek: 10, twoWeeksAgo: 0 }, true);

        expect(percent.map((row) => [row.label, row.value, row.trend?.value])).toEqual([
            ['Last Week', '0', 'up'],
            ['This Week', '50', 'up'],
        ]);

        const counts = buildWeeklyTrendStats({ thisWeek: 15, lastWeek: 10, twoWeeksAgo: 0 });
        expect(counts.map((row) => row.value)).toEqual(['10', '15']);
    });
});
