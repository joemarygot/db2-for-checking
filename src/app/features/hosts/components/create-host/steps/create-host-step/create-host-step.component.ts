/** Angular Imports */
import { Component, computed, effect, inject, signal } from '@angular/core';

/** Third Party Imports */
import { StepClickEvent, StepData, Stepper, StepperConfig } from '@ntv360/component-pantry';

/** Core Imports */
import { CreateHostStateService, CreateHostStepsService, CreateHostSubStep } from '@core';

/** Local Imports */
import { CreateHostPlaceComponent } from './create-host-place/create-host-place.component';
import { SearchHostPlaceComponent } from './search-host-place/search-host-place.component';

/** Ordered Step 1 sub-steps. */
const SUB_STEPS: { id: CreateHostSubStep; label: string }[] = [
    { id: 'search-host', label: 'Search Host Place' },
    { id: 'create-host', label: 'Create Host Place' },
];

/**
 * Step 1 — Create a Host.
 *
 * @description
 * Drives the two Step 1 sub-steps via a horizontal pantry `ntv-stepper`: sub-step 0
 * searches for the host place (dealer + Google Places), sub-step 1 is the live Signal
 * Forms host-details form. Sub-step state lives in {@link CreateHostStepsService} so the
 * orchestrator's Next button can advance it.
 */
@Component({
    selector: 'app-create-host-step',
    imports: [Stepper, SearchHostPlaceComponent, CreateHostPlaceComponent],
    templateUrl: './create-host-step.component.html',
    styleUrl: './create-host-step.component.scss',
})
export class CreateHostStepComponent {
    /** Shared step engine — owns the active sub-step. */
    private stepsService = inject(CreateHostStepsService);

    /** Host draft — read to mark the search sub-step complete once a dealer is chosen. */
    private state = inject(CreateHostStateService);

    /** Active sub-step id from the shared step engine. */
    protected activeSubStep = this.stepsService.createHostSubStep;

    /** Zero-based index of the active sub-step (drives the stepper). */
    protected activeIndex = computed(() =>
        SUB_STEPS.findIndex((sub) => sub.id === this.activeSubStep()),
    );

    /** Whether the host-details form (the `create-host` main step) is complete. */
    private hostFormComplete = computed(
        () => this.stepsService.steps().find((step) => step.id === 'create-host')?.completed === true,
    );

    /** Whether the user has entered the Create Host Place sub-step at least once. */
    private visitedCreateHost = signal<boolean>(false);

    constructor() {
        // Mark the form sub-step visited once entered, so leaving it incomplete flags it red.
        effect(() => {
            if (this.activeSubStep() === 'create-host') this.visitedCreateHost.set(true);
        });
    }

    /** Sub-stepper config — horizontal, clickable, accent. */
    protected stepperConfig: StepperConfig = {
        variant: 'default',
        stepperColor: 'accent',
        labelColor: 'neutral-dark',
        showLabels: true,
        showDescriptions: false,
        clickable: true,
        allowSkipping: true,
    };

    /** Step data for the pantry stepper; search step is complete once a dealer is set. */
    protected steps = computed<StepData[]>(() => {
        const dealerChosen = !!this.state.hostDetails().dealerId;
        const hostComplete = this.hostFormComplete();
        const activeIndex = this.activeIndex();
        return SUB_STEPS.map((sub, index) => ({
            id: sub.id,
            label: sub.label,
            active: index === activeIndex,
            completed: sub.id === 'search-host' ? dealerChosen : hostComplete,
            // Flag the form sub-step red once visited but still incomplete — but not while
            // it's the active step (you're filling it).
            error:
                sub.id === 'create-host' &&
                index !== activeIndex &&
                this.visitedCreateHost() &&
                !hostComplete,
        }));
    });

    /**
     * Activates the sub-step the user clicked in the stepper.
     *
     * @param event - The stepper click event.
     * @returns {void}
     */
    protected onStepClick(event: StepClickEvent): void {
        this.stepsService.setCreateHostSubStep(SUB_STEPS[event.index].id);
    }
}
