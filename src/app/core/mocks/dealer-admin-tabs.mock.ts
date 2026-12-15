/** Core Imports */
import {
    ApiDealerImpersonationLog,
    ApiDealerProgrammaticProvider,
    BulkDeleteDealerImpersonationLogsDto,
    CreateDealerImpersonationLogDto,
    DealerImpersonationActivity,
    UpdateDealerProgrammaticDto,
} from '@core/services/dealer/dealer-admin-tabs.interfaces';

/** Local Imports */
import { MockRequest, MockRoute } from './mock-backend.types';
import { query, single } from './mock-backend.util';

/** Impersonation notes, impersonators and activities of the seeded sessions. */
const IMPERSONATION_SEEDS: [string, string, DealerImpersonationActivity][] = [
    ['Alex Admin', 'Verified user credentials and reset password for account recovery', 'Logout'],
    ['Alex Admin', 'Diagnosed connectivity issue and updated network settings', 'Login'],
    ['Nora Support', 'Assisted with email sync problems and cleared cache', 'Logout'],
    ['Alex Admin', 'Reviewed account settings and enabled two-factor authentication', 'Login'],
    ['Nora Support', 'Resolved billing discrepancy and updated payment information', 'Logout'],
    ['Alex Admin', 'Troubleshot app crashes and cleared corrupted user data', 'Login'],
    ['Alex Admin', 'Assisted with profile customization and restored default settings', 'Logout'],
    ['Nora Support', 'Investigated unauthorized access alerts and secured account', 'Login'],
    ['Alex Admin', 'Moved screens between hosts and checked the new schedule', 'Logout'],
    ['Nora Support', 'Walked through the playlist editor and fixed slot order', 'Login'],
];

/** Pages opened during a seeded session, in order. */
const IMPERSONATION_PAGES: string[] = ['Dashboard', 'Licenses', 'Hosts', 'Playlists'];

/** Programmatic providers offered to every dealer. */
const PROGRAMMATIC_PROVIDERS: string[] = [
    'Pixabay',
    'Pexels',
    'Storyblocks',
    'Shutterstock',
    'Envato Elements',
    'Videvo',
];

/** Hosts listed under each programmatic provider. */
const PROGRAMMATIC_HOSTS: string[] = [
    '312-Aurora Collision Center',
    '312-Cakes by Karen',
    "312-Colorado's Pro Gym",
];

/** Impersonation sessions per dealer, created the first time a dealer is asked for. */
const impersonationLogs = new Map<string, ApiDealerImpersonationLog[]>();

/** Programmatic providers per dealer, created the first time a dealer is asked for. */
const programmaticProviders = new Map<string, ApiDealerProgrammaticProvider[]>();

/**
 * Builds the seeded impersonation sessions of a dealer, newest first.
 *
 * @param dealerId - The dealer's user id.
 * @returns The sessions.
 */
function seedImpersonationLogs(dealerId: string): ApiDealerImpersonationLog[] {
    const morning = new Date();
    morning.setHours(9, 15, 0, 0);
    return IMPERSONATION_SEEDS.map(([impersonatorName, note, activity], index) => {
        const daysAgo = IMPERSONATION_SEEDS.length - index;
        const startedAt = morning.getTime() - daysAgo * 86_400_000 + index * 47 * 60_000;
        const durationSeconds = 3600 + ((index * 7) % 16) * 60 + ((index * 13) % 60);
        const endedAt = startedAt + durationSeconds * 1000;
        const pages = IMPERSONATION_PAGES.slice(0, 1 + (index % IMPERSONATION_PAGES.length));
        return {
            impersonationLogId: `${dealerId}-session-${index + 1}`,
            dealerId,
            impersonatorName,
            note,
            activity,
            startedAt: new Date(startedAt).toISOString(),
            endedAt: new Date(endedAt).toISOString(),
            durationSeconds,
            recordingUrl: null,
            actions: [
                {
                    occurredAt: new Date(startedAt).toISOString(),
                    description: 'Logged in to the dealer account',
                },
                ...pages.map((page, step) => ({
                    occurredAt: new Date(startedAt + (step + 1) * 60_000).toISOString(),
                    description: `Opened ${page}`,
                })),
                {
                    occurredAt: new Date(endedAt).toISOString(),
                    description: 'Ended impersonation session',
                },
            ],
        };
    }).reverse();
}

/**
 * Returns a dealer's impersonation sessions, seeding them on first use.
 *
 * @param dealerId - The dealer's user id.
 * @returns The sessions.
 */
function logsOf(dealerId: string): ApiDealerImpersonationLog[] {
    if (!impersonationLogs.has(dealerId)) {
        impersonationLogs.set(dealerId, seedImpersonationLogs(dealerId));
    }
    return impersonationLogs.get(dealerId) ?? [];
}

