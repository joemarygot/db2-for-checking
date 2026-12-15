/** Angular Imports */
import { computed, Injectable, signal } from '@angular/core';

/** Local Imports */
import { INSTALLATION_STEPS } from './create-host.constants';
import { HostStepId, HostStepperStep } from './create-host.interfaces';

/** Identifiers for the two Step 1 (Create Host) sub-steps. */
export type CreateHostSubStep = 'search-host' | 'create-host';

/** Identifiers for the two Step 2 (Create Screen) sub-steps. */
export type CreateScreenSubStep = 'screen-details' | 'assign-playlist' | 'choose-demo';

/**
 * Owns navigation state for the host installation wizard.
 *
 * @description
 * Signal-based step engine driving the sidebar `ntv-stepper`: tracks the active step,
 * the furthest visited step (gates click-navigation), and per-step completed/error/warning
 * status used for stepper colouring. UI binds directly to the exposed computeds.
 *
 * @remarks
 * Mirrors the navigation surface of `CreateUserStepsService` but scoped to the four
 * fixed host-installation steps. Validation rules and draft persistence land in later phases.
 */
@Injectable()
export class CreateHostStepsService {
    /**
     * Backing store for the four wizard steps, including per-step status flags.
     */
    private readonly _steps = signal<HostStepperStep[]>(
        INSTALLATION_STEPS.map((step) => ({ ...step })),
    );

    /**
     * Zero-based index of the currently active step.
     */
    private readonly _currentStepIndex = signal<number>(0);

    /**
     * Furthest step index the user has reached — gates forward click-navigation.
     */
    private readonly _lastVisitedStepIndex = signal<number>(0);

    /**
     * Global loading flag toggled during async work (submit, draft sync).
     */
    private readonly _isLoading = signal<boolean>(false);

    /**
     * Active sub-step within Step 1 (Create Host).
     *
     * @remarks
     * Defaults to the search sub-step — the wizard's entry point — so a fresh load or
     * refresh starts on Search Host Place rather than the manual form.
     */
    private readonly _createHostSubStep = signal<CreateHostSubStep>('search-host');

    /**
     * Active sub-step within Step 2 (Create Screen).
     *
     * @remarks
     * Defaults to the combined screen-details + template sub-step; Assign Playlist follows.
     */
    private readonly _createScreenSubStep = signal<CreateScreenSubStep>('screen-details');

    /** Id of the demo category picked on the Choose Demo Screen sub-step, null when none. */
    private readonly _selectedDemoId = signal<string | null>(null);

    /** Id of the demo category the screen form should fill itself from, null when none. */
    private readonly _demoToApply = signal<string | null>(null);

    /**
     * Monotonic counter bumped to ask the active step to surface its validation
     * errors (mark its fields touched) — incremented on a blocked Next.
     */
    private readonly _validationTick = signal<number>(0);

    /** All wizard steps with their current status flags. */
    public readonly steps = this._steps.asReadonly();

    /** Zero-based index of the active step. */
    public readonly currentStepIndex = this._currentStepIndex.asReadonly();

    /** Furthest step index reached so far. */
    public readonly lastVisitedStepIndex = this._lastVisitedStepIndex.asReadonly();

    /** Whether an async operation is underway. */
    public readonly isLoading = this._isLoading.asReadonly();

    /** Active Step 1 sub-step. */
    public readonly createHostSubStep = this._createHostSubStep.asReadonly();

    /** Active Step 2 sub-step. */
    public readonly createScreenSubStep = this._createScreenSubStep.asReadonly();

    /** Demo category picked on the Choose Demo Screen sub-step. */
    public readonly selectedDemoId = this._selectedDemoId.asReadonly();

    /** Demo category waiting to fill the screen form. */
    public readonly demoToApply = this._demoToApply.asReadonly();

    /** Validation-request counter; steps watch this to mark their fields touched. */
    public readonly validationTick = this._validationTick.asReadonly();

    /** The active step object. */
    public readonly currentStep = computed(() => this._steps()[this._currentStepIndex()]);

    /** The active step id (e.g. `'create-host'`). */
    public readonly currentStepId = computed<HostStepId>(() => this.currentStep().id);

    /** The active step label (e.g. `'Create a Host'`). */
    public readonly currentStepLabel = computed(() => this.currentStep().label);

    /** True when on the first step. */
    public readonly isFirstStep = computed(() => this._currentStepIndex() === 0);

    /** True when on the last step. */
    public readonly isLastStep = computed(
        () => this._currentStepIndex() === this._steps().length - 1,
    );

    /** Whether the active step is marked completed (drives Next-button gating). */
    public readonly currentStepCompleted = computed(() => this.currentStep().completed === true);

