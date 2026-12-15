/** Core Imports */
import {
    ApiActivityFeedDetails,
    ApiActivityFeedRow,
    ApiActivityKpi,
    ApiActivityKpiBucket,
    ApiActivityLogMeta,
} from '@core';

/** Feature Imports */
import { formatActivityDateTime } from '@features/dealers/components/dealer-activity-tab/dealer-activity-tab.utils';

/** Shared Imports */
import { FilterOption } from '@shared';
import { SVG_ICONS } from '@shared/constants';
import { Stats, StatsData } from '@shared/interfaces';
import { createStatItem, createTrendStat } from '@shared/utils';

/** Local Imports */
import {
    ACTIVITY_LOGS_ACTION_LABELS,
    ACTIVITY_LOGS_CHANGE_FIELD_LABELS,
    ACTIVITY_LOGS_EMPTY_VALUE,
    ACTIVITY_LOGS_EXTRA_MODULES,
    ACTIVITY_LOGS_FILTER_ALL,
    ACTIVITY_LOGS_FILTER_IDS,
    ACTIVITY_LOGS_TARGET_LABELS,
    ACTIVITY_LOGS_TREND_FLAT_CLASS,
    ACTIVITY_LOGS_USER_ID_FIELDS,
} from '../constants/activity-logs.constants';
import {
    ActivityFilterSelection,
    ActivityLogChange,
    ActivityTimeframeOption,
    ActivityTimeRange,
    UiActivityLog,
} from '../interfaces/activity-logs.interfaces';

/**
 * Formats one recorded value of a changed field.
 *
 * @param value - Previous or new value.
 * @param userNames - Full names keyed by user id, used for user id fields.
 * @returns The value as text, or the empty placeholder.
 */
