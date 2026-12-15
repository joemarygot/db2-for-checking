/** Core Imports */
import { ApiAdvertiserProofReport } from '@core/services/advertisers/advertisers.interface';

/** Local Imports */
import {
    ProofReportAdCard,
    ProofReportDay,
    ProofReportGoalView,
    ProofReportHeat,
    ProofReportMonthBar,
    ProofReportStat,
    ProofReportTimeBlock,
    ProofReportView,
} from '../interfaces/proof-report.interfaces';

/** Milliseconds in one day. */
const DAY_MS = 86_400_000;

/** Length of the colored arc of the goal ring when the goal is met. */
const RING_LENGTH = 389.6;

/** Share of the chart the tallest month bar fills. */
const TALLEST_BAR_PERCENT = 85;

/** Ads shown as cards and blocks of the time on screen bar. */
const SHOWN_ADS = 3;

/** Locations shown on the top locations chart. */
const SHOWN_TOP_LOCATIONS = 3;

/** Locations shown in the locations table before the total. */
const SHOWN_TABLE_LOCATIONS = 8;

/** Narrowest block of the time on screen bar that still shows its text. */
const MIN_LABELED_BLOCK_PERCENT = 12;

/** Placeholder shown where a figure is not known. */
const EMPTY = '—';

/**
 * Formats a whole number with thousands separators.
 *
 * @param value - Number to format.
 * @returns For example `23,611`.
 */
function count(value: number): string {
    return Math.round(value).toLocaleString('en-US');
}

/**
 * Parses a `YYYY-MM-DD` day or an ISO date.
 *
 * @param value - Date text.
 * @returns The date, at local midnight for a plain day.
 */
function parseDay(value: string): Date {
    return new Date(value.length === 10 ? `${value}T00:00:00` : value);
}

/**
 * Formats a date as a short month and day.
 *
 * @param date - Date to format.
 * @returns For example `Nov 1`.
 */
