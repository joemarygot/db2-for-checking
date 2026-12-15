/** Core Imports */
import { ApiScreensStats } from '@core';

/** Local Imports */
import { mapScreensStatsToUi } from './map-screens-stats-to-ui.util';

describe('mapScreensStatsToUi', () => {
    it('[E11] builds the three screen cards, showing each change as a rounded absolute percent', () => {
        const stats: ApiScreensStats = {
            totalScreens: {
                overall: 120,
                thisWeek: 4,
                lastWeek: 9,
                twoWeeksAgo: 6,
                thisWeekChangePercent: -12.34,
                thisWeekTrend: 'down',
                lastWeekChangePercent: 50,
                lastWeekTrend: 'up',
            },
        };

        const cards = mapScreensStatsToUi(stats);

        expect(cards.map((card) => [card.title, card.total])).toEqual([
            ['Total screens', '120'],
            ['New this week', '4'],
            ['Last week', '9'],
        ]);
        expect(cards[1].stats![0].value).toBe('12.3');
        expect(cards[1].stats![0].trend?.value).toBe('down');
        expect(cards[2].stats![0].value).toBe('50');
        expect(cards[2].stats![0].trend?.value).toBe('up');
    });
});