function formatChangeValue(value: unknown, userNames?: Record<string, string>): string {
    if (value === null || value === undefined || value === '') return ACTIVITY_LOGS_EMPTY_VALUE;
    if (userNames && typeof value === 'string') return userNames[value] ?? value;
    return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

/**
 * Resolves the display label of a changed field; unmapped keys become Title Case.
 *
 * @param field - Raw field key, snake_case or camelCase.
 * @returns The display label.
 */
export function formatChangeFieldLabel(field: string): string {
    const mapped = ACTIVITY_LOGS_CHANGE_FIELD_LABELS[field];
    if (mapped) return mapped;

    return field
        .replace(/([a-z\d])([A-Z])/g, '$1 $2')
        .replace(/_/g, ' ')
        .trim()
        .replace(/\b\w/g, (char) => char.toUpperCase());
}

/**
 * Splits the changed fields of an event into label, previous and new value.
 *
 * @param details - Event details from the feed.
 * @param userNames - Full names keyed by user id, shown in place of user id fields.
 * @returns One entry per changed field, empty when none were recorded.
 */
export function buildActivityChangeFields(
    details: ApiActivityFeedDetails | undefined,
    userNames: Record<string, string> = {},
): ActivityLogChange[] {
    const changed = details?.changed;
    if (!changed || typeof changed !== 'object') return [];

    return Object.entries(changed).map(([field, pair]) => {
        const [previous, next] = Array.isArray(pair) ? pair : [undefined, pair];
        const names = ACTIVITY_LOGS_USER_ID_FIELDS.includes(field) ? userNames : undefined;
        return {
            label: formatChangeFieldLabel(field),
            previous: formatChangeValue(previous, names),
            next: formatChangeValue(next, names),
        };
    });
}

/**
 * Lists the changed fields of an event as `Field: previous → new`.
 *
 * @param details - Event details from the feed.
 * @param userNames - Full names keyed by user id, shown in place of user id fields.
 * @returns One line per changed field, empty when none were recorded.
 */
export function formatActivityChanges(
    details: ApiActivityFeedDetails | undefined,
    userNames: Record<string, string> = {},
): string[] {
    return buildActivityChangeFields(details, userNames).map(
        ({ label, previous, next }) => `${label}: ${previous} → ${next}`,
    );
}

/**
 * Collects the user ids recorded in the user id fields of the given rows.
 *
 * @param rows - Feed rows from the API.
 * @returns Unique user ids.
 */
export function collectActivityUserIds(rows: ApiActivityFeedRow[]): string[] {
    const ids = rows.flatMap((row) =>
        Object.entries(row.details?.changed ?? {})
            .filter(([field]) => ACTIVITY_LOGS_USER_ID_FIELDS.includes(field))
            .flatMap(([, pair]) => (Array.isArray(pair) ? pair : [pair])),
    );
    return [...new Set(ids.filter((id): id is string => typeof id === 'string' && id !== ''))];
}

/**
 * Maps a feed row into an Activity Logs table row.
 *
 * @param row - Feed row from the API.
 * @param userNames - Full names keyed by user id, shown in place of user id fields.
 * @returns The table row.
 */
export function mapActivityFeedRowToUi(
    row: ApiActivityFeedRow,
    userNames: Record<string, string> = {},
): UiActivityLog {
    const empty = ACTIVITY_LOGS_EMPTY_VALUE;
    const target = row.target?.name || empty;
    const module = row.module || empty;
    const action = row.action ? (ACTIVITY_LOGS_ACTION_LABELS[row.action] ?? row.action) : '';
    const entity = row.target?.type
        ? (ACTIVITY_LOGS_TARGET_LABELS[row.target.type] ?? row.target.type.replace(/_/g, ' '))
        : '';
    const subject = [entity, row.target?.name].filter(Boolean).join(' ') || row.module;
    const sentence = [action, subject].filter(Boolean).join(' ');

    return {
        id: row.eventId,
        activityTarget: sentence || empty,
        user: row.actor?.name || empty,
        role: row.actor?.role || empty,
        module,
        action: action || empty,
        dateTime: formatActivityDateTime(row.time),
        createdAt: row.time,
        details: {
            logId: row.logId || empty,
            module,
            target,
            ipAddress: row.ip || empty,
            device: row.device || empty,
            changes: formatActivityChanges(row.details, userNames),
            changeFields: buildActivityChangeFields(row.details, userNames),
        },
    };
}

/**
 * Builds the comparison stat of a KPI card; a flat change shows a neutral badge with no arrow.
 *
 * @param label - Comparison period label.
 * @param bucket - KPI bucket.
 * @returns The stat rendered under the card total.
 */
function buildKpiTrend(label: string, bucket: ApiActivityKpiBucket): Stats {
    const change = Number(bucket.changePct) || 0;
    if (change === 0) return { label, value: '0%', colorClass: ACTIVITY_LOGS_TREND_FLAT_CLASS };

    return createTrendStat(label, String(Math.round(change * 10) / 10), change > 0 ? 'up' : 'down');
}

/**
 * Maps the KPI totals into the three stats cards.
 *
 * @param kpi - KPI response.
 * @returns The cards bound to `<app-stats-card>`.
 */
export function mapActivityKpiToStats(kpi: ApiActivityKpi): StatsData[] {
    return [
        createStatItem({
            title: 'Activities Today',
            description: 'Logged actions since 12:00 AM',
            iconKey: SVG_ICONS.clockRegular,
            iconColor: '#E73535',
            bgColor: 'rgba(231, 53, 53, 0.12)',
            total: kpi.today.count,
            stats: [buildKpiTrend('Yesterday', kpi.today)],
        }),
        createStatItem({
            title: 'Activities This Week',
            description: 'Logged actions in the last 7 days',
            iconKey: SVG_ICONS.clockRegular,
            showIcon: false,
            total: kpi.week.count,
            stats: [buildKpiTrend('Last Week', kpi.week)],
        }),
        createStatItem({
            title: 'Active Users Today',
            description: 'Unique users with at least one action',
            iconKey: SVG_ICONS.users,
            showIcon: false,
            total: kpi.activeUsersToday.count,
            stats: [buildKpiTrend('Yesterday', kpi.activeUsersToday)],
        }),
    ];
}

/**
 * Resolves the time bounds of a Timeframe option.
 *
 * @param option - Selected timeframe.
 * @param now - Current time.
 * @returns The `from` bound, empty for All Timeframe.
 */
export function resolveActivityTimeRange(
    option: ActivityTimeframeOption | undefined,
    now: Date = new Date(),
): ActivityTimeRange {
    if (!option || option.days === null) return {};

    const from = new Date(now);
    if (option.days === 0) from.setHours(0, 0, 0, 0);
    else from.setDate(from.getDate() - option.days);

    return { from: from.toISOString() };
}

/**
 * Builds one radio section of the Filter by dropdown.
 *
 * @param label - Section label.
 * @param id - Query param the section sets.
 * @param values - Values offered.
 * @returns The section with an "All" default.
 */
function buildFilterSection(label: string, id: string, values: string[]): FilterOption {
    return {
        label,
        expanded: false,
        isRadio: true,
        children: [
            { label: 'All', value: ACTIVITY_LOGS_FILTER_ALL, id, checked: true, isDefault: true },
            ...values.map((value) => ({ label: value, value, id })),
        ],
    };
}

/**
 * Builds the Filter by sections from the feed's supported values.
 *
 * @param meta - Supported filter values, if loaded.
 * @returns Module and Action sections, modules merged with the extra ones and sorted.
 */
export function buildActivityFilterOptions(meta: ApiActivityLogMeta | undefined): FilterOption[] {
    const modules = [...new Set([...(meta?.modules ?? []), ...ACTIVITY_LOGS_EXTRA_MODULES])].sort(
        (a, b) => a.localeCompare(b),
    );
    return [
        buildFilterSection('Module', ACTIVITY_LOGS_FILTER_IDS.module, modules),
        buildFilterSection('Action', ACTIVITY_LOGS_FILTER_IDS.action, meta?.actions ?? []),
    ];
}

/**
 * Reads the checked Module and Action options; "All" reads as empty.
 *
 * @param groups - Sections emitted by the Filter by dropdown.
 * @returns The selected module and action.
 */
export function resolveActivityFilterSelection(groups: FilterOption[]): ActivityFilterSelection {
    const checked = groups
        .flatMap((group) => group.children ?? [])
        .filter((option) => option.checked && option.value !== ACTIVITY_LOGS_FILTER_ALL);
    const valueOf = (id: string): string => checked.find((option) => option.id === id)?.value ?? '';

    return {
        module: valueOf(ACTIVITY_LOGS_FILTER_IDS.module),
        action: valueOf(ACTIVITY_LOGS_FILTER_IDS.action),
    };
}
