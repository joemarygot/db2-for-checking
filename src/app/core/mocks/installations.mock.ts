/** Core Imports */
import {
    ApiInstallation,
    ApiInstallationProgress,
    ApiInstallationSection,
    InstallationPlayerStatus,
} from '@core/services/installations/installations.interfaces';
import { ApiEntityChecklist, ApiLicense } from '@core/services/licenses/licenses.interfaces';

/** Local Imports */
import {
    CHECKLIST_STORE,
    DEVICES_MOCK_OWNERS,
    ENTITY_CHECKLIST_STORE,
    LICENSE_STORE,
} from './devices.mock';
import { MockRoute } from './mock-backend.types';
import { list } from './mock-backend.util';

/** Dealer aliases, one per mock dealer in the order of the dealers. */
const DEALER_ALIASES: readonly string[] = ['001-IBNLI', 'BLU-WAVE', 'ATL-GRP', '482-FL'];

/** One task of an entity checklist, as stored in its `items` text. */
interface MockChecklistTask {
    /** Whether the task is done. */
    completed: boolean;
}

/**
 * Works out the player state of a license.
 *
 * @param license - The license.
 * @returns `Not Paired` without a linked device; otherwise Disabled, Online or Offline.
 */
function playerStatusOf(license: ApiLicense): InstallationPlayerStatus {
    if (!license.deviceInfo?.serialKey) return 'Not Paired';
    if (license.statusId === 5) return 'Disabled';
    return license.deviceStatus?.piStatus && license.deviceStatus?.playerStatus
        ? 'Online'
        : 'Offline';
}

/**
 * Reads the tasks stored on an entity checklist.
 *
 * @param entity - The entity checklist.
 * @returns Its tasks.
 */
function tasksOf(entity: ApiEntityChecklist): MockChecklistTask[] {
    const raw: unknown = entity.items;
    const parsed: unknown = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(parsed) ? (parsed as MockChecklistTask[]) : [];
}

/**
 * Summarises the installation checklist of a license from its entity checklists, the same ones
 * its Installation tab shows.
 *
 * @param licenseId - The license.
 * @returns Done and total tasks, overall and per section.
 */
function progressOf(licenseId: string): ApiInstallationProgress {
    const sections: ApiInstallationSection[] = ENTITY_CHECKLIST_STORE.all()
        .filter((entity) => entity.targetId === licenseId)
        .map((entity) => {
            const tasks = tasksOf(entity);
            return {
                title: CHECKLIST_STORE.get(entity.checklistId)?.title ?? 'Checklist',
                done: tasks.filter((task) => task.completed).length,
                total: tasks.length,
            };
        });
    return {
        done: sections.reduce((sum, section) => sum + section.done, 0),
        total: sections.reduce((sum, section) => sum + section.total, 0),
        sections,
    };
}

/**
 * Builds the installations from the mock licenses: every license with a host and an
 * installation date. Reading the stores on each request keeps the page in step with edits made
 * on the Licenses pages (dates and checklist tasks).
 *
 * @returns The installations.
 */
function buildInstallations(): ApiInstallation[] {
    return LICENSE_STORE.all()
        .filter((license) => !!license.hostLocation && !!license.installDate)
        .map((license): ApiInstallation => {
            const host = license.hostLocation!;
            const ownerIndex = DEVICES_MOCK_OWNERS.findIndex(
                (owner) => owner.userId === license.ownerId,
            );
            return {
                id: `installation-${license.licenseId}`,
                licenseId: license.licenseId as string,
                licenseAlias: license.alias ?? 'License',
                licenseKey: license.licenseKey as string,
                hostId: host.hostLocationId as string,
                hostName: host.hostLocationName,
                hostAddress: `${host.addressLine1}, ${host.city}, ${host.state} ${host.zip}`,
                dealerAlias: DEALER_ALIASES[Math.max(ownerIndex, 0) % DEALER_ALIASES.length],
                playerStatus: playerStatusOf(license),
                installationDate: license.installDate as string,
                requestDate: (license.installRequestDate ?? license.installDate) as string,
                progress: progressOf(license.licenseId as string),
            };
        });
}

/** Mock routes of the installations endpoint. */
export const INSTALLATIONS_MOCK_ROUTES: MockRoute[] = [
    { method: 'GET', path: '/api/installations', handler: () => list(buildInstallations()) },
];
