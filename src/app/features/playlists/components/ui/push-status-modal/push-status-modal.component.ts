/** Angular Imports */
import { Component, computed, effect, input, output, signal } from '@angular/core';

/** Third Party Imports */
import { Modal } from '@ntv360/component-pantry';

/** Core Imports */
import { ApiPlaylistPushLicense, ApiPlaylistPushLicenseStatus, ApiPlaylistPushStatus } from '@core';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';

/** Local Imports */
import {
    PUSH_STATUS_EMPTY_MESSAGE,
    PUSH_STATUS_FILTERS,
    PUSH_STATUS_LABELS,
    PUSH_STATUS_NEVER_PUSHED_MESSAGE,
} from '@features/playlists/constants';
import {
    PushStatusCounts,
    PushStatusFilter,
    PushStatusHostRow,
    PushSummaryPart,
} from '@features/playlists/interfaces';
import {
    countPushStatuses,
    flattenPushLicenses,
    formatPushedAt,
    formatUpdatedAt,
    toPushHostRows,
    toPushSummaryParts,
} from '@features/playlists/utils/push-status.util';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/** Statuses drawn in the progress bar, left to right. */
const PROGRESS_BAR_ORDER: ApiPlaylistPushLicenseStatus[] = [
    'done',
    'updating',
    'pending',
    'offline',
    'failed',
];

/**
 * Push Status modal of the single playlist page.
 *
 * @description
 * A "dumb" modal: it draws where every license of the playlist stands in its latest push, grouped
 * by host, and emits {@link retry} with the licenses to send the update to again. The host
 * (`SinglePlaylistComponent`) fetches the status, keeps it fresh and dispatches the retry.
 *
 * @example
 * <app-push-status-modal
 *     [isVisible]="true"
 *     [status]="pushStatus()"
 *     (retry)="onRetryPush($event)"
 *     (modalClose)="onClosePushStatus()" />
 */
@Component({
    selector: 'app-push-status-modal',
    standalone: true,
    imports: [ModalCloseComponent, Modal],
    templateUrl: './push-status-modal.component.html',
    styleUrl: './push-status-modal.component.scss',
})
export class PushStatusModalComponent {
    /** Whether the modal is rendered. */
    public isVisible = input.required<boolean>();

    /** The playlist's latest push, or null while it loads. */
    public status = input<ApiPlaylistPushStatus | null>(null);

    /** Whether a retry is in flight, which disables the retry actions. */
    public isRetrying = input<boolean>(false);

    /** Emits the licenses to send the update to again. */
    public retry = output<string[]>();

    /** Emits when the modal is dismissed. */
    public modalClose = output<void>();

    /** Path to the global SVG sprite. */
    protected spritePath: string = 'assets/icons/icons-sprite.svg';

    /** Icon key map for `<use href>` references. */
    protected icons = SVG_ICONS;

    /** Filter chips, with their labels. */
    protected readonly filters = PUSH_STATUS_FILTERS;

    /** Label of each license status. */
    protected readonly statusLabels = PUSH_STATUS_LABELS;

    /** Message of a filter that matches no license. */
    protected readonly emptyMessage: string = PUSH_STATUS_EMPTY_MESSAGE;

    /** Message shown before the playlist was ever pushed. */
    protected readonly neverPushedMessage: string = PUSH_STATUS_NEVER_PUSHED_MESSAGE;

    /** Chip the table is filtered by. */
    protected activeFilter = signal<PushStatusFilter>('all');

    /** Hosts whose licenses are folded away. */
    protected collapsedHostIds = signal<ReadonlySet<string>>(new Set<string>());

    /** Every license of the playlist. */
    private licenses = computed<ApiPlaylistPushLicense[]>(() =>
        flattenPushLicenses(this.status()?.hosts ?? []),
    );

    /** How many licenses stand in each status. */
    protected counts = computed<PushStatusCounts>(() => countPushStatuses(this.licenses()));

    /** Parts of the subtitle summary, e.g. `4 of 7 done`, `1 offline`. */
    protected summaryParts = computed<PushSummaryPart[]>(() => toPushSummaryParts(this.counts()));

    /** Segments of the progress bar, each with its share of the licenses. */
    protected segments = computed<{ key: ApiPlaylistPushLicenseStatus; percent: number }[]>(() => {
        const counts: PushStatusCounts = this.counts();
        if (!counts.total) return [];
        return PROGRESS_BAR_ORDER.filter((key) => counts[key] > 0).map((key) => ({
            key,
            percent: (counts[key] / counts.total) * 100,
        }));
    });

    /** Licenses whose push failed, which Retry All Failed sends again. */
    protected failedLicenseIds = computed<string[]>(() =>
        this.licenses()
            .filter((license: ApiPlaylistPushLicense) => license.status === 'failed')
            .map((license: ApiPlaylistPushLicense) => license.licenseId),
    );

    /** Hosts with the licenses that pass the active filter. */
    protected hostRows = computed<PushStatusHostRow[]>(() =>
        toPushHostRows(this.status()?.hosts ?? [], this.activeFilter()),
    );

    constructor() {
        effect(() => {
            if (!this.isVisible()) return;
            this.activeFilter.set('all');
            this.collapsedHostIds.set(new Set<string>());
        });
    }

    /**
     * Reads how many licenses a chip stands for.
     *
     * @param filter - The chip.
     * @returns The licenses of that status, or all of them for `all`.
     */
    protected countOf(filter: PushStatusFilter): number {
        const counts: PushStatusCounts = this.counts();
        return filter === 'all' ? counts.total : counts[filter];
    }

    /**
     * Whether a host is folded away.
     *
     * @param hostLocationId - Host to check.
     * @returns True when its licenses are hidden.
     */
    protected isCollapsed(hostLocationId: string): boolean {
        return this.collapsedHostIds().has(hostLocationId);
    }

    /**
     * Folds a host away, or opens it again.
     *
     * @param hostLocationId - Host to toggle.
     */
    protected toggleHost(hostLocationId: string): void {
        this.collapsedHostIds.update((ids) => {
            const next = new Set(ids);
            if (!next.delete(hostLocationId)) next.add(hostLocationId);
            return next;
        });
    }

    /**
     * Sends the update again to licenses.
     *
     * @param licenseIds - Licenses to retry.
     */
    protected onRetry(licenseIds: string[]): void {
        if (this.isRetrying() || !licenseIds.length) return;
        this.retry.emit(licenseIds);
    }

    /**
     * Words a license's detail line: what the device reported.
     *
     * @param license - The license.
     * @returns The detail text, or `—` before the device reports.
     */
    protected detailOf(license: ApiPlaylistPushLicense): string {
        return license.message ?? '—';
    }

    /**
     * Formats when a device last reported.
     *
     * @param iso - ISO timestamp.
     * @returns The time, e.g. `2:17:00 PM`.
     */
    protected updatedAtOf(iso: string): string {
        return formatUpdatedAt(iso);
    }

    /**
     * Formats the time of the latest push.
     *
     * @param iso - ISO timestamp.
     * @returns The date and time, e.g. `Oct 26, 2026, 3:00 PM`.
     */
    protected pushedAtOf(iso: string): string {
        return formatPushedAt(iso);
    }

    /** Dismisses the modal. */
    protected onClose(): void {
        this.modalClose.emit();
    }
}