function monthDay(date: Date): string {
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/**
 * Formats a date with month, day and year.
 *
 * @param date - Date to format.
 * @returns For example `Dec 5, 2026`.
 */
function fullDate(date: Date): string {
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/**
 * Says how busy a day was against the busiest and quietest days.
 *
 * @param plays - Plays of the day.
 * @param min - Plays of the quietest day.
 * @param max - Plays of the busiest day.
 * @returns The heat level.
 */
function heatOf(plays: number, min: number, max: number): ProofReportHeat {
    const spread = max - min;
    const level = spread ? (plays - min) / spread : 1;
    if (level < 0.3) return 'low';
    return level < 0.6 ? 'mid' : 'high';
}

/**
 * Builds the three stats of the cover band.
 *
 * @param report - Report data.
 * @param change - Percent change against the month before; null when there is none.
 * @param previousName - What the change compares against, such as `October`.
 * @param averagePerDay - Plays on an average day.
 * @returns The stats.
 */
function coverStats(
    report: ApiAdvertiserProofReport,
    change: number | null,
    previousName: string,
    averagePerDay: number,
): ProofReportStat[] {
    const third: ProofReportStat =
        change === null
            ? { value: count(averagePerDay), unit: '', label: 'Plays on an Average Day' }
            : {
                  value: `${change >= 0 ? '+' : '−'}${Math.abs(change).toFixed(1)}`,
                  unit: '%',
                  label: `${change >= 0 ? 'More' : 'Fewer'} Plays than ${previousName}`,
              };
    return [
        { value: count(report.totalPlays), unit: '', label: 'Plays Delivered' },
        { value: count(report.hoursOnScreen), unit: ' hrs', label: 'Time on Screen' },
        third,
    ];
}

/**
 * Builds the goal ring of the report.
 *
 * @param report - Report data.
 * @returns The ring, or null when the advertiser has no goal.
 */
function goalView(report: ApiAdvertiserProofReport): ProofReportGoalView | null {
    const { goal } = report;
    if (!goal) return null;
    const percent = goal.targetPlays ? Math.round((report.totalPlays / goal.targetPlays) * 100) : 0;
    const end = parseDay(goal.campaignEnd);
    const daysLeft = Math.round((end.getTime() - parseDay(report.issuedAt).getTime()) / DAY_MS);
    return {
        percent: `${percent}%`,
        caption: percent >= 100 ? 'GOAL MET' : 'OF GOAL',
        arc: (Math.min(percent, 100) / 100) * RING_LENGTH,
        plays: count(report.totalPlays),
        target: count(goal.targetPlays),
        campaign: `${monthDay(parseDay(goal.campaignStart))} – ${fullDate(end)}`,
        renews:
            daysLeft > 0 ? `${monthDay(end)} · in ${daysLeft} days` : `${monthDay(end)} · ended`,
        renewalDate: fullDate(end),
    };
}

/**
 * Builds the cards of the best ads and the blocks of the time on screen bar.
 *
 * @param report - Report data.
 * @returns The cards, the blocks and the sentence about the ad with the most screen time.
 */
function adViews(report: ApiAdvertiserProofReport): {
    cards: ProofReportAdCard[];
    blocks: ProofReportTimeBlock[];
    note: string;
} {
    const shown = report.ads.slice(0, SHOWN_ADS);
    const cards = shown.map((ad) => ({
        title: ad.title,
        thumbnailUrl: ad.thumbnailUrl,
        kindLabel: `${ad.kind.toUpperCase()} · ${ad.durationSeconds}s`,
        isVideo: ad.kind === 'video',
        plays: count(ad.plays),
        share: report.totalPlays ? Math.round((ad.plays / report.totalPlays) * 100) : 0,
        detail: `${count(ad.hoursOnScreen)} hrs · ${ad.locationCount} ${ad.locationCount === 1 ? 'location' : 'locations'}`,
    }));
    const byHours = [...shown].sort((first, second) => second.hoursOnScreen - first.hoursOnScreen);
    const otherHours = Math.max(
        0,
        report.hoursOnScreen - byHours.reduce((sum, ad) => sum + ad.hoursOnScreen, 0),
    );
    const blocks: ProofReportTimeBlock[] = byHours.map((ad, order) => {
        const width = report.hoursOnScreen ? (ad.hoursOnScreen / report.hoursOnScreen) * 100 : 0;
        return {
            label:
                width < MIN_LABELED_BLOCK_PERCENT
                    ? ''
                    : `${ad.title} · ${count(ad.hoursOnScreen)} hrs`,
            width,
            order,
        };
    });
    if (otherHours > 0 && report.hoursOnScreen) {
        blocks.push({
            label: `Other · ${count(otherHours)} hrs`,
            width: (otherHours / report.hoursOnScreen) * 100,
            order: SHOWN_ADS,
        });
    }
    const top = byHours[0];
    const playShare =
        top && report.totalPlays ? Math.round((top.plays / report.totalPlays) * 100) : 0;
    const timeShare =
        top && report.hoursOnScreen
            ? Math.round((top.hoursOnScreen / report.hoursOnScreen) * 100)
            : 0;
    return {
        cards,
        blocks,
        note: top
            ? `Your ${top.durationSeconds}-second ${top.title} ${top.kind} earned ${timeShare}% of your screen time from ${playShare}% of the plays.`
            : '',
    };
}

/**
 * Turns the report data into the formatted figures the report pages show.
 *
 * @param report - Report data.
 * @returns The view of the report.
 */
export function buildProofReportView(report: ApiAdvertiserProofReport): ProofReportView {
    const start = parseDay(report.periodStart);
    const end = parseDay(report.periodEnd);
    const dayCount =
        report.dailyPlays.length || Math.round((end.getTime() - start.getTime()) / DAY_MS) + 1;
    const averagePerDay = dayCount ? report.totalPlays / dayCount : 0;
    const isSingleMonth =
        start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth();
    const period = `${monthDay(start)} – ${fullDate(end)}`;
    const monthName = start.toLocaleDateString('en-US', { month: 'long' });
    const previousMonthName = new Date(
        start.getFullYear(),
        start.getMonth() - 1,
        1,
    ).toLocaleDateString('en-US', { month: 'long' });
    const previousName = isSingleMonth ? previousMonthName : 'the Previous Period';
    const change = report.previousPlays
        ? ((report.totalPlays - report.previousPlays) / report.previousPlays) * 100
        : null;
    const screens = report.locations.reduce((sum, location) => sum + location.screens, 0);
    const locationCount = report.locations.length;
    const places = `${locationCount} ${locationCount === 1 ? 'location' : 'locations'} on ${screens} ${screens === 1 ? 'screen' : 'screens'}`;

    const maxMonth = Math.max(...report.months.map((month) => month.plays), 1);
    const monthBars: ProofReportMonthBar[] = report.months.map((month, index) => ({
        label: month.label,
        value: count(month.plays),
        height: Math.round((month.plays / maxMonth) * TALLEST_BAR_PERCENT),
        isCurrent: index === report.months.length - 1,
    }));

    const bestPlays = report.locations[0]?.plays ?? 0;
    const widthOf = (plays: number): number =>
        bestPlays ? Math.round((plays / bestPlays) * 100) : 0;
    const topLocations = report.locations.slice(0, SHOWN_TOP_LOCATIONS).map((location) => ({
        name: location.hostName,
        city: location.place.split(',')[0],
        plays: count(location.plays),
        width: widthOf(location.plays),
    }));
    const busiest = report.locations[0];
    const busiestShare =
        busiest && report.totalPlays ? Math.round((busiest.plays / report.totalPlays) * 100) : 0;

    const plays = report.dailyPlays.map((day) => day.plays);
    const min = Math.min(...plays);
    const max = Math.max(...plays);
    const days: ProofReportDay[] = report.dailyPlays.map((day) => ({
        day: parseDay(day.date).getDate(),
        plays: count(day.plays),
        heat: heatOf(day.plays, min, max),
    }));

    const ads = adViews(report);
    const goal = goalView(report);

    return {
        reportNumber: report.reportNumber,
        issuedOn: fullDate(parseDay(report.issuedAt)),
        dataAsOf: parseDay(report.dataAsOf).toLocaleString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
        }),
        advertiserName: report.advertiserName,
        preparedBy: report.preparedBy,
        period,
        monthYear: isSingleMonth ? `${monthName} ${start.getFullYear()}` : period,
        chartTitle: isSingleMonth ? 'Plays by month' : 'Plays by period',
        headline: isSingleMonth
            ? `Your ads played ${count(report.totalPlays)} times on our screens in ${monthName}.`
            : `Your ads played ${count(report.totalPlays)} times on our screens from ${period}.`,
        coverStats: coverStats(report, change, previousName, averagePerDay),
        countedFrom: `Every play in this report was recorded by the media player on the screen that showed your ad, at ${places}.`,
        changeValue:
            change === null ? EMPTY : `${change >= 0 ? '+' : '−'}${Math.abs(change).toFixed(1)}%`,
        changeNote:
            change === null
                ? 'no earlier month to compare'
                : `${change >= 0 ? 'more' : 'fewer'} plays than ${previousName.toLowerCase()}`,
        isUp: change === null || change >= 0,
        monthBars,
        goal,
        topLocations,
        glanceStats: [
            { value: String(locationCount), unit: '', label: `Locations on ${screens} Screens` },
            {
                value: (report.hoursOnScreen / (dayCount || 1)).toFixed(1),
                unit: ' hrs',
                label: 'On Screen Every Day',
            },
            { value: count(averagePerDay), unit: '', label: 'Plays on an Average Day' },
        ],
        busiest: busiest
            ? `${busiest.hostName}, with ${busiestShare}% of all plays across its ${busiest.screens} ${busiest.screens === 1 ? 'screen' : 'screens'}.`
            : '',
        averagePerDay: count(averagePerDay),
        leadingBlanks: Array.from({ length: start.getDay() }, (_, index) => index),
        days,
        locationRows: report.locations.slice(0, SHOWN_TABLE_LOCATIONS).map((location) => ({
            name: location.hostName,
            place: location.place,
            screens: location.screens,
            plays: count(location.plays),
            share: report.totalPlays
                ? `${((location.plays / report.totalPlays) * 100).toFixed(1)}%`
                : EMPTY,
            width: widthOf(location.plays),
            hours: `${location.hoursOnScreen.toFixed(1)} hrs`,
        })),
        locationTotal: {
            label: `Total · ${locationCount} ${locationCount === 1 ? 'location' : 'locations'}`,
            screens,
            plays: count(report.totalPlays),
            hours: `${count(report.hoursOnScreen)} hrs`,
        },
        adCards: ads.cards,
        timeBlocks: ads.blocks,
        totalHours: `${count(report.hoursOnScreen)} hrs`,
        timeNote: ads.note,
        renewalDate: goal?.renewalDate ?? '',
    };
}