    /**
     * Advances to the next step, recording it as visited.
     *
     * @returns {void}
     */
    public goNextStep(): void {
        const next = this._currentStepIndex() + 1;
        if (next > this._steps().length - 1) return;
        this.markActive(next);
        if (next > this._lastVisitedStepIndex()) {
            this._lastVisitedStepIndex.set(next);
        }
    }

    /**
     * Returns to the previous step.
     *
     * @returns {void}
     */
    public goPrevStep(): void {
        const prev = this._currentStepIndex() - 1;
        if (prev < 0) return;
        this.markActive(prev);
    }

    /**
     * Jumps to a specific step index when it has already been visited.
     *
     * @param index - Target step index.
     * @returns {void}
     */
    public goToStepIdx(index: number): void {
        if (index < 0 || index > this._lastVisitedStepIndex()) return;
        this.markActive(index);
    }

    /**
     * Sets or clears the error flag on a step (drives red stepper colouring).
     *
     * @param id - Step id to flag.
     * @param hasError - Whether the step is in error.
     * @returns {void}
     */
    public setStepError(id: HostStepId, hasError: boolean): void {
        this._steps.update((steps) =>
            steps.map((step) => (step.id === id ? { ...step, error: hasError } : step)),
        );
    }

    /**
     * Sets or clears the completed flag on a step (drives accent stepper colouring).
     *
     * @param id - Step id to mark.
     * @param completed - Whether the step is complete.
     * @returns {void}
     */
    public setStepCompleted(id: HostStepId, completed: boolean): void {
        this._steps.update((steps) =>
            steps.map((step) => (step.id === id ? { ...step, completed } : step)),
        );
    }

    /**
     * Invalidates the current step and every step after it, and clamps forward
     * click-navigation back to the current step.
     *
     * @remarks
     * Clears the completed/error flags on the current + downstream steps and drops the
     * furthest-visited marker to the current index, so those steps can no longer be
     * clicked until they are re-completed in order. Used when an earlier choice (e.g. the
     * dealer) changes and every downstream selection is wiped.
     *
     * @returns {void}
     */
    public invalidateDownstream(): void {
        const current = this._currentStepIndex();
        this._steps.update((steps) =>
            steps.map((step, i) =>
                i >= current ? { ...step, completed: false, error: false } : step,
            ),
        );
        this._lastVisitedStepIndex.set(current);
    }

    /**
     * Toggles the global loading flag.
     *
     * @param value - New loading state.
     * @returns {void}
     */
    public setIsLoading(value: boolean): void {
        this._isLoading.set(value);
    }

    /**
     * Sets the active Step 1 sub-step.
     *
     * @param subStep - Sub-step to activate.
     * @returns {void}
     */
    public setCreateHostSubStep(subStep: CreateHostSubStep): void {
        this._createHostSubStep.set(subStep);
    }

    /**
     * Sets the active Step 2 sub-step.
     *
     * @param subStep - Sub-step to activate.
     * @returns {void}
     */
    public setCreateScreenSubStep(subStep: CreateScreenSubStep): void {
        this._createScreenSubStep.set(subStep);
    }

    /**
     * Records the demo category picked on the Choose Demo Screen sub-step.
     *
     * @param id - The demo category id, or null to clear the pick.
     * @returns {void}
     */
    public setSelectedDemoId(id: string | null): void {
        this._selectedDemoId.set(id);
    }

    /**
     * Queues the picked demo for the Choose Demo Screen page to apply to the draft.
     *
     * @returns {void}
     */
    public confirmDemo(): void {
        this._demoToApply.set(this._selectedDemoId());
    }

    /**
     * Clears the queued demo once the screen form has used it.
     *
     * @returns {void}
     */
    public clearDemoToApply(): void {
        this._demoToApply.set(null);
    }

    /**
     * Asks the active step to reveal its validation errors (mark fields touched).
     *
     * @remarks
     * Called when Next is blocked; steps react via an effect on {@link validationTick}.
     *
     * @returns {void}
     */
    public requestValidation(): void {
        this._validationTick.update((tick) => tick + 1);
    }

    /**
     * Resets the wizard to its initial state (step 0, no status flags).
     *
     * @returns {void}
     */
    public reset(): void {
        this._steps.set(INSTALLATION_STEPS.map((step) => ({ ...step })));
        this._currentStepIndex.set(0);
        this._lastVisitedStepIndex.set(0);
        this._isLoading.set(false);
        this._createHostSubStep.set('search-host');
        this._createScreenSubStep.set('screen-details');
        this._selectedDemoId.set(null);
        this._demoToApply.set(null);
        this._validationTick.set(0);
    }

    /**
     * Sets the active step and syncs the `active` flag across all steps.
     *
     * @param index - Step index to activate.
     * @returns {void}
     */
    private markActive(index: number): void {
        this._currentStepIndex.set(index);
        this._steps.update((steps) => steps.map((step, i) => ({ ...step, active: i === index })));
    }
}
