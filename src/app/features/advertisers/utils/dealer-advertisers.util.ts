/** Third Party Imports */
import { TableStateEvent } from '@ntv360/component-pantry';

/** Core Imports */
import {
    ApiAdvertiser,
    ApiAdvertiserDailyPlays,
} from '@core/services/advertisers/advertisers.interface';

/** Local Imports */
import {
    AdvertiserChartGranularity,
    AdvertiserPlayState,
    AdvertiserSuggestionKey,
    AdvertiserSuggestionTag,
    DealerAdvertiserListRow,
} from '../interfaces/dealer-advertisers.interfaces';

/** Age after which active content is suggested for review. */
export const STALE_CONTENT_DAYS: number = 90;

/**
 * Formats an ISO date as `Nov 30, 2026`.
 *
 * @param iso - ISO date.
 * @returns The formatted date, or `'—'` when there is none.
 */
export function formatAdvertiserDate(iso: string | null | undefined): string {
    if (!iso) return '—';
    const date = new Date(iso);
    return Number.isNaN(date.getTime())
        ? '—'
        : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/**
 * Formats an ISO date as `Nov 3`.
 *
 * @param iso - ISO date.
 * @returns The month and day.
 */
export function formatMonthDay(iso: string): string {
    return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/**
 * Counts which seven-day window a past date falls in.
 *
 * @param iso - ISO date.
 * @param now - The current time.
 * @returns `0` for the last seven days, `1` for the seven before, and so on; null without a date.
 */
export function weeksSince(iso: string | null | undefined, now: Date = new Date()): number | null {
    if (!iso) return null;
    return Math.floor((now.getTime() - new Date(iso).getTime()) / (7 * 86_400_000));
}

/**
 * Counts whole days from today until a date.
 *
 * @param iso - ISO date.
 * @param today - Today.
 * @returns The days left, or null when there is no date.
 */
export function daysUntil(iso: string | null | undefined, today: Date = new Date()): number | null {
    if (!iso) return null;
    return Math.ceil((new Date(iso).getTime() - today.getTime()) / 86_400_000);
}

/**
 * Lists advertiser details, content or delivery that may warrant dealer attention.
 *
 * @param advertiser - Advertiser record.
 * @returns One suggestion for each detected condition.
 */
export function advertiserSuggestions(advertiser: ApiAdvertiser): AdvertiserSuggestionTag[] {
    const tags: AdvertiserSuggestionTag[] = [];
    if (!advertiser.website) tags.push({ key: 'website', label: 'Missing website' });
    if (!advertiser.socialLinks?.length)
        tags.push({ key: 'social', label: 'Missing social media' });
    if (!advertiser.address) tags.push({ key: 'address', label: 'Missing address' });
    if ((advertiser.activeContentCount ?? advertiser.contentCount ?? 0) === 0)
        tags.push({ key: 'content', label: 'No active content' });
    if (hasStaleContent(advertiser)) tags.push({ key: 'stale', label: 'Content may be stale' });

    return tags;
}

/**
 * Checks whether an advertiser's active content has not been updated for 90 days.
 *
 * @param advertiser - Advertiser record.
 * @param now - Current time used by tests.
 * @returns Whether the advertiser has active content old enough to review.
 */
export function hasStaleContent(advertiser: ApiAdvertiser, now: Date = new Date()): boolean {
    if (!(advertiser.activeContentCount ?? advertiser.contentCount ?? 0)) return false;
    const updatedAt = advertiser.lastContentUpdatedAt;
    if (!updatedAt) return false;
    const age = now.getTime() - new Date(updatedAt).getTime();
    return age >= STALE_CONTENT_DAYS * 86_400_000;
}

/** Suggestion keys related to profile completeness. */
export const PROFILE_SUGGESTION_KEYS: AdvertiserSuggestionKey[] = ['website', 'social', 'address'];

/**
 * Returns the recognizable platform name of a social-media URL.
 *
 * @param link - Social-media URL.
 * @returns Platform name or `Social link` for an unknown domain.
 */
export function socialPlatformName(link: string): string {
    const value = link.toLowerCase();
    if (value.includes('instagram.')) return 'Instagram';
    if (value.includes('facebook.') || value.includes('fb.com')) return 'Facebook';
    if (value.includes('tiktok.')) return 'TikTok';
    if (value.includes('linkedin.')) return 'LinkedIn';
    if (value.includes('youtube.') || value.includes('youtu.be')) return 'YouTube';
    if (value.includes('x.com') || value.includes('twitter.')) return 'X';
    return 'Social link';
}

/**
 * Returns short initials for a social platform chip.
 *
 * @param link - Social-media URL.
 * @returns Platform initials.
 */
export function socialPlatformInitials(link: string): string {
    const initials: Record<string, string> = {
        Instagram: 'IG',
        Facebook: 'f',
        TikTok: 'TT',
        LinkedIn: 'in',
        YouTube: 'YT',
        X: 'X',
        'Social link': '↗',
    };
    return initials[socialPlatformName(link)];
}

/**
 * Makes a saved external link navigable when it has no protocol.
 *
 * @param link - Saved web address.
 * @returns Absolute HTTP or HTTPS address.
 */
export function externalLinkHref(link: string): string {
    return /^https?:\/\//i.test(link) ? link : `https://${link}`;
}

/**
 * Maps an advertiser record to a table row.
 *
 * @param advertiser - Advertiser record.
 * @returns The row.
 */
export function toAdvertiserRow(advertiser: ApiAdvertiser): DealerAdvertiserListRow {
    const locationCount = advertiser.locationCount ?? 0;
    const downCount = advertiser.downLocationCount ?? 0;
    const playState: AdvertiserPlayState = downCount ? 'down' : locationCount ? 'playing' : 'none';
    const suggestions = advertiserSuggestions(advertiser);

    return {
        id: advertiser.advertiserId,
        name: advertiser.businessName,
        region: advertiser.region || '—',
        state: advertiser.state || '—',
        city: advertiser.city ?? '',
        category: advertiser.category || '—',
        contentCount: advertiser.contentCount ?? 0,
        locationCount,
        downCount,
        suggestions,
        hasProspectAnalyzer: advertiser.hasProspectAnalyzer ?? false,
        canRequestProspect: !!advertiser.hasProspectAnalyzer && !advertiser.prospectRequestedAt,
        suggestionLabels: suggestions.map((tag) => tag.label).join(', ') || '—',
        plays: advertiser.monthlyPlays ?? 0,
        status: locationCount ? 'Active' : 'Inactive',
        playState,
        createdAt: advertiser.createdAt ?? '',
        dealers: (advertiser.dealer ? [advertiser.dealer] : []).map((dealer) => ({
            name: dealer.businessName,
            tag: dealer.region || undefined,
        })),
        dealerNames: advertiser.dealer?.businessName ?? '',
        phone: advertiser.phone ?? '',
        website: advertiser.website ?? '',
    };
}

/**
 * Groups daily plays into days, weeks starting Monday, or months.
 *
 * @param daily - Plays per day, oldest first.
 * @param granularity - How to group the days.
 * @returns One entry per group with its label and total plays.
 */
export function groupDailyPlays(
    daily: ApiAdvertiserDailyPlays[],
    granularity: AdvertiserChartGranularity,
): { label: string; plays: number }[] {
    const groups = new Map<string, { label: string; plays: number }>();
    daily.forEach(({ date, plays }) => {
        const day = new Date(`${date}T00:00:00`);
        let key = date;
        let label = day.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        if (granularity === 'week') {
            const monday = new Date(day);
            monday.setDate(day.getDate() - ((day.getDay() + 6) % 7));
            key = monday.toDateString();
            label = monday.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        } else if (granularity === 'month') {
            key = `${day.getFullYear()}-${day.getMonth()}`;
            label = day.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
        }
        const group = groups.get(key) ?? { label, plays: 0 };
        group.plays += plays;
        groups.set(key, group);
    });
    return [...groups.values()];
}

/**
 * Says how long ago something happened.
 *
 * @param iso - ISO date.
 * @param now - The current time.
 * @returns For example `5 min ago`, `2 h ago` or `3 d ago`.
 */
export function formatTimeAgo(iso: string, now: Date = new Date()): string {
    const minutes = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 60_000));
    if (minutes < 60) return `${minutes} min ago`;
    const hours = Math.round(minutes / 60);
    return hours < 24 ? `${hours} h ago` : `${Math.round(hours / 24)} d ago`;
}

/**
 * Orders table rows by the column picked in the header, keeping empty cells last.
 *
 * @param rows - Rows to order.
 * @param state - Table state, or null before a column is picked.
 * @returns A new ordered list, or the rows as given when no column is picked.
 */
export function sortTableRows<T extends object>(rows: T[], state: TableStateEvent | null): T[] {
    const field = state?.sortField;
    if (!field) return rows;
    const direction = state.sortOrder === 'desc' ? -1 : 1;
    const valueOf = (row: T): unknown => (row as Record<string, unknown>)[field];
    const isEmpty = (value: unknown): boolean =>
        value === null || value === undefined || value === '' || value === '—';

    return [...rows].sort((first, second) => {
        const a = valueOf(first);
        const b = valueOf(second);
        if (isEmpty(a) || isEmpty(b)) return Number(isEmpty(a)) - Number(isEmpty(b));
        const order =
            typeof a === 'number' && typeof b === 'number'
                ? a - b
                : String(a).localeCompare(String(b));
        return order * direction;
    });
}
