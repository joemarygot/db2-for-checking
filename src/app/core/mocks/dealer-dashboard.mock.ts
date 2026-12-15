/** Core Imports */
import {
    ApiDealerAdPlays,
    ApiDealerDashboard,
    ApiDealerNetworkGrowth,
    ApiDealerNetworkPoint,
    ApiDealerOfflineHost,
    ApiDealerRestartResult,
} from '@core/services/dashboard/dealer-dashboard.interfaces';

/** Local Imports */
import { MockRoute } from './mock-backend.types';
import { single } from './mock-backend.util';
import { MockDealerAccount, mockDealerAccount } from './people.mock';

/** Short month names. */
const MONTHS: string[] = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
];

/** Long month names. */
const LONG_MONTHS: string[] = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
];

/** Month-end totals for two years ago, last year and this year. */
const GROWTH: { hosts: number[]; advertisers: number[] }[] = [
    {
        hosts: [0, 0, 0, 0, 0, 1, 2, 2, 3, 3, 4, 4],
        advertisers: [0, 0, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7],
    },
    {
        hosts: [5, 5, 5, 6, 6, 6, 7, 7, 8, 8, 9, 9],
        advertisers: [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 19, 20],
    },
    {
        hosts: [11, 12, 14, 15, 16, 19, 24, 28, 34, 39, 43, 45],
        advertisers: [22, 25, 27, 30, 33, 36, 39, 42, 46, 49, 52, 54],
    },
];

/** Made-up advertisers with their plays this week and last week. */
const AD_PLAYS: [string, number, number][] = [
    ['Ridge Roofing', 14200, 15600],
    ['Bright Smile Dental', 13300, 13000],
    ['Lakeview Realty', 9100, 10400],
    ['Peak Insurance', 7900, 7800],
    ['Metro Auto', 6600, 6500],
    ['Summit Realty', 3100, 6200],
    ['Canyon Credit Union', 4600, 5800],
    ['Wasatch Dental', 2743, 2600],
    ['Alpine HVAC', 4011, 3900],
    ['Valley Pizza', 1357, 1300],
    ['Red Rock Motors', 1303, 1300],
    ['Pioneer Bank', 1367, 1300],
    ['Snowbird Outfitters', 2530, 2600],
    ['Harbor Grill', 3929, 3900],
    ['City Fitness', 2543, 2600],
    ['Oak Street Cafe', 3803, 3900],
    ['Pine Auto Care', 3826, 3900],
    ['Lakeside Salon', 2669, 2600],
    ['Bridge Coffee', 4115, 3900],
    ['Temple Square Cafe', 3988, 3900],
    ['Granite Plumbing', 1375, 1300],
    ['Blue Sky Travel', 1326, 1300],
    ['Maple Pediatrics', 2589, 2600],
    ['Sunset Spa', 2648, 2600],
    ['Crossroads Church', 3891, 3900],
    ['Elite Barbers', 5128, 5200],
    ['Northside Vet', 3983, 3900],
    ['Desert Bloom Florist', 2609, 2600],
    ['Quick Lube', 4032, 3900],
    ['Prime Chiropractic', 3803, 3900],
    ['Family Eye Care', 2638, 2600],
    ['Main St Bakery', 3933, 3900],
    ['Riverwalk Law', 2630, 2600],
    ['Cornerstone Insurance', 3909, 3900],
    ['Golden Spoon Diner', 2707, 2600],
    ['TrueNorth Realty', 5408, 5200],
    ['Mountain Movers', 1328, 1300],
    ['Ace Hardware Provo', 3956, 3900],
    ['Liberty Tax', 2692, 2600],
    ['Bloom Yoga', 2664, 2600],
    ['Sparkle Car Wash', 1274, 1300],
    ['Heritage Funeral', 3840, 3900],
    ['Benchmark Builders', 2557, 2600],
    ['Westside Dental', 3931, 3900],
    ['Green Leaf Landscaping', 5080, 5200],
    ['Urban Threads', 3984, 3900],
    ['Copper Kettle', 2601, 2600],
    ['Summit Orthodontics', 2661, 2600],
    ['Fresh Market', 4062, 3900],
    ['Pixel Print Shop', 1359, 1300],
    ['Kid Zone Daycare', 2632, 2600],
    ['Nova Solar', 5074, 5200],
];

