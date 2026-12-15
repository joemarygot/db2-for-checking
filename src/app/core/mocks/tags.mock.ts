/** Core Imports */
import {
    ApiTag,
    ApiTagAssignment,
    ClearAssignmentsDto,
    ClearAssignmentsResult,
    DeleteTagResult,
    SaveTagDto,
    SetAssignmentTagsDto,
    TagAssigneeKind,
} from '@core/services/tags/tags.interfaces';

/** Local Imports */
import { MockRoute } from './mock-backend.types';
import { list, makeId, single } from './mock-backend.util';

/** Seed tags as `[name, colour, isSystem]`. */
const TAG_SEED: Array<[string, string, boolean]> = [
    ['Drive-Thru', '#095af3', false],
    ['Lunch Rush', '#ffa500', false],
    ['65"TV', '#26a69a', false],
    ['Portrait', '#3adb30', false],
    ['Campus', '#3926a6', false],
    ['VIP Host', '#e73535', false],
    ['Seasonal', '#ff5900', false],
    ['Lobby', '#8e0064', false],
    ['TV_Online', '#095af3', true],
    ['No_Programmatic', '#8e0064', true],
    ['DNI-Dealer', '#095af3', true],
];

/** Seed record names per kind. */
const RECORD_SEED: Record<TagAssigneeKind, string[]> = {
    Host: [
        'Plaza Corner Market',
        'Sedap Noodle House',
        'Bean and Leaf Cafe',
        'Harbor Point Diner',
        'Northside Fitness',
        'Maple Street Pharmacy',
        'Sunrise Bakery',
        'Cedar Dental Clinic',
    ],
    Advertiser: [
        'Crimson Auto Group',
        'Ridge Roofing',
        'Lakeview Realty',
        'Peak Insurance',
        'Metro Auto Care',
        'Bright Smile Dental',
    ],
    License: [
        'License #103',
        'License #107',
        'License #112',
        'License #118',
        'License #124',
        'License #131',
        'License #139',
        'License #146',
    ],
    Screen: ['Pharmacy Counter Screen', 'Lobby Wall Screen', 'Menu Board Screen', 'Window Screen'],
    Dealer: [
        'Lone Star Signage LLC',
        'Desert Sun Displays',
        'Great Lakes Media Group',
        'Pacific Coast Screens',
    ],
};

/** In-memory tags; changes reset on reload. */
let tags: Array<Omit<ApiTag, 'total'>> = TAG_SEED.map(([name, color, isSystem], index) => ({
    tagId: `tag-${index + 1}`,
    name,
    color,
    isSystem,
}));

/** In-memory assignments, with tags picked deterministically. */
const assignments: ApiTagAssignment[] = (Object.keys(RECORD_SEED) as TagAssigneeKind[])
    .flatMap((kind) => RECORD_SEED[kind].map((name) => ({ kind, name })))
    .map((record, index) => ({
        ...record,
        assignmentId: `assignment-${index + 1}`,
        tagIds: [
            ...new Set(
                Array.from({ length: 1 + (index % 3) }, (_, n) => tags[(index * 7 + n * 5) % 8])
                    .concat(index % 6 === 4 ? [tags[9]] : [])
                    .map((tag) => tag.tagId),
            ),
        ],
    }));

/**
 * Adds the usage total to a tag.
 *
 * @param tag - Stored tag.
 * @returns The API tag.
 */
function withTotal(tag: Omit<ApiTag, 'total'>): ApiTag {
    return { ...tag, total: assignments.filter((item) => item.tagIds.includes(tag.tagId)).length };
}

/** Mock routes of the tags endpoints. */
export const TAGS_MOCK_ROUTES: MockRoute[] = [
    { method: 'GET', path: '/api/tags', handler: () => list(tags.map(withTotal)) },
    {
        method: 'GET',
        path: '/api/tags/assignments',
        handler: () => list(assignments.map((item) => ({ ...item, tagIds: [...item.tagIds] }))),
    },
    {
        method: 'GET',
        path: '/api/tags/stats',
        handler: () =>
            list(
                (['Screen', 'Host', 'Advertiser', 'License'] as TagAssigneeKind[]).map(
                    (kind, index) => ({
                        kind,
                        total: assignments.filter(
                            (item) => item.kind === kind && item.tagIds.length > 0,
                        ).length,
                        thisWeekChange: [8.3, 4.2, 12.5, 6.1][index],
                        lastWeekChange: [-8.3, -2.4, -5.0, -3.7][index],
                    }),
                ),
            ),
    },
    {
        method: 'POST',
        path: '/api/tags',
        handler: ({ body }) => {
            const tag = { ...(body as SaveTagDto), tagId: makeId(), isSystem: false };
            tags = [tag, ...tags];
            return single(withTotal(tag));
        },
    },
    {
        method: 'POST',
        path: '/api/tags/assignments/clear',
        handler: ({ body }) => {
            const ids = (body as ClearAssignmentsDto).assignmentIds;
            const systemIds = tags.filter((tag) => tag.isSystem).map((tag) => tag.tagId);
            assignments
                .filter((item) => ids.includes(item.assignmentId))
                .forEach((item) => {
                    item.tagIds = item.tagIds.filter((id) => systemIds.includes(id));
                });
            return single<ClearAssignmentsResult>({ cleared: ids.length });
        },
    },
    {
        method: 'PUT',
        path: '/api/tags/assignments/:id',
        handler: ({ params, body }) => {
            const item = assignments.find((entry) => entry.assignmentId === params['id']);
            if (item) item.tagIds = (body as SetAssignmentTagsDto).tagIds;
            return single(item);
        },
    },
    {
        method: 'PUT',
        path: '/api/tags/:id',
        handler: ({ params, body }) => {
            tags = tags.map((tag) =>
                tag.tagId === params['id'] ? { ...tag, ...(body as SaveTagDto) } : tag,
            );
            const updated = tags.find((tag) => tag.tagId === params['id']);
            return single(updated ? withTotal(updated) : null);
        },
    },
    {
        method: 'DELETE',
        path: '/api/tags/:id',
        handler: ({ params }) => {
            tags = tags.filter((tag) => tag.tagId !== params['id']);
            assignments.forEach((item) => {
                item.tagIds = item.tagIds.filter((id) => id !== params['id']);
            });
            return single<DeleteTagResult>({ tagId: params['id'] });
        },
    },
];
