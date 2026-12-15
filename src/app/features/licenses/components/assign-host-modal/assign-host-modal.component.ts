/** Angular Imports */
import {
    Component,
    DestroyRef,
    effect,
    inject,
    input,
    output,
    signal,
    untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

/** Third Party Imports */
import { Autocomplete, AutocompleteChangeEvent, Button, Modal } from '@ntv360/component-pantry';
import { catchError, EMPTY } from 'rxjs';

/** Core Imports */
import { ApiHostLocation, HostsService } from '@core';

/** Shared Imports */
import { fetchAllBatch, Logger, withLoading } from '@shared/utils';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/** A single row in the host dropdown. */
interface HostOption {
    label: string;
    value: string;
}

/** Page size for the dealer's host list. */
const HOST_PAGE_LIMIT = 30;

@Component({
    selector: 'app-assign-host-modal',
    imports: [ModalCloseComponent, Modal, Button, Autocomplete],
    templateUrl: './assign-host-modal.component.html',
    styleUrl: './assign-host-modal.component.scss',
})
export class AssignHostModalComponent {
    /** Service for fetching the dealer's host locations. */
    private hostsService = inject(HostsService);

    /** Teardown handle for the host list subscriptions. */
    private destroyRef = inject(DestroyRef);

    /** Controls modal visibility. Required by the parent. */
    public isVisible = input.required<boolean>();

    /** Dealer the license belongs to, shown in the subtitle. */
    public dealerName = input<string | undefined>(undefined);

    /** Owner (dealer) id used to scope the host list to a single dealer. */
    public ownerId = input<string | undefined>(undefined);

    /** Emitted when the modal is dismissed without assigning. */
    public modalClose = output<void>();

    /** Emitted with the chosen host location id when the user confirms. */
    public assign = output<string>();

    /** Hosts belonging to the dealer, as dropdown options. */
    public hostOptions = signal<HostOption[]>([]);

    /** True while the dealer's hosts are being fetched. */
    public isLoadingHosts = signal<boolean>(false);

    /** The host location id currently selected, or null while the dropdown is untouched. */
    public selectedHostId = signal<string | null>(null);

    /** True while the assignment is in flight, which blocks further interaction. */
    public isAssigning = signal<boolean>(false);

    /** Config handed to the host autocomplete. */
    public autocompleteConfig = { placeholder: 'Ex. NCompass TV', searchable: true };

    constructor() {
        effect(() => {
            const visible = this.isVisible();
            const ownerId = this.ownerId();
            untracked(() => {
                if (!visible) {
                    this.resetState();
                    return;
                }
                this.loadHosts(ownerId);
            });
        });
    }

    /** True once a host is selected, which is what gates the Assign button. */
    public get isFormValid(): boolean {
        return !!this.selectedHostId();
    }

    /**
     * Records the host picked from the dropdown.
     *
     * @param {AutocompleteChangeEvent} event - The selection-change event; `value` is the
     * host location id, or `null` if the selection was cleared.
     * @returns {void}
     */
    public onHostChange(event: AutocompleteChangeEvent): void {
        this.selectedHostId.set((event.value as string) ?? null);
    }

    /**
     * Emits the selected host to the parent, which owns the assignment call.
     *
     * @returns {void}
     */
    public onAssign(): void {
        const hostId = this.selectedHostId();
        if (!hostId || this.isAssigning()) return;
        this.isAssigning.set(true);
        this.assign.emit(hostId);
    }

    /**
     * Dismisses the modal unless an assignment is already underway.
     *
     * @returns {void}
     */
    public onClose(): void {
        if (this.isAssigning()) return;
        this.modalClose.emit();
    }

    /**
     * Fetches every host belonging to the dealer, across as many pages as it takes.
     *
     * @remarks `ntv-autocomplete` has no scroll-to-load-more output the way the previous
     * custom dropdown did, so the full list is fetched upfront via {@link fetchAllBatch}
     * rather than paged in on scroll.
     *
     * @param {string | undefined} ownerId - The dealer's owner id; no request is made without it.
     * @returns {void}
     */
    private loadHosts(ownerId: string | undefined): void {
        if (!ownerId) {
            this.hostOptions.set([]);
            return;
        }

        fetchAllBatch(
            (params: { userId: string; limit?: number; page?: number }) =>
                this.hostsService.getHostsByDealer(params.userId, params.limit, params.page),
            { userId: ownerId },
            { pageSize: HOST_PAGE_LIMIT },
        )
            .pipe(
                withLoading(this.isLoadingHosts),
                catchError((err: unknown) => {
                    Logger.error('AssignHostModalComponent', 'Error fetching dealer hosts:', err);
                    this.hostOptions.set([]);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((hosts) => this.hostOptions.set(this.toOptions(hosts)));
    }

    /**
     * Maps raw host locations onto flat dropdown options.
     *
     * @param {ApiHostLocation[]} hosts - The host locations returned by the API.
     * @returns {HostOption[]} The options rendered in the dropdown.
     */
    private toOptions(hosts: ApiHostLocation[]): HostOption[] {
        return hosts.map((host) => ({
            label: host.hostLocationName,
            value: host.hostLocationId,
        }));
    }

    /**
     * Clears every piece of per-open state so the next open starts fresh.
     *
     * @returns {void}
     */
    private resetState(): void {
        this.hostOptions.set([]);
        this.selectedHostId.set(null);
        this.isAssigning.set(false);
    }
}