/** Hosts with offline licenses; the last one never comes back after a restart. */
let offlineHosts: ApiDealerOfflineHost[] = [
    {
        hostLocationId: 'main-st-dental',
        hostName: 'Main St Dental',
        offlineHours: 31,
        licenses: ['NTV-0012', 'NTV-0013', 'NTV-0014'].map((label) => ({
            licenseId: label,
            label,
        })),
    },
    {
        hostLocationId: 'joes-diner',
        hostName: "Joe's Diner",
        offlineHours: 26,
        licenses: ['NTV-0027', 'NTV-0028'].map((label) => ({ licenseId: label, label })),
    },
    {
        hostLocationId: 'sunrise-spa',
        hostName: 'Sunrise Spa',
        offlineHours: 25,
        licenses: ['NTV-0041'].map((label) => ({ licenseId: label, label })),
    },
];

/** Host that stays offline after a restart. */
const STUCK_HOST_ID = 'sunrise-spa';

/** Screens playing before any restart. */
let onlineScreens = 74;

/** Files that are in no playlist. */
let unusedFiles: string[] = [
    'Holiday promo.mp4',
    'Ridge Roofing spring.jpg',
    'Menu board v2.png',
    'Grand opening.mp4',
    'Dental cleaning ad.mp4',
    'Store hours.png',
];

/** Number of unused files, including the ones not listed. */
let unusedTotal = 64;

/** Turned-off licenses. */
let disabledLicenses: string[] = Array.from({ length: 8 }, (_, index) => `NTV-0${140 + index}`);

/**
 * Reads the dealer an admin is impersonating.
 *
 * @returns The impersonated dealer's account, or null outside an impersonation session.
 */
function impersonatedAccount(): MockDealerAccount | null {
    try {
        const raw = sessionStorage.getItem('ntv_impersonation');
        const dealerId = raw ? (JSON.parse(raw) as { dealerId?: string }).dealerId : null;
        return dealerId ? mockDealerAccount(dealerId) : null;
    } catch {
        return null;
    }
}

/** Builds the dashboard reply from the current state. */
function overview(): ApiDealerDashboard {
    const offline = offlineHosts.reduce((sum, host) => sum + host.licenses.length, 0);
    const account = impersonatedAccount();

    return {
        summary: account
            ? {
                  screens: {
                      online: account.onlineLicenses,
                      offline: account.offlineLicenses,
                      pending: account.pendingLicenses,
                  },
                  hosts: { total: account.hosts, lastMonth: account.hostsLastMonth },
                  advertisers: {
                      total: account.advertisers,
                      lastMonth: account.advertisersLastMonth,
                  },
              }
            : {
                  screens: { online: onlineScreens, offline, pending: 2 },
                  hosts: { total: 43, lastMonth: 39 },
                  advertisers: { total: 52, lastMonth: 49 },
              },
        licensesUpdatedAt: new Date().toISOString(),
        offlineHosts,
        unusedContent: {
            total: unusedTotal,
            items: unusedFiles.map((title) => ({ contentId: title, title })),
        },
        disabledLicenses: disabledLicenses.map((label) => ({ licenseId: label, label })),
        insights: {
            installations: {
                headline: 'Granite Plumbing install is 3 days overdue',
                overdue: 1,
                dueThisWeek: 1,
            },
            reports: {
                headline: 'All 49 proof-of-play reports for last month are ready',
                complete: 45,
                withMissingPlays: 4,
            },
            market: {
                headline: 'Dental advertisers growing across NTV360',
                changePercent: 34,
                previousAdvertisers: 48,
                currentAdvertisers: 64,
            },
        },
        content: {
            groups: [
                { label: 'Advertiser', count: 1 },
                { label: 'Host', count: 1 },
                { label: 'Channels', count: 1 },
                { label: 'Widgets', count: 1 },
                { label: 'Others', count: 9 },
            ],
            averageSeconds: 182,
            longestSeconds: 250,
            shortestSeconds: 105,
        },
    };
}

/**
 * Builds the growth points of one year, or the weeks of one of its months.
 *
 * @param year - Calendar year.
 * @param month - Month 1 to 12 for a weekly view.
 * @returns The growth reply.
 */
