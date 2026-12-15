/** Angular Imports */
import {
    Component,
    DestroyRef,
    inject,
    OnDestroy,
    OnInit,
    signal,
    TemplateRef,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';

/** Component imports */
import { Button, StepClickEvent, Stepper, Toast } from '@ntv360/component-pantry';
import { ConfirmationModalComponent } from '@shared';
import { CollectionInformationComponent, CollectionPreviewComponent } from './steps';

/** Core Imports */
import {
    AuthService,
    CollectionCreationStateService,
    CollectionService,
    CreateCollectionRequest,
} from '@core';
import { LayoutService } from '@core/services/layout/layout.service';
import { SubNavbarService } from '@layouts/main-layout';

/** Local Imports */
import { SVG_ICONS } from '@shared/constants';
import { escapeHtml } from '@shared/utils';
import { COLLECTION_STEPS } from '../../constants/collection-steps.constant';
import {
    CREATE_COLLECTION_CONSTANTS,
    CREATE_COLLECTION_LIMITS,
} from './create-collection.constants';

/** Index of the collection information step */
const STEP_COLLECTION_INFORMATION: number = 0;

/** Index of the collection preview step */
const STEP_COLLECTION_PREVIEW: number = 1;

@Component({
    selector: 'app-create-collection',
    standalone: true,
    imports: [
        Button,
        CollectionInformationComponent,
        CollectionPreviewComponent,
        ConfirmationModalComponent,
        Stepper,
        Toast,
    ],
    host: {
        class: 'block h-full overflow-hidden',
        '(window:beforeunload)': 'unloadNotification($event)',
    },
    templateUrl: './create-collection.component.html',
    styleUrl: './create-collection.component.scss',
})
export class CreateCollectionComponent implements OnInit, OnDestroy {
    /** Built-in destroy reference used to tear down subscriptions */
    private destroyRef = inject(DestroyRef);

    /** Router used to leave the flow */
    private router = inject(Router);

    /** Service for collection API operations */
    private collectionService = inject(CollectionService);

    /** Service holding the Create Collection draft */
    private stateService = inject(CollectionCreationStateService);

    /** Auth service supplying the acting user's id */
    private authService = inject(AuthService);

    /** Layout service, used to stop the main layout scrolling while this page is pinned */
    private layoutService = inject(LayoutService);

    /** Sub-navbar controls: this page's head is projected into it, in place of the date */
    private subNavbarService = inject(SubNavbarService);

    /** The page head (title, subtitle and "Go Back to Collection"), projected into the sub-navbar */
    private subNavbarContent = viewChild<TemplateRef<unknown>>('subNavbarContent');

    /** The collection preview step, queried to leave reorder mode and reserve a position */
    public collectionPreviewComponent = viewChild(CollectionPreviewComponent);

    /** The channel selection step, which holds the Collection Name field */
    public collectionInformationComponent = viewChild(CollectionInformationComponent);

    /** Resolver for a pending route deactivation, settled by the unsaved-changes modal */
    private pendingDeactivationResolve: ((value: boolean) => void) | null = null;

    /** Path to the shared SVG icon sprite */
    protected readonly spritePath = 'assets/icons/icons-sprite.svg';

    /** Icon lookup for the sprite */
    protected readonly icons = SVG_ICONS;

    /** Steps rendered by the stepper */
    protected readonly steps = COLLECTION_STEPS;

    /** Copy of the popup that asks what to do with a reorder that was not saved */
    protected readonly unsavedOrderCopy = CREATE_COLLECTION_CONSTANTS;

    /** Index of the step currently shown */
    protected currentStep = signal<number>(0);

    /** Whether the error toast is visible */
    protected showError = signal<boolean>(false);

    /** Message shown by the error toast */
    protected errorMessage = signal<string>(CREATE_COLLECTION_CONSTANTS.NO_CHANNELS_MESSAGE);

    /** Bumped on every toast so a repeat click restarts it instead of being swallowed */
    protected toastKey = signal<number>(0);

    /** Whether the success modal is visible */
    protected showSuccessModal = signal<boolean>(false);

    /** Whether the unsaved-changes modal is visible */
    protected showUnsavedModal = signal<boolean>(false);

    /** Whether the create-collection confirmation modal is visible */
    protected showCreateModal = signal<boolean>(false);

    /**
     * What the user was doing when the preview's unsaved reorder stopped them — going back or
     * creating. Held until the popup is answered, then run or dropped; `null` while none is open.
     */
    protected pendingReorderAction = signal<(() => void) | null>(null);

    /** Whether the create request is in flight */
    protected isSubmitting = signal<boolean>(false);

    /**
     * Whether a Next or Submit click is held, waiting on the name check. The button shows a
     * spinner and ignores further clicks until the check settles or the name is edited.
     */
    protected isHoldingCreate = signal<boolean>(false);

    /** Message shown by the success modal */
    protected successMessage = signal<string>(CREATE_COLLECTION_CONSTANTS.SUCCESS_MESSAGE);

    /**
     * Pin the page to the viewport and hide the shared breadcrumb bar, as Create Channel does:
     * the page carries its own header
     */
    public ngOnInit(): void {
        this.layoutService.setOverflowHidden(true);
        this.subNavbarService.setHidden(true);
    }

    /** Restore the main layout scroll and the breadcrumb bar for the pages navigated to next */
    public ngOnDestroy(): void {
        this.layoutService.setOverflowHidden(false);
        this.subNavbarService.clearContent();
        this.subNavbarService.setHidden(false);
    }

    /**
     * Whether a step has everything it needs before the flow may move past it.
     *
     * @param stepIndex - Index of the step to check.
     * @returns `true` when the step is complete.
     */
    protected isStepValid(stepIndex: number): boolean {
        return this.getStepError(stepIndex) === null;
    }

    /**
     * What is still missing on a step, worded for the validation toast.
     *
     * @param stepIndex - Index of the step to check.
     * @returns The toast message, or `null` when the step is complete.
     */
    private getStepError(stepIndex: number): string | null {
        if (this.stateService.selectChannels().selectedIds.length === 0)
            return CREATE_COLLECTION_CONSTANTS.NO_CHANNELS_MESSAGE;

        // The first step carries the collection's name; the position is reserved on the preview.
        const collectionInfo = this.stateService.collectionInformation();
        const name = collectionInfo.collectionName.trim();
        const position = collectionInfo.position;

        if (!name.length) return CREATE_COLLECTION_CONSTANTS.NO_NAME_MESSAGE;

        if (name.length >= CREATE_COLLECTION_LIMITS.NAME_MAX_LENGTH)
            return CREATE_COLLECTION_CONSTANTS.NAME_TOO_LONG_MESSAGE;

        if (stepIndex === STEP_COLLECTION_INFORMATION) return null;

        if (
            position !== null &&
            position !== undefined &&
            position < CREATE_COLLECTION_LIMITS.MIN_POSITION
        )
            return CREATE_COLLECTION_CONSTANTS.INVALID_POSITION_MESSAGE;

        return null;
    }

    /**
     * Handles a stepper click: backwards is always allowed, forwards only over valid steps.
     *
     * @param event - The stepper click event.
     * @returns void
     */
    protected onStepClick(event: StepClickEvent): void {
        if (event.index < this.currentStep()) {
            this.leavePreviewReorder(() => this.currentStep.set(event.index));
            return;
        }

        for (let i = 0; i < event.index; i++) {
            if (!this.isStepValid(i)) {
                this.showValidationForCurrentStep(i);
                return;
            }
        }

        this.showError.set(false);

        if (this.currentStep() === STEP_COLLECTION_INFORMATION) {
            this.checkNameThen(() => this.currentStep.set(event.index));
            return;
        }

        this.currentStep.set(event.index);
    }

    /**
     * Moves back one step.
     *
     * @returns void
     */
    protected onPreviousStep(): void {
        const current = this.currentStep();
        if (current > 0) this.leavePreviewReorder(() => this.currentStep.set(current - 1));
    }

    /**
     * Moves forward one step, surfacing validation when the current step is incomplete.
     *
     * @returns void
     */
    protected onNextStep(): void {
        // Next and Submit grey out until the step is complete, as on Create Channel; while a
        // click is held or the collection is being created, further clicks are ignored.
        if (this.isSubmitting() || this.isHoldingCreate()) return;

        const current = this.currentStep();
        const maxStep = this.steps.length - 1;

        if (!this.isStepValid(current)) {
            this.showValidationForCurrentStep(current);
            return;
        }

        this.showError.set(false);

        if (current >= maxStep) {
            this.leavePreviewReorder(() => this.onSubmit());
            return;
        }

        this.checkNameThen(() => this.currentStep.set(current + 1));
    }

    /**
     * Holds the click until the name check answers, then runs `proceed` when the name is free.
     * A taken, invalid or unchecked name is shown under the field on the first step instead.
     *
     * @param proceed - What the click was for: moving on, or opening the create confirmation.
     */
    private checkNameThen(proceed: () => void): void {
        const field = this.collectionInformationComponent()?.nameField();
        if (!field) {
            proceed();
            return;
        }

        this.isHoldingCreate.set(true);
        field
            .checkNameForCreate()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((outcome) => {
                this.isHoldingCreate.set(false);
                if (outcome === 'available') {
                    proceed();
                    return;
                }
                if (outcome !== 'cancelled') this.showNameStep();
            });
    }

    /** Goes back to the first step and brings the Collection Name field into view */
    private showNameStep(): void {
        if (this.currentStep() === STEP_COLLECTION_INFORMATION) return;

        this.currentStep.set(STEP_COLLECTION_INFORMATION);
        setTimeout(() => this.collectionInformationComponent()?.nameField()?.revealNameField());
    }

    /** Goes back to the first step to edit the collection name, keeping the draft as it is */
    protected onEditName(): void {
        this.leavePreviewReorder(() => {
            this.currentStep.set(STEP_COLLECTION_INFORMATION);
            setTimeout(() => this.collectionInformationComponent()?.nameField()?.revealNameField());
        });
    }

    /**
     * Hides the error toast.
     *
     * @returns void
     */
    protected onToastClosed(): void {
        this.showError.set(false);
    }

    /**
     * Whether the flow is on its first step.
     *
     * @returns `true` on the first step.
     */
    public isFirstStep(): boolean {
        return this.currentStep() === 0;
    }

    /**
     * Whether the flow is on its last step.
     *
     * @returns `true` on the last step.
     */
    protected isLastStep(): boolean {
        return this.currentStep() === this.steps.length - 1;
    }

    /**
     * Checks the name against existing collections, then asks the user to confirm creation.
     *
     * @returns void
     */
    protected onSubmit(): void {
        if (!this.isStepValid(STEP_COLLECTION_PREVIEW)) {
            this.showValidationForCurrentStep(STEP_COLLECTION_PREVIEW);
            return;
        }

        // Settled names answer at once; otherwise the click is held (spinner on Submit) until
        // the check lands or the name is edited.
        this.checkNameThen(() => this.showCreateModal.set(true));
    }

    /**
     * The create confirmation's message, naming the collection in bold so the user can check it
     * before creating. The name is user-typed, so it is escaped before going into `innerHTML`.
     *
     * @returns The message markup.
     */
    protected createModalMessage(): string {
        const name = this.stateService.collectionInformation().collectionName.trim();
        return `Are you sure you want to create the collection <strong>${escapeHtml(name)}</strong>?`;
    }

    /** Creates the collection once the user confirms. */
    public onCreateModalConfirm(): void {
        this.showCreateModal.set(false);
        this.createFromDraft();
    }

    /** Dismisses the create confirmation without creating the collection. */
    public onCreateModalCancel(): void {
        this.showCreateModal.set(false);
    }

    /** Builds the payload from the draft and creates the collection */
    private createFromDraft(): void {
        const collectionInfo = this.stateService.collectionInformation();
        const selectChannels = this.stateService.selectChannels();

        const payload: CreateCollectionRequest = {
            collectionName: collectionInfo.collectionName,
            position: collectionInfo.position ?? CREATE_COLLECTION_CONSTANTS.DEFAULT_POSITION,
            isVisible: true,
            createdBy: this.authService.getUserTraits()?.data?.userId ?? '',
            channels: selectChannels.selectedIds.map((channelId, index) => ({
                channelId,
                sequenceOrder: index + 1,
                duration: CREATE_COLLECTION_CONSTANTS.DEFAULT_DURATION,
            })),
        };

        this.executeCreation(payload);
    }

    /** Clears the draft and returns to the Collections tab, where the new collection lives. */
    public onSuccessModalClose(): void {
        this.showSuccessModal.set(false);
        this.stateService.resetAllStates();
        this.navigateToCollectionsTab();
    }

    /** Leaves the flow, confirming first when the draft holds anything */
    public onBackToChannels(): void {
        if (!this.hasDraftData()) {
            this.navigateToCollectionsTab();
            return;
        }

        this.showUnsavedModal.set(true);
        this.pendingDeactivationResolve = (confirmed) => {
            if (confirmed) {
                this.stateService.resetAllStates();
                this.navigateToCollectionsTab();
            }
        };
    }

    /** Returns to the channels page with the Collections tab selected */
    private navigateToCollectionsTab(): void {
        this.router.navigate(['/channels'], { queryParams: { tab: 'collections' } });
    }

    /** Settles a pending navigation with the user's answer to the unsaved-changes modal
     * @param confirmed - Whether the user chose to leave.
     */
    public onUnsavedModalConfirm(confirmed: boolean): void {
        this.showUnsavedModal.set(false);

        if (this.pendingDeactivationResolve) {
            this.pendingDeactivationResolve(confirmed);
            this.pendingDeactivationResolve = null;
        }
    }

    /** Saves the new channel order, then carries on with what the user was doing. */
    public onUnsavedOrderSave(): void {
        this.collectionPreviewComponent()?.saveOrder();
        this.runPendingReorderAction();
    }

    /** Drops the new channel order, then carries on with what the user was doing. */
    public onUnsavedOrderDiscard(): void {
        this.collectionPreviewComponent()?.cancelReorder();
        this.runPendingReorderAction();
    }

    /** Closes the Unsaved Order popup and stays on the step, still reordering. */
    public onUnsavedOrderStay(): void {
        this.pendingReorderAction.set(null);
    }

    /** Route guard hook: blocks navigation on an unsaved draft until the modal is answered.
     * @returns `true` to allow navigation, or a promise settled by the modal.
     */
    public canDeactivate(): boolean | Promise<boolean> {
        // The success modal already resets the draft and navigates on its own.
        if (this.showSuccessModal()) return true;

        if (!this.hasDraftData()) return true;

        this.showUnsavedModal.set(true);

        return new Promise((resolve) => {
            this.pendingDeactivationResolve = (confirmed) => {
                if (confirmed) {
                    this.stateService.resetAllStates();
                }
                resolve(confirmed);
            };
        });
    }

    /**
     * Throws the draft away without asking, closing the unsaved-changes modal if it is up. Called
     * by `canDeactivateGuard` when the session has ended and the user must leave regardless.
     */
    public discardDraft(): void {
        this.showUnsavedModal.set(false);
        this.pendingReorderAction.set(null);
        this.pendingDeactivationResolve = null;
        this.stateService.resetAllStates();
    }

    /**
     * Asks the browser to confirm a reload or tab close while the draft holds anything.
     * @param event - The unload event.
     */
    public unloadNotification(event: BeforeUnloadEvent): void {
        if (this.hasDraftData()) event.returnValue = true;
    }

    /**
     * Whether the draft holds anything worth confirming before it is thrown away.
     *
     * @returns `true` when a name has been typed or a channel picked.
     */
    private hasDraftData(): boolean {
        const info = this.stateService.collectionInformation();
        const channels = this.stateService.selectChannels();

        return info.collectionName.trim().length > 0 || channels.selectedIds.length > 0;
    }

    /**
     * Surfaces the validation state of an incomplete step.
     *
     * @param stepIndex - The step the user tried to leave.
     * @returns void
     */
    private showValidationForCurrentStep(stepIndex: number): void {
        const message = this.getStepError(stepIndex);
        if (!message) return;

        const field = this.collectionInformationComponent()?.nameField();
        const isNameProblem =
            message === CREATE_COLLECTION_CONSTANTS.NO_NAME_MESSAGE ||
            message === CREATE_COLLECTION_CONSTANTS.NAME_TOO_LONG_MESSAGE;

        // A name problem is shown inline under the field on the first step, scrolled into view,
        // rather than in a toast.
        if (isNameProblem && field) {
            this.showNameStep();
            field.checkNameForCreate().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
            return;
        }

        this.showErrorToast(message);
    }

    /**
     * Shows the top-right error toast, restarting it if one is already up.
     *
     * @param message - Message to show.
     * @returns void
     */
    private showErrorToast(message: string): void {
        this.errorMessage.set(message);
        this.toastKey.update((key) => key + 1);
        this.showError.set(true);
    }

    /**
     * Runs `proceed` once the preview's reorder is out of the way: straight away when nothing was
     * moved (reorder mode is simply left), or after the user answers the Unsaved Order popup when
     * the tiles sit in a new order — so a half-finished drag is never silently kept or lost.
     *
     * @param proceed - What the user was doing: going back, or creating the collection.
     * @returns void
     */
    private leavePreviewReorder(proceed: () => void): void {
        const preview =
            this.currentStep() === STEP_COLLECTION_PREVIEW
                ? this.collectionPreviewComponent()
                : undefined;

        if (preview?.hasOrderChanged()) {
            this.pendingReorderAction.set(proceed);
            return;
        }

        if (preview?.isDraggable()) preview.cancelReorder();
        proceed();
    }

    /**
     * Runs what the Unsaved Order popup was holding back, and closes it.
     *
     * @returns void
     */
    private runPendingReorderAction(): void {
        const action = this.pendingReorderAction();
        this.pendingReorderAction.set(null);
        action?.();
    }

    /**
     * Sends the create request, retrying once on a position conflict with the next free position.
     *
     * @param payload - The payload to create.
     * @param originalPosition - Position asked for on the first attempt, set only when retrying.
     * @returns void
     */
    private executeCreation(payload: CreateCollectionRequest, originalPosition?: number): void {
        this.isSubmitting.set(true);

        this.collectionService
            .createCollection(payload)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: () => {
                    this.isSubmitting.set(false);
                    this.successMessage.set(
                        originalPosition !== undefined && originalPosition !== payload.position
                            ? `Position ${originalPosition} was already taken. It has been updated to ${payload.position}.`
                            : CREATE_COLLECTION_CONSTANTS.SUCCESS_MESSAGE,
                    );
                    this.showSuccessModal.set(true);
                },
                error: (error: CreateCollectionError) => {
                    this.isSubmitting.set(false);

                    // Two users can pass the name check with the same name at once; the create
                    // request has the last word, and its answer is shown on the field.
                    if (isNameTakenError(error)) {
                        this.showNameStep();
                        this.collectionInformationComponent()?.nameField()?.showNameTaken();
                        return;
                    }

                    const isConflict =
                        error.status === 409 ||
                        !!error.error?.errors?.some((message) =>
                            message.includes('already exists'),
                        );

                    const component = this.collectionPreviewComponent();

                    // Only retry once: the retry carries `originalPosition`, so a second conflict
                    // falls through to the error toast instead of looping.
                    if (!isConflict || !component || originalPosition !== undefined) {
                        this.showErrorToast(CREATE_COLLECTION_CONSTANTS.CREATE_FAILED_MESSAGE);
                        return;
                    }

                    component
                        .fetchNextPosition()
                        .pipe(takeUntilDestroyed(this.destroyRef))
                        .subscribe((newPosition) => {
                            this.executeCreation(
                                { ...payload, position: newPosition },
                                payload.position,
                            );
                        });
                },
            });
    }
}

/** The parts of a failed create response this page reads */
interface CreateCollectionError {
    status?: number;
    error?: { errors?: string[]; message?: string };
}

/**
 * Whether a failed create was rejected because the collection name is already used.
 *
 * @remarks
 * Told apart from a position clash, which is retried with the next free position, by the API's
 * message naming the collection name.
 *
 * @param error - The failed create response.
 * @returns `true` when the name was the problem.
 */
function isNameTakenError(error: CreateCollectionError): boolean {
    const messages = [...(error.error?.errors ?? []), error.error?.message ?? ''];
    return messages.some(
        (message) =>
            /name/i.test(message) && /(already exists|already taken|duplicate)/i.test(message),
    );
}
