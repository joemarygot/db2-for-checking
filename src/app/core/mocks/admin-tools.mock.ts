/** Core Imports */
import {
    ApiGlobalSettings,
    ApiReferenceItem,
    DeleteReferenceDto,
    DeleteReferenceResult,
    FleetAction,
    FleetActionResult,
    ReferenceKind,
    ReferenceValuesByKind,
    SaveGlobalSettingsDto,
    SaveReferenceDto,
    SendScriptResult,
} from '@core/services/admin-tools/admin-tools.interfaces';

/** Local Imports */
import { MockRoute } from './mock-backend.types';
import { list, makeId, single } from './mock-backend.util';

/** Seed rows per reference list. */
const SEED: { [K in ReferenceKind]: ReferenceValuesByKind[K][] } = {
    xml: [
        'Buttons',
        'Titles',
        'Publishing Date',
        'Content',
        'Description',
        'Settings',
        'Module',
    ].map((name) => ({ name })),
    codes: [
        ['advertiser_create_profile', 'created an advertiser profile', 'Advertiser'],
        ['advertiser_remove', 'removed advertiser', 'Advertiser'],
        ['advertiser_update', 'updated advertiser details', 'Advertiser'],
        ['dealer_create_dealer', 'created a dealer', 'Dealer'],
        ['dealer_create_license', 'created a license', 'Dealer'],
        ['dealer_update_dealer', 'updated a dealer', 'Dealer'],
        ['feed_create', 'created a feed', 'Feed'],
        ['filler_feed_create', 'created a filler feed', 'Filler Feed'],
        ['filler_content_upload', 'uploaded filler content', 'Filler Content'],
    ].map(([code, description, module]) => ({ code, description, module })),
    cities: [
        ['Gray', 'Tennessee', 'SE'],
        ['Saint Peters', 'Missouri', 'MW'],
        ['Briarcliff', 'Texas', 'SW'],
        ['Hamilton', 'New Jersey', 'NE'],
        ['Shelby Township', 'Michigan', 'MW'],
        ['Kings Park', 'New York', 'NE'],
        ['Topsail Beach', 'North Carolina', 'SE'],
        ['Surf City', 'North Carolina', 'SE'],
        ['Fresno', 'California', 'W'],
    ].map(([city, state, region]) => ({ city, state, region })),
};

/** In-memory reference lists; changes reset on reload. */
const reference = Object.fromEntries(
    (Object.keys(SEED) as ReferenceKind[]).map((kind) => [
        kind,
        (SEED[kind] as ReferenceValuesByKind[ReferenceKind][]).map(
            (values, index): ApiReferenceItem => ({
                itemId: `${kind}-${index + 1}`,
                values,
                createdAt: new Date(Date.now() - index * 6 * 86_400_000).toISOString(),
            }),
        ),
    ]),
) as Record<ReferenceKind, ApiReferenceItem[]>;

/** In-memory global settings. The mock never keeps the API key itself. */
let settings: ApiGlobalSettings = {
    vistarNetworkId: '',
    hasApiKey: false,
    updatedAt: new Date(Date.now() - 80 * 86_400_000).toISOString(),
};

/** Mock routes of the administrative tools. No request reaches a real device. */
export const ADMIN_TOOLS_MOCK_ROUTES: MockRoute[] = [
    {
        method: 'GET',
        path: '/api/tools/players',
        handler: () => single({ total: 300, online: 100, inactive: 200 }),
    },
    { method: 'GET', path: '/api/tools/settings', handler: () => single({ ...settings }) },
    {
        method: 'PUT',
        path: '/api/tools/settings',
        handler: ({ body }) => {
            const data = body as SaveGlobalSettingsDto;
            settings = {
                vistarNetworkId: data.vistarNetworkId,
                hasApiKey: settings.hasApiKey || !!data.apiKey,
                updatedAt: new Date().toISOString(),
            };
            return single({ ...settings });
        },
    },
    {
        method: 'POST',
        path: '/api/tools/actions/:action',
        handler: ({ params }) =>
            single<FleetActionResult>({ action: params['action'] as FleetAction }),
    },
    {
        method: 'POST',
        path: '/api/tools/script',
        handler: () => single<SendScriptResult>({ sent: true }),
    },
    {
        method: 'GET',
        path: '/api/tools/reference/:kind',
        handler: ({ params }) => list([...reference[params['kind'] as ReferenceKind]]),
    },
    {
        method: 'POST',
        path: '/api/tools/reference/:kind/delete',
        handler: ({ params, body }) => {
            const kind = params['kind'] as ReferenceKind;
            const ids = (body as DeleteReferenceDto).itemIds;
            reference[kind] = reference[kind].filter((item) => !ids.includes(item.itemId));
            return single<DeleteReferenceResult>({ deleted: ids.length });
        },
    },
    {
        method: 'POST',
        path: '/api/tools/reference/:kind',
        handler: ({ params, body }) => {
            const item: ApiReferenceItem = {
                itemId: makeId(),
                values: (body as SaveReferenceDto).values,
                createdAt: new Date().toISOString(),
            };
            reference[params['kind'] as ReferenceKind].unshift(item);
            return single(item);
        },
    },
    {
        method: 'PUT',
        path: '/api/tools/reference/:kind/:id',
        handler: ({ params, body }) => {
            const item = reference[params['kind'] as ReferenceKind].find(
                (entry) => entry.itemId === params['id'],
            );
            if (item) item.values = (body as SaveReferenceDto).values;
            return single(item);
        },
    },
];