/**
 * Lists a dealer's sessions, narrowed by search and by the `startDate` / `endDate` range.
 *
 * @param req - The mock request.
 * @returns A page of sessions.
 */
function queryImpersonationLogs(
    req: MockRequest,
): ReturnType<typeof query<ApiDealerImpersonationLog>> {
    const start = req.query.get('startDate');
    const end = req.query.get('endDate');
    const logs = logsOf(String(req.params['id'])).filter((log) => {
        const day = log.startedAt.slice(0, 10);
        return (!start || day >= start) && (!end || day <= end);
    });
    return query(logs, req, ['impersonatorName', 'note', 'activity', 'startedAt']);
}

/**
 * Removes sessions of a dealer.
 *
 * @param dealerId - The dealer's user id.
 * @param ids - Ids of the sessions to remove.
 */
function removeImpersonationLogs(dealerId: string, ids: string[]): void {
    impersonationLogs.set(
        dealerId,
        logsOf(dealerId).filter((log) => !ids.includes(log.impersonationLogId)),
    );
}

/**
 * Returns a dealer's programmatic providers, seeding them on first use.
 *
 * @param dealerId - The dealer's user id.
 * @returns The providers.
 */
function providersOf(dealerId: string): ApiDealerProgrammaticProvider[] {
    if (!programmaticProviders.has(dealerId)) {
        programmaticProviders.set(
            dealerId,
            PROGRAMMATIC_PROVIDERS.map((providerName, index) => {
                const enabled = providerName !== 'Shutterstock';
                return {
                    providerId: `${dealerId}-provider-${index + 1}`,
                    providerName,
                    enabled,
                    hosts: PROGRAMMATIC_HOSTS.map((hostName, hostIndex) => ({
                        hostId: `${dealerId}-provider-${index + 1}-host-${hostIndex + 1}`,
                        hostName,
                        enabled,
                    })),
                };
            }),
        );
    }
    return programmaticProviders.get(dealerId) ?? [];
}

/**
 * Applies a programmatic switch: every provider, one provider and its hosts, or one host.
 * A provider stays on while any of its hosts is on.
 *
 * @param dealerId - The dealer's user id.
 * @param dto - What to switch and to which state.
 * @returns Every provider after the change.
 */
function updateProgrammatic(
    dealerId: string,
    dto: UpdateDealerProgrammaticDto,
): ApiDealerProgrammaticProvider[] {
    const next = providersOf(dealerId).map((provider) => {
        if (dto.providerId && dto.providerId !== provider.providerId) return provider;
        if (dto.hostId) {
            const hosts = provider.hosts.map((host) =>
                host.hostId === dto.hostId ? { ...host, enabled: dto.enabled } : host,
            );
            return { ...provider, hosts, enabled: hosts.some((host) => host.enabled) };
        }
        return {
            ...provider,
            enabled: dto.enabled,
            hosts: provider.hosts.map((host) => ({ ...host, enabled: dto.enabled })),
        };
    });
    programmaticProviders.set(dealerId, next);
    return next;
}

/** Mock routes of the single-dealer Impersonate Log and Programmatic tabs. */
export const DEALER_ADMIN_TABS_MOCK_ROUTES: MockRoute[] = [
    {
        method: 'GET',
        path: '/api/dealers/:id/impersonation-logs',
        handler: (req) => queryImpersonationLogs(req),
    },
    {
        method: 'POST',
        path: '/api/dealers/:id/impersonation-logs',
        handler: (req) => {
            const dealerId = String(req.params['id']);
            const log: ApiDealerImpersonationLog = {
                ...(req.body as CreateDealerImpersonationLogDto),
                impersonationLogId: `${dealerId}-session-${Date.now()}`,
                dealerId,
            };
            impersonationLogs.set(dealerId, [log, ...logsOf(dealerId)]);
            return single(log);
        },
    },
    {
        method: 'POST',
        path: '/api/dealers/:id/impersonation-logs/bulk-delete',
        handler: (req) => {
            const body = req.body as BulkDeleteDealerImpersonationLogsDto;
            removeImpersonationLogs(String(req.params['id']), body.impersonationLogIds ?? []);
            return null;
        },
    },
    {
        method: 'DELETE',
        path: '/api/dealers/:id/impersonation-logs/:logId',
        handler: (req) => {
            removeImpersonationLogs(String(req.params['id']), [String(req.params['logId'])]);
            return null;
        },
    },
    {
        method: 'GET',
        path: '/api/dealers/:id/programmatic',
        handler: (req) => single(providersOf(String(req.params['id']))),
    },
    {
        method: 'PATCH',
        path: '/api/dealers/:id/programmatic',
        handler: (req) =>
            single(
                updateProgrammatic(
                    String(req.params['id']),
                    req.body as UpdateDealerProgrammaticDto,
                ),
            ),
    },
];
