/** Core Imports */
import {
    ApiAdvertiser,
    ApiAdvertiserContent,
    ApiAdvertiserDailyPlays,
    ApiAdvertiserPlayLocation,
    ApiAdvertiserProfile,
    ApiAdvertiserProofReport,
    ApiProofReportAd,
} from '@core/services/advertisers/advertisers.interface';
import { ApiHostLocation } from '@core/services/hosts/hosts.interfaces';

/** Milliseconds in one day. */
const DAY_MS: number = 86_400_000;

/** Weight of the first file when plays are shared among files; later files get less, so the best ads stand out. */
const FILE_WEIGHT_BASE: number = 1000;

/** Seconds one play of an image lasts. */
const IMAGE_PLAY_SECONDS: number = 15;

/** Seconds one play of a video lasts when the file has no length. */
const VIDEO_PLAY_SECONDS: number = 30;

/** Plays of the month before, as a share of the month before that, for the three-month chart. */
const EARLIER_MONTH_RATIO: number = 1.07;

/** Short month names. */
const MONTH_LABELS: string[] = [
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

/** Category per advertiser seed, in seed order. */
const CATEGORIES: string[] = [
    'Retail',
    'Real Estate',
    'Automotive',
    'Insurance',
    'Finance',
    'Retail',
    'Retail',
    'Events',
    'Telecom',
    'Finance',
    'Events',
    'Health',
    'Finance',
    'Retail',
    'Home Services',
    'Retail',
    'Fitness',
    'Home Services',
    'Home Services',
    'Real Estate',
];

/** Host categories whose visitors may fit each advertiser category. */
const HOST_CATEGORY_COMPATIBILITY: Record<string, string[]> = {
    Automotive: ['Car Wash', 'Auto Service', 'Coffee Shop', 'Restaurant', 'Retail'],
    Cafe: ['Gym', 'Retail', 'Grocery', 'Salon', 'Barber Shop'],
    Dental: ['Gym', 'Pharmacy', 'Clinic', 'Coffee Shop', 'Retail'],
    Events: ['Restaurant', 'Bar', 'Brewery', 'Arcade', 'Bowling Alley', 'Cafe'],
    Finance: ['Coffee Shop', 'Gym', 'Restaurant', 'Retail', 'Grocery'],
    Fitness: ['Cafe', 'Coffee Shop', 'Grocery', 'Retail', 'Salon'],
    Food: ['Gym', 'Retail', 'Grocery', 'Salon', 'Barber Shop'],
    Health: ['Gym', 'Pharmacy', 'Clinic', 'Coffee Shop', 'Retail'],
    'Home Services': ['Coffee Shop', 'Restaurant', 'Retail', 'Grocery', 'Gym'],
    Insurance: ['Coffee Shop', 'Gym', 'Restaurant', 'Retail', 'Grocery'],
    Legal: ['Coffee Shop', 'Gym', 'Restaurant', 'Retail', 'Grocery'],
    'Real Estate': ['Coffee Shop', 'Gym', 'Restaurant', 'Retail', 'Grocery'],
    Retail: ['Restaurant', 'Coffee Shop', 'Gym', 'Grocery', 'Salon'],
    Telecom: ['Coffee Shop', 'Restaurant', 'Retail', 'Grocery', 'Gym'],
};

/** Days until each running deal ends. */
const END_IN_DAYS: number[] = [31, 18, 120, 6, 75, 200, 25, 160, 98, 12, 140, 54, 230, 27, 88, 300];

/** Large libraries of some seeded advertisers, by seed index; the rest hold three files or fewer. */
const LARGE_LIBRARIES: Record<number, number> = {
    0: 100,
    1: 75,
    2: 50,
    5: 35,
    6: 20,
    8: 10,
};

/**
 * Hosts of some seeded advertisers, as host seed indexes by advertiser seed index. The rest play
 * at their own dealer's first hosts.
 */
export const ADVERTISER_HOST_SEEDS: Record<number, number[]> = {
    0: [0, 1, 2, 3, 5, 19, 24, 30, 33, 17, 28, 25],
    1: [3, 5, 4, 33, 34, 9, 10, 17],
    2: [6, 7, 8, 27, 23, 24, 12, 29, 32, 13],
    5: [14, 15, 16, 30, 31, 25],
    6: [17, 18, 22, 34, 10],
    8: [21, 22, 20, 26],
    16: [2, 1],
    17: [4, 34, 11],
    18: [8, 28],
    19: [11, 10, 9],
};

/** Whether the dummy dealer availed the Prospect Analyzer; set false to review the other view. */
export const DEALER_HAS_PROSPECT_ANALYZER: boolean = true;

/** Plays scheduled on one screen in one day. */
const PLAYS_PER_SCREEN_DAY: number = 100;

/** Dummy current-to-previous period ratios used to vary advertiser play trends. */
const PLAY_TREND_RATIOS: number[] = [1.12, 0.92, 1.06, 0.86, 1];

/** Ages in days of the recently added seeded advertisers, by seed index. */
export const RECENT_ADVERTISER_AGES: Record<number, number> = {
    14: 16,
    15: 12,
    16: 10,
    17: 8,
    18: 4,
    19: 2,
};

/** Reasons a location stops playing. */
const GAP_REASONS: string[] = [
    'Screen offline since Tue 9:00 AM',
    'Playlist removed Wed 2:15 PM',
    'Content still downloading since Mon',
];

/** Sample ad titles with their kind. */
const AD_TITLES: [string, 'image' | 'video'][] = [
    ['Spring Promo', 'video'],
    ['Holiday Offer', 'image'],
    ['Grand Opening', 'image'],
    ['Weekend Special', 'video'],
    ['Free Consultation', 'image'],
];

/** Social networks distributed across the seeded advertiser profiles. */
const SOCIAL_NETWORKS: string[] = [
    'instagram.com',
    'facebook.com',
    'tiktok.com',
    'linkedin.com/company',
    'youtube.com/@',
];

/** Playlist names used on sample content. */
const PLAYLIST_NAMES: string[] = ['Lobby Loop', 'Main Show', 'Weekend Specials', 'Front Counter'];

/**
 * Returns an ISO timestamp the given number of days from now.
 *
 * @param days - Days from now; negative values are in the past.
 * @returns The ISO timestamp.
 */
function fromNow(days: number): string {
    return new Date(Date.now() + days * DAY_MS).toISOString();
}

/**
 * Returns the phone number the latest ad of a seeded advertiser carries.
 *
 * @param index - Seed index.
 * @returns The phone number.
 */
function seedPhone(index: number): string {
    return `+1 (555) 01${String(index).padStart(2, '0')}-${String(2000 + index * 37).slice(0, 4)}`;
}

/** Tag names the seeded advertisers draw from. */
const ADVERTISER_TAGS = ['Premium', 'Seasonal', 'Local', 'Renewal due', 'New'];

/**
 * Builds the book-of-business fields of one seeded advertiser.
 *
 * @param index - Seed index.
 * @param name - Business name.
 * @param isActive - Whether the advertiser is active.
 * @param hostCount - Host locations of the owning dealer.
 * @returns The proposed advertiser fields.
 */
export function advertiserExtras(
    index: number,
    name: string,
    isActive: boolean,
    hostCount: number,
): Partial<ApiAdvertiser> {
    const contentCount =
        isActive && index % 9 !== 4 ? (LARGE_LIBRARIES[index] ?? 1 + (index % 3)) : 0;
    const locationCount = contentCount
        ? (ADVERTISER_HOST_SEEDS[index]?.length ??
          Math.max(1, Math.min(hostCount, 2 + (index % 5))))
        : 0;
    const downLocationCount =
        locationCount > 1 && index % 6 === 2
            ? Math.min(2, locationCount - 1)
            : locationCount > 1 && index % 10 === 7
              ? 1
              : 0;
    const activeContentCount = contentCount && index % 8 !== 5 ? Math.max(1, contentCount - 1) : 0;
    const slug = name
        .toLowerCase()
        .replace(/&/g, 'and')
        .replace(/[^a-z0-9]+/g, '');
    const socialLinks =
        index % 5 === 0
            ? []
            : Array.from({ length: 1 + (index % 3) }, (_, offset) => {
                  const network = SOCIAL_NETWORKS[(index + offset) % SOCIAL_NETWORKS.length];
                  return `https://${network}/${slug}`.replace('@/', '@');
              });

    return {
        category: CATEGORIES[index % CATEGORIES.length],
        isActive,
        contentCount,
        activeContentCount,
        lastContentUpdatedAt: contentCount
            ? fromNow(index % 6 === 2 ? -150 : -(8 + (index % 24)))
            : null,
        hasProspectAnalyzer: DEALER_HAS_PROSPECT_ANALYZER,
        locationCount,
        downLocationCount,
        dealEndDate: contentCount ? fromNow(END_IN_DAYS[index % END_IN_DAYS.length]) : null,
        phone: seedPhone(index),
        email: index % 4 === 1 ? '' : `hello@${slug}.example.com`,
        website: index % 3 === 0 ? '' : `${slug}.example.com`,
        socialLinks,
        tags:
            index % 4 === 3
                ? []
                : Array.from(
                      { length: 1 + (index % 3) },
                      (_, offset) => ADVERTISER_TAGS[(index + offset) % ADVERTISER_TAGS.length],
                  ),
        latitude: Number((30 + (index % 10) * 1.7).toFixed(4)),
        longitude: Number((-120 + (index % 12) * 2.4).toFixed(4)),
    };
}

/** The days the plays figures cover. */
export interface MockPlaysPeriod {
    /** First day, `YYYY-MM-DD`; null for the start of this month. */
    from: string | null;
    /** Last day, `YYYY-MM-DD`; null for today. */
    to: string | null;
}

/**
 * Counts the days of a period that have happened, and says whether it reaches today.
 *
 * @param period - Requested days.
 * @returns The number of days and whether today is included.
 */
function periodDays(period: MockPlaysPeriod): { days: number; reachesToday: boolean } {
    const today = new Date();
    const midnight = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    const parse = (value: string | null, fallback: number): number =>
        value ? new Date(`${value}T00:00:00`).getTime() : fallback;
    const from = parse(period.from, new Date(today.getFullYear(), today.getMonth(), 1).getTime());
    const to = Math.min(parse(period.to, midnight), midnight);

    return {
        days: Math.max(0, Math.round((to - from) / DAY_MS) + 1),
        reachesToday: to >= midnight,
    };
}

/**
 * Builds the locations an advertiser's ads are scheduled at.
 *
 * @param advertiser - Advertiser record.
 * @param index - Seed index.
 * @param hosts - Hosts of the owning dealer.
 * @param period - Number of days the figures cover, and whether they include today.
 * @returns One row per scheduled location, playing ones first.
 */
function buildLocations(
    advertiser: ApiAdvertiser,
    index: number,
    hosts: ApiHostLocation[],
    period: { days: number; reachesToday: boolean },
): ApiAdvertiserPlayLocation[] {
    const { days, reachesToday } = period;
    const count = Math.min(advertiser.locationCount ?? 0, hosts.length);
    const firstDown = count - Math.min(advertiser.downLocationCount ?? 0, count);

    return hosts.slice(0, count).map((host, order) => {
        const isDown = order >= firstDown;
        const isPlaying = !isDown || !reachesToday;
        const screens = 1 + ((index + order) % 2);
        const scheduled = PLAYS_PER_SCREEN_DAY * screens * days;
        const rate = isPlaying
            ? 0.96 + ((index + order) % 4) * 0.01
            : 0.55 + ((index + order) % 3) * 0.06;

        return {
            hostLocationId: host.hostLocationId,
            hostName: host.hostLocationName,
            screens,
            plays: Math.round(scheduled * rate),
            scheduled,
            isPlaying,
            gapReason: isPlaying ? null : GAP_REASONS[(index + order) % GAP_REASONS.length],
        };
    });
}

/**
 * Builds an advertiser's sample images and videos.
 *
 * @param advertiser - Advertiser record.
 * @param index - Seed index.
 * @returns The content rows.
 */
function buildContent(advertiser: ApiAdvertiser, index: number): ApiAdvertiserContent[] {
    const count = advertiser.contentCount ?? 0;
    const age = advertiser.createdAt
        ? Math.max(1, Math.floor((Date.now() - Date.parse(advertiser.createdAt)) / DAY_MS))
        : 1;
    const latestAge = advertiser.lastContentUpdatedAt
        ? Math.max(
              0,
              Math.floor((Date.now() - Date.parse(advertiser.lastContentUpdatedAt)) / DAY_MS),
          )
        : 0;
    const activeCount = advertiser.activeContentCount ?? count;

    return Array.from({ length: count }, (_, order) => {
        const [name, kind] = AD_TITLES[(index + order) % AD_TITLES.length];
        const round = Math.floor(order / AD_TITLES.length);
        const title = round ? `${name} ${round + 1}` : name;
        const isScheduled = order < activeCount;
        const playlists = isScheduled
            ? [0, 1].map((slot) => ({
                  id: `playlist-${(index + order + slot) % PLAYLIST_NAMES.length}`,
                  name: PLAYLIST_NAMES[(index + order + slot) % PLAYLIST_NAMES.length],
              }))
            : [];

        return {
            contentId: `${advertiser.advertiserId}-ad-${order + 1}`,
            title: `${title}.${kind === 'video' ? 'mp4' : 'jpg'}`,
            kind,
            thumbnailUrl: `https://picsum.photos/seed/${advertiser.alias}-${order}/640/360`,
            durationSeconds: kind === 'video' ? [15, 30, 10][order % 3] : null,
            sizeBytes: Math.round((1.2 + ((index + order) % 7) * 0.9) * 1_048_576),
            uploadedAt: fromNow(-(latestAge + Math.floor((order * age) / count))),
            isScheduled,
            downLocationCount: order === 0 ? (advertiser.downLocationCount ?? 0) : 0,
            weeklyPlays: 0,
            playlists,
            blocks: playlists.slice(0, order % 2),
            plays: 0,
            scheduled: 0,
        };
    });
}

/**
 * Splits a whole number by weight, giving the rounding remainder to the first share.
 *
 * @param total - Number to split.
 * @param weights - Weight of each share.
 * @returns The shares, adding up to the total.
 */
function splitByWeight(total: number, weights: number[]): number[] {
    const sum = weights.reduce((all, weight) => all + weight, 0);
    if (!sum) return weights.map(() => 0);
    const shares = weights.map((weight) => Math.floor((total * weight) / sum));
    const first = weights.findIndex((weight) => weight > 0);
    shares[first] += total - shares.reduce((all, share) => all + share, 0);
    return shares;
}

/**
 * Shares the host locations' plays among the files in playlists, so both views add up.
 *
 * @param content - The advertiser's files.
 * @param locations - Scheduled locations with their plays.
 * @returns The files with their plays; a file that is down misses the most.
 */
function withPlays(
    content: ApiAdvertiserContent[],
    locations: ApiAdvertiserPlayLocation[],
): ApiAdvertiserContent[] {
    const scheduled = locations.reduce((sum, location) => sum + location.scheduled, 0);
    const missed = scheduled - locations.reduce((sum, location) => sum + location.plays, 0);
    const weights = content.map((item, order) =>
        item.isScheduled
            ? Math.round((FILE_WEIGHT_BASE / (order + 1)) * (1 + ((order * 7) % 5) / 10))
            : 0,
    );
    const planned = splitByWeight(scheduled, weights);
    const losses = splitByWeight(
        missed,
        weights.map((weight, order) =>
            content[order].downLocationCount ? weight * 6 : weight * (1 + (order % 3)),
        ),
    );

    return content.map((item, order) => ({
        ...item,
        scheduled: planned[order],
        plays: Math.max(0, planned[order] - losses[order]),
    }));
}

/**
 * Spreads the plays of a period over its days, with a gentle weekly rhythm.
 *
 * @param period - Requested days.
 * @param total - Plays of the whole period.
 * @param seed - Varies the pattern between advertisers.
 * @returns One entry per day that has happened, adding up to the total.
 */
function buildDailyPlays(
    period: MockPlaysPeriod,
    total: number,
    seed: number,
): ApiAdvertiserDailyPlays[] {
    const today = new Date();
    const start = period.from
        ? new Date(`${period.from}T00:00:00`)
        : new Date(today.getFullYear(), today.getMonth(), 1);
    const { days } = periodDays(period);
    const dates = Array.from({ length: days }, (_, step) => {
        const day = new Date(start.getTime() + step * DAY_MS);
        return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
    });
    const shares = splitByWeight(
        total,
        dates.map((_, step) => 8 + ((step * 5 + seed * 3) % 7) + (step % 7 > 4 ? -2 : 0)),
    );
    return dates.map((date, step) => ({ date, plays: shares[step] }));
}

/**
 * Builds the profile page reply for one advertiser.
 *
 * @param advertiser - Advertiser record.
 * @param index - Seed index; new advertisers pass their position in the store.
 * @param hosts - Hosts the advertiser can play at, in order.
 * @param otherHosts - Remaining hosts, used for host matches.
 * @param period - Days the plays figures cover.
 * @returns The profile.
 */
export function buildAdvertiserProfile(
    advertiser: ApiAdvertiser,
    index: number,
    hosts: ApiHostLocation[],
    otherHosts: ApiHostLocation[],
    period: MockPlaysPeriod,
): ApiAdvertiserProfile {
    const locations = buildLocations(advertiser, index, hosts, periodDays(period));
    const currentPlays = locations.reduce((sum, location) => sum + location.plays, 0);
    const trendRatio = PLAY_TREND_RATIOS[index % PLAY_TREND_RATIOS.length];
    const previousPeriodPlays = currentPlays ? Math.round(currentPlays / trendRatio) : 0;
    const files = buildContent(advertiser, index);
    const week = withPlays(
        files,
        buildLocations(advertiser, index, hosts, { days: 7, reachesToday: true }),
    );
    const content = withPlays(files, locations).map((item, order) => ({
        ...item,
        weeklyPlays: week[order].plays,
    }));
    const lastAdTitle = content[0]?.title ?? null;
    const sinceCreated = (iso: string): string =>
        advertiser.createdAt && advertiser.createdAt > iso ? advertiser.createdAt : iso;
    const lastAdReadAt = lastAdTitle ? sinceCreated(fromNow(-7)) : null;
    const scheduledIds = new Set(locations.map((location) => location.hostLocationId));
    const compatibleCategories = HOST_CATEGORY_COMPATIBILITY[advertiser.category ?? ''] ?? [];
    const matches = [...hosts, ...otherHosts]
        .filter(
            (host) =>
                !scheduledIds.has(host.hostLocationId) &&
                host.hostLocationName !== advertiser.businessName &&
                compatibleCategories.includes(host.category ?? ''),
        )
        .slice(0, 3);
    const previousPhone = `+1 (555) 01${String(index).padStart(2, '0')}-${String(4100 + index * 11).slice(0, 4)}`;

    return {
        advertiser,
        lastAdTitle,
        lastAdReadAt,
        logsUpdatedAt: new Date(Date.now() - 2 * 3_600_000).toISOString(),
        previousPeriodPlays,
        dailyPlays: buildDailyPlays(period, currentPlays, index),
        proofReportSentAt: null,
        locations,
        content,
        hostMatches: matches.map((host, order) => ({
            hostLocationId: host.hostLocationId,
            hostName: host.hostLocationName,
            category: host.category ?? 'Business',
            distanceMiles: Number((1.2 + order * 0.8 + (index % 3) * 0.3).toFixed(1)),
            matchReason: `${advertiser.category ?? 'Business'} audience fit at a ${host.category ?? 'business'} host`,
        })),
        history: [
            ...(lastAdTitle
                ? [
                      {
                          changeId: 'phone',
                          changedAt: lastAdReadAt!,
                          field: 'Phone',
                          change: `${previousPhone} → ${seedPhone(index)}`,
                          source: `Ad “${lastAdTitle}”`,
                          isByDealer: false,
                          restorablePhone: previousPhone,
                      },
                      {
                          changeId: 'location',
                          changedAt: sinceCreated(fromNow(-13)),
                          field: 'Location',
                          change: `Moved to ${advertiser.address}`,
                          source: `Ad “${content[1]?.title ?? lastAdTitle}”`,
                          isByDealer: false,
                          restorablePhone: null,
                      },
                  ]
                : []),
            {
                changeId: 'created',
                changedAt: advertiser.createdAt ?? fromNow(-90),
                field: 'Profile created',
                change: 'Name, category, phone and location saved',
                source: 'Created by the dealer',
                isByDealer: false,
                restorablePhone: null,
            },
        ],
    };
}

/**
 * Formats a date as `YYYY-MM-DD` in local time.
 *
 * @param date - Date to format.
 * @returns The day.
 */
function isoDay(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/**
 * Builds the proof-of-play report of an advertiser from its profile for the same days.
 *
 * @param profile - Profile whose plays cover the report period.
 * @param hosts - Hosts, to read the city of each location.
 * @param period - First and last day of the report.
 * @param goalPlays - Play goal asked for; null for none.
 * @returns Everything the report shows.
 */
export function buildProofReport(
    profile: ApiAdvertiserProfile,
    hosts: ApiHostLocation[],
    period: { from: string; to: string },
    goalPlays: number | null,
): ApiAdvertiserProofReport {
    const { advertiser } = profile;
    const start = new Date(`${period.from}T00:00:00`);
    const end = new Date(`${period.to}T00:00:00`);
    const isSingleMonth =
        start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth();
    const totalPlays = profile.locations.reduce((sum, location) => sum + location.plays, 0);
    const ads: ApiProofReportAd[] = profile.content
        .filter((item) => item.plays > 0)
        .sort((first, second) => second.plays - first.plays)
        .map((item) => {
            const seconds =
                item.durationSeconds ??
                (item.kind === 'image' ? IMAGE_PLAY_SECONDS : VIDEO_PLAY_SECONDS);
            return {
                title: item.title.replace(/\.[^.]+$/, ''),
                kind: item.kind,
                durationSeconds: seconds,
                thumbnailUrl: item.thumbnailUrl,
                plays: item.plays,
                hoursOnScreen: (item.plays * seconds) / 3600,
                locationCount: item.locations?.length ?? 0,
            };
        });
    const hoursOnScreen = ads.reduce((sum, ad) => sum + ad.hoursOnScreen, 0);
    const hoursPerPlay = totalPlays ? hoursOnScreen / totalPlays : 0;
    const monthLabel = (offset: number): string =>
        MONTH_LABELS[new Date(start.getFullYear(), start.getMonth() + offset, 1).getMonth()];
    const campaignStart = new Date(start.getFullYear(), start.getMonth() - 1, 1);
    const campaignEnd = new Date(campaignStart.getFullYear(), campaignStart.getMonth() + 3, 0);
    const initials = advertiser.businessName
        .split(/\s+/)
        .map((word) => word[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();

    return {
        reportNumber: `PoP-${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${initials}`,
        issuedAt: new Date().toISOString(),
        dataAsOf: profile.logsUpdatedAt,
        advertiserName: advertiser.businessName,
        preparedBy: profile.locations[0]?.dealerName ?? 'NTV360',
        periodStart: period.from,
        periodEnd: period.to,
        totalPlays,
        previousPlays: profile.previousPeriodPlays,
        hoursOnScreen,
        months: [
            {
                label: isSingleMonth ? monthLabel(-2) : 'Two periods ago',
                plays: Math.round(profile.previousPeriodPlays / EARLIER_MONTH_RATIO),
            },
            {
                label: isSingleMonth ? monthLabel(-1) : 'Previous period',
                plays: profile.previousPeriodPlays,
            },
            { label: isSingleMonth ? monthLabel(0) : 'This period', plays: totalPlays },
        ],
        goal: goalPlays
            ? {
                  targetPlays: goalPlays,
                  campaignStart: isoDay(campaignStart),
                  campaignEnd: isoDay(campaignEnd),
              }
            : null,
        dailyPlays: profile.dailyPlays ?? [],
        locations: profile.locations
            .map((location) => {
                const host = hosts.find((item) => item.hostLocationId === location.hostLocationId);
                return {
                    hostName: location.hostName,
                    place: host ? `${host.city}, ${host.state}` : '',
                    screens: location.screens,
                    plays: location.plays,
                    hoursOnScreen: location.plays * hoursPerPlay,
                };
            })
            .sort((first, second) => second.plays - first.plays),
        ads,
    };
}