function networkGrowth(year: number, month: number | null): ApiDealerNetworkGrowth {
    const today = new Date();
    const thisYear = today.getFullYear();
    const years = [thisYear - 2, thisYear - 1, thisYear];
    const slot = Math.max(0, years.indexOf(year));
    const data = GROWTH[slot];
    const isCurrent = years[slot] === thisYear;
    const lastMonth = isCurrent ? today.getMonth() + 1 : 12;

    if (month && month <= lastMonth) {
        const index = month - 1;
        const isPartial = isCurrent && month === lastMonth;
        const weeks = isPartial ? Math.ceil(today.getDate() / 7) : month === 2 ? 4 : 5;
        const before = (key: 'hosts' | 'advertisers'): number =>
            index > 0 ? data[key][index - 1] : (GROWTH[slot - 1]?.[key][11] ?? 0);
        const at = (key: 'hosts' | 'advertisers', week: number): number =>
            Math.round(before(key) + ((data[key][index] - before(key)) * week) / weeks);

        return {
            years,
            lastMonth,
            points: Array.from({ length: weeks }, (_, order) => ({
                label: `Week ${order + 1}`,
                title: `Week ${order + 1} of ${LONG_MONTHS[index]} ${years[slot]}`,
                hosts: at('hosts', order + 1),
                advertisers: at('advertisers', order + 1),
            })),
        };
    }

    const points: ApiDealerNetworkPoint[] = MONTHS.slice(0, lastMonth).map((label, index) => ({
        label,
        title: `${LONG_MONTHS[index]} ${years[slot]}${isCurrent && index === lastMonth - 1 ? ' (to date)' : ''}`,
        hosts: data.hosts[index],
        advertisers: data.advertisers[index],
    }));

    if (isCurrent && lastMonth < 12) {
        points.unshift({
            label: 'Dec',
            title: `December ${years[slot] - 1}`,
            hosts: GROWTH[slot - 1].hosts[11],
            advertisers: GROWTH[slot - 1].advertisers[11],
        });
    }

    return { years, lastMonth, points };
}

/**
 * Builds plays per advertiser for a date range by scaling the weekly figures.
 *
 * @param from - First day, `YYYY-MM-DD`.
 * @param to - Last day, `YYYY-MM-DD`.
 * @returns The plays reply.
 */
function adPlays(from: string, to: string): ApiDealerAdPlays {
    const days = Math.max(
        1,
        Math.round((new Date(to).getTime() - new Date(from).getTime()) / 86_400_000) + 1,
    );
    const advertisers = AD_PLAYS.map(([businessName, week, previousWeek], index) => ({
        advertiserId: `ad-plays-${index + 1}`,
        businessName,
        plays: days === 7 ? week : Math.round(((week + previousWeek) / 14) * days),
        previousPlays: days === 7 ? previousWeek : Math.round((previousWeek / 7) * days * 0.98),
    }));

    return {
        playSeconds: advertisers.reduce((sum, row) => sum + row.plays, 0) * 15,
        newAdvertisers: 3,
        advertisers,
    };
}

/**
 * Restarts a host's offline licenses.
 *
 * @param hostLocationId - Host location id.
 * @returns Whether the licenses came back.
 */
function restartHost(hostLocationId: string): ApiDealerRestartResult {
    const host = offlineHosts.find((item) => item.hostLocationId === hostLocationId);
    if (!host || hostLocationId === STUCK_HOST_ID) return { isOnline: false };
    onlineScreens += host.licenses.length;
    offlineHosts = offlineHosts.filter((item) => item !== host);
    return { isOnline: true };
}

/** Mock routes of the Dealer dashboard. */
export const DEALER_DASHBOARD_MOCK_ROUTES: MockRoute[] = [
    { method: 'GET', path: '/api/dashboard/dealer', handler: () => single(overview()) },
    {
        method: 'GET',
        path: '/api/dashboard/dealer/network-growth',
        handler: (req) =>
            single(
                networkGrowth(
                    Number(req.query.get('year')),
                    Number(req.query.get('month')) || null,
                ),
            ),
    },
    {
        method: 'GET',
        path: '/api/dashboard/dealer/ad-plays',
        handler: (req) => single(adPlays(req.query.get('from') ?? '', req.query.get('to') ?? '')),
    },
    {
        method: 'POST',
        path: '/api/dashboard/dealer/offline-hosts/:id/restart',
        handler: (req) => single(restartHost(String(req.params['id']))),
    },
    {
        method: 'POST',
        path: '/api/dashboard/dealer/offline-hosts/:id/support',
        handler: () => null,
    },
    {
        method: 'POST',
        path: '/api/dashboard/dealer/unused-content/:id/playlist',
        handler: (req) => {
            const id = String(req.params['id']);
            if (unusedFiles.includes(id)) {
                unusedFiles = unusedFiles.filter((title) => title !== id);
                unusedTotal -= 1;
            }
            return null;
        },
    },
    {
        method: 'POST',
        path: '/api/dashboard/dealer/disabled-licenses/:id/enable',
        handler: (req) => {
            disabledLicenses = disabledLicenses.filter((id) => id !== String(req.params['id']));
            return null;
        },
    },
];
