/** Angular Imports */
import { HttpErrorResponse } from '@angular/common/http';
import {
    Component,
    computed,
    effect,
    inject,
    input,
    linkedSignal,
    output,
    signal,
    untracked,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

/** Third Party Imports */
import { Modal, ToggleButton } from '@ntv360/component-pantry';

/** Core Imports */
import { ApiHostLocation, HostsService, UpdateHostDto } from '@core';

/** Shared Imports */
import { ConfirmationModalComponent, ToastService } from '@shared/components';
import { SVG_ICONS } from '@shared/constants';
import { Logger } from '@shared/utils';

/** Local Imports */
import {
    ACTIVATE_HOST_COPY,
    DEACTIVATE_CONFIRM_COLOR,
    DEACTIVATE_HOST_COPY,
    HOST_ACTIVE_STATUS_ID,
    HOST_INACTIVE_STATUS_ID,
    UPDATE_HOST_COPY,
    UPDATE_HOST_ERROR_COPY,
    UPDATE_HOST_SUCCESS_COPY,
} from '../../constants';
import { EditHostConfirmCopy, EditHostSuccessCopy, HostUpdateRequest } from '../../interface';
import { isApiErrorWithMessage } from '../../utils';
import { EditScreenComponent } from '../edit-screen';

/** Edit Host modal — status toggle, Details/Hours tabs, and the update confirm/success flow. */
@Component({
    selector: 'app-edit-host-modal',
    imports: [ConfirmationModalComponent, EditScreenComponent, Modal, ToggleButton],
    templateUrl: './edit-host-modal.component.html',
    styleUrl: './edit-host-modal.component.scss',
})
export class EditHostModalComponent {
    /** Sends the update to `PATCH /api/hosts/:id`. */
    private hostsService = inject(HostsService);

    /** Raises the error toast when an update fails. */
    private toastService = inject(ToastService);

    /** Whether the modal is shown. */
    public isVisible = input<boolean>(false);

    /** The host being edited; null while it is still loading. */
    public host = input<ApiHostLocation | null>(null);

    /** Emitted when the modal is dismissed (close icon, Cancel, escape). */
    public modalClose = output<void>();

    /** Emitted with the saved host once the update success modal is dismissed. */
    public updated = output<ApiHostLocation>();

    /** Emitted when Delete Host is pressed. */
    public delete = output<void>();

    /** Path to the SVG sprite file. */
    protected readonly spritePath: string = 'assets/icons/icons-sprite.svg';

    /** SVG icon lookup. */
    protected readonly icons: typeof SVG_ICONS = SVG_ICONS;

    /** Copy for the Update confirmation. */
    protected readonly updateCopy: EditHostConfirmCopy = UPDATE_HOST_COPY;

    /** Copy for the update success modal. */
    protected readonly successCopy: EditHostSuccessCopy = UPDATE_HOST_SUCCESS_COPY;

    /** Staged Active state, seeded from the host and sent with Update when it differs. */
    protected readonly isActive = linkedSignal<boolean>(
        () => this.host()?.statusId === HOST_ACTIVE_STATUS_ID,
    );

    /** Status the toggle proposes, awaiting its Activate/Deactivate warning; null when none. */
    protected readonly pendingIsActive = signal<boolean | null>(null);

    /** Changes from both tabs awaiting the Update confirmation; null when it is closed. */
    protected readonly pendingUpdate = signal<UpdateHostDto | null>(null);

    /** Host the update returned; set while the success modal is shown. */
    protected readonly savedHost = signal<ApiHostLocation | null>(null);

    /** The update sent to the API; undefined keeps the resource idle. */
    private readonly updateRequest = signal<HostUpdateRequest | undefined>(undefined);

    /** Sends {@link updateRequest} to `PATCH /api/hosts/:id`. */
    private readonly updateResource = rxResource<ApiHostLocation, HostUpdateRequest | undefined>({
        params: () => this.updateRequest(),
        stream: ({ params }) => this.hostsService.update(params.hostId, params.payload),
    });

    /** Whether the update is in flight; spins the Continue button. */
    protected readonly isUpdating = computed<boolean>(() => this.updateResource.isLoading());

    /** Whether the Activate/Deactivate warning is shown. */
    protected readonly showStatusConfirm = computed<boolean>(() => this.pendingIsActive() !== null);

    /** Copy for the warning matching the proposed status. */
    protected readonly statusConfirmCopy = computed<EditHostConfirmCopy>(() =>
        this.pendingIsActive() ? ACTIVATE_HOST_COPY : DEACTIVATE_HOST_COPY,
    );

    /** Flat red on Deactivate; Activate takes the brand gradient instead. */
    protected readonly statusConfirmButtonColor = computed<string>(() =>
        this.pendingIsActive() ? '' : DEACTIVATE_CONFIRM_COLOR,
    );

    /** Whether the Update confirmation is shown. */
    protected readonly showUpdateConfirm = computed<boolean>(() => this.pendingUpdate() !== null);

    /** Whether the update success modal is shown. */
    protected readonly showUpdateSuccess = computed<boolean>(() => this.savedHost() !== null);

    constructor() {
        effect(() => {
            if (!this.updateResource.hasValue()) return;
            const host = this.updateResource.value();
            untracked(() => {
                this.pendingUpdate.set(null);
                this.savedHost.set(host);
            });
        });

        effect(() => {
            const error = this.updateResource.error();
            if (error) untracked(() => this.onUpdateFailed(error));
        });
    }

    /**
     * @protected
     * @description Raises the Activate/Deactivate warning; the toggle only moves once it is confirmed.
     * @param requestedIsActive - Status the toggle click proposes
     */
    protected onStatusToggle(requestedIsActive: boolean): void {
        this.pendingIsActive.set(requestedIsActive);
    }

    /**
     * @protected
     * @description Accepts the warning and stages the new status for Update.
     */
    protected confirmStatusChange(): void {
        const requestedIsActive = this.pendingIsActive();
        if (requestedIsActive === null) return;

        this.isActive.set(requestedIsActive);
        this.pendingIsActive.set(null);
    }

    /**
     * @protected
     * @description Dismisses the warning, leaving the toggle where it was.
     */
    protected cancelStatusChange(): void {
        this.pendingIsActive.set(null);
    }

    /**
     * @protected
     * @description Raises the Update confirmation for the changes made across both tabs.
     * @param payload - Changed fields from the Details and Hours tabs
     */
    protected onUpdateRequested(payload: UpdateHostDto): void {
        this.pendingUpdate.set(payload);
    }

    /**
     * @protected
     * @description Closes the Update confirmation without saving, ignored while the update runs.
     */
    protected cancelUpdate(): void {
        if (this.isUpdating()) return;
        this.pendingUpdate.set(null);
    }

    /**
     * @protected
     * @description Closes the success modal and hands the saved host to the parent.
     */
    protected closeUpdateSuccess(): void {
        const host = this.savedHost();
        this.savedHost.set(null);
        if (host) this.updated.emit(host);
    }

    /**
     * @private
     * @description Logs a failed update, closes its confirmation and raises the error toast.
     * @param error - The resource error, wrapping the HTTP error response as its `cause`
     */
    private onUpdateFailed(error: Error): void {
        Logger.error('EditHostModalComponent', 'Failed to update host:', error);

        const response = error.cause instanceof HttpErrorResponse ? error.cause : null;
        const message =
            response && isApiErrorWithMessage(response.error)
                ? response.error.message
                : UPDATE_HOST_ERROR_COPY.fallbackMessage;

        this.pendingUpdate.set(null);
        this.toastService.error(message, UPDATE_HOST_ERROR_COPY.title);
    }

    /**
     * @protected
     * @description Sends the confirmed changes, plus the staged status when it moved, to the API.
     */
    protected confirmUpdate(): void {
        const host = this.host();
        const payload = this.pendingUpdate();
        if (!host || !payload || this.isUpdating()) return;

        const wasActive = host.statusId === HOST_ACTIVE_STATUS_ID;
        const statusId = this.isActive() ? HOST_ACTIVE_STATUS_ID : HOST_INACTIVE_STATUS_ID;

        this.updateRequest.set({
            hostId: host.hostLocationId,
            payload: { ...payload, statusId: this.isActive() === wasActive ? undefined : statusId },
        });
    }
}
