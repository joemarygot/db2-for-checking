/** Angular imports */
import { Component, computed, input, model, OnInit, output } from '@angular/core';

/** Component imports */
import { Button, ButtonConfig, Modal } from '@ntv360/component-pantry';

/** Local imports */
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';
import {
    FILTER_BY_USER_MODAL_WIDTH,
    FOLDER_FORM_CANCEL_BUTTON,
    FOLDER_FORM_SUBMIT_BUTTON,
} from '../../constants';
import { UiDealerSelection } from '../../interfaces';
import { DealerSelectionBaseComponent } from '../dealer-selection-base/dealer-selection-base.component';

@Component({
    selector: 'app-filter-by-user-modal',
    standalone: true,
    imports: [ModalCloseComponent, Modal, Button, DealerSelectionBaseComponent],
    templateUrl: './filter-by-user-modal.component.html',
    styleUrl: './filter-by-user-modal.component.scss',
})
export class FilterByUserModalComponent implements OnInit {
    /**
     * Two-way binding flag indicating whether or not the modal is visible
     */
    public isVisible = model<boolean>(false);

    /**
     * Two-way binding for the selected dealer
     */
    public selectedDealer = model<{ label: string; value: string; userId?: string }[]>([]);

    /**
     * Two-way binding for the selected host
     */
    public selectedHost = model<{ label: string; value: string }[]>([]);

    /**
     * Two-way binding for the selected advertiser
     */
    public selectedAdvertiser = model<{ label: string; value: string }[]>([]);

    /**
     * Subtitle under the modal title
     */
    public subtitle = input<string>('Select Dealer, Host and Advertiser');

    /**
     * Dealer the page is already scoped to. When set, the Dealer field is hidden and this
     * dealer is used, so only the dealer's Host and Advertiser fields show.
     */
    public lockedDealer = input<{ label: string; value: string }[]>([]);

    /**
     * Hides the Host field
     */
    public hideHost = input<boolean>(false);

    /**
     * Hides the Advertiser field
     */
    public hideAdvertiser = input<boolean>(false);

    /**
     * Emits when the modal is closed
     */
    public closeModal = output<void>();

    /**
     * Emits the filter event with the selected dealer and host
     */
    public filter = output<{
        ownerId: string | null;
        dealerId: string | null;
        hostId: string | null;
        advertiserId: string | null;
    }>();

    /** Width handed to the pantry modal */
    protected resolvedWidth: string = FILTER_BY_USER_MODAL_WIDTH;

    /** Look of the Cancel button — same neutral fill as the folder form's cancel */
    protected cancelButtonConfig: Partial<ButtonConfig> = FOLDER_FORM_CANCEL_BUTTON;

    /** Look of the Proceed button — same brand gradient as the folder form's submit */
    protected proceedButtonConfig: Partial<ButtonConfig> = FOLDER_FORM_SUBMIT_BUTTON;

    /**
     * Selections as they were when the modal opened. The two-way bindings write picks
     * straight into the parent, so Cancel/close puts these back to drop unapplied picks.
     */
    private initialSelection: UiDealerSelection = {
        selectedDealer: [],
        selectedHost: [],
        selectedAdvertiser: [],
    };

    /**
     * Reactive flag to check if the filter button should be disabled if no dealer is selected yet
     */
    protected disableFilterButton = computed<boolean>(() =>
        this.lockedDealer().length
            ? this.selectedHost().length === 0 && this.selectedAdvertiser().length === 0
            : this.selectedDealer().length === 0,
    );

    /**
     * Snapshots the applied selections, then opens with empty fields. The parent mounts this
     * modal fresh on every open; Cancel/close restores the snapshot so the active filter stays.
     */
    ngOnInit(): void {
        this.initialSelection = {
            selectedDealer: this.selectedDealer(),
            selectedHost: this.selectedHost(),
            selectedAdvertiser: this.selectedAdvertiser(),
        };

        this.selectedDealer.set(this.lockedDealer());
        this.selectedHost.set([]);
        this.selectedAdvertiser.set([]);
    }

    /**
     * Emits the filter event with the selected dealer, host, and/or advertiser is/are selected
     */
    protected onFilter(): void {
        const isLocked = this.lockedDealer().length > 0;
        this.filter.emit({
            ownerId: isLocked ? null : (this.selectedDealer()?.[0]?.value ?? null),
            dealerId:
                this.selectedDealer()?.[0]?.userId ??
                (isLocked ? this.lockedDealer()[0].value : null),
            hostId: this.selectedHost()?.[0]?.value ?? null,
            advertiserId: this.selectedAdvertiser()?.[0]?.value ?? null,
        });
        this.isVisible.set(false);
    }

    /**
     * Closes the modal without applying, restoring the selections it opened with.
     */
    protected onClose(): void {
        this.selectedDealer.set(this.initialSelection.selectedDealer);
        this.selectedHost.set(this.initialSelection.selectedHost);
        this.selectedAdvertiser.set(this.initialSelection.selectedAdvertiser);
        this.isVisible.set(false);
    }
}
