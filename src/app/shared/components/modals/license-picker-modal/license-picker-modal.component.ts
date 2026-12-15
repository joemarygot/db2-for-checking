/** Angular Imports */
import { Component, computed, input, linkedSignal, output } from '@angular/core';

/** Third Party Imports */
import { Button, Checkbox, Modal, Skeleton } from '@ntv360/component-pantry';

/** Local Imports */
import { SVG_ICONS } from '@shared/constants';
import { getSkeletonArray } from '@shared/utils';
import { LICENSE_PICKER_SKELETON_ROWS } from './license-picker-modal.constants';
import { UIAssignableLicense } from './license-picker-modal.interfaces';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/** Checklist modal for picking licenses to assign to, or unassign from, a host or screen. */
@Component({
    selector: 'app-license-picker-modal',
    imports: [ModalCloseComponent, Modal, Button, Checkbox, Skeleton],
    templateUrl: './license-picker-modal.component.html',
    styleUrl: './license-picker-modal.component.scss',
})
export class LicensePickerModalComponent {
    /** Heading shown at the top of the modal */
    public readonly title = input.required<string>();

    /** Helper line under the heading */
    public readonly subtitle = input<string>('');

    /** Submit button label */
    public readonly submitText = input.required<string>();

    /** Submit button label while the request is in flight */
    public readonly submittingText = input<string>('Saving...');

    /** Shown in place of the list when there are no licenses */
    public readonly emptyText = input<string>('No licenses available.');

    /** Licenses listed as checkboxes */
    public readonly licenses = input<UIAssignableLicense[]>([]);

    /** Whether the licenses are still loading */
    public readonly isLoading = input<boolean>(false);

    /** Whether the submit request is in flight; locks the list and buttons */
    public readonly isSubmitting = input<boolean>(false);

    /** Error shown above the footer, or null when none */
    public readonly errorMessage = input<string | null>(null);

    /** Emits the checked license ids when the submit button is clicked */
    public readonly submitted = output<string[]>();

    /** Emits when the modal is dismissed */
    public readonly modalClose = output<void>();

    /** Sprite symbol ids keyed by icon name */
    protected readonly icons: typeof SVG_ICONS = SVG_ICONS;

    /** Path to the shared SVG sprite */
    protected readonly spritePath: string = 'assets/icons/icons-sprite.svg';

    /** Placeholder rows shown while the licenses load */
    protected readonly skeletonRows: number[] = getSkeletonArray(LICENSE_PICKER_SKELETON_ROWS);

    /** Checked license ids; ids that drop out of {@link licenses} are unchecked */
    protected readonly selectedIds = linkedSignal<UIAssignableLicense[], Set<string>>({
        source: () => this.licenses(),
        computation: (licenses, previous) => {
            if (!previous) return new Set<string>();
            const listed = new Set(licenses.map((license) => license.id));
            return new Set([...previous.value].filter((id) => listed.has(id)));
        },
    });

    /** Whether the submit button is disabled */
    protected readonly isSubmitDisabled = computed<boolean>(
        () => this.selectedIds().size === 0 || this.isSubmitting(),
    );

    /**
     * Checks or unchecks a license, unless it is locked or a submit is in flight.
     * @param license - The license to toggle
     */
    protected toggle({ id, disabled }: UIAssignableLicense): void {
        if (this.isSubmitting() || disabled) return;

        this.selectedIds.update((ids) => {
            const next = new Set(ids);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    }

    /**
     * @protected
     * @description Emits the checked ids, unless nothing is checked or a submit is in flight.
     */
    protected onSubmit(): void {
        if (this.isSubmitDisabled()) return;
        this.submitted.emit([...this.selectedIds()]);
    }

    /**
     * @protected
     * @description Dismisses the modal, unless a submit is in flight.
     */
    protected onClose(): void {
        if (this.isSubmitting()) return;
        this.modalClose.emit();
    }
}
