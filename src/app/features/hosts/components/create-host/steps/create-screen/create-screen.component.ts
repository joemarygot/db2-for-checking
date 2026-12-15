/** Angular Imports */
import { Component, computed, inject } from '@angular/core';

/** Third Party Imports */
import { StepClickEvent, StepData, Stepper, StepperConfig } from '@ntv360/component-pantry';

/** Core Imports */
import { CreateHostStateService, CreateHostStepsService, CreateScreenSubStep } from '@core';

/** Local Imports */
import { AssignPlaylistComponent } from './assign-playlist/assign-playlist.component';
import { ScreenDetailsComponent } from './screen-details/screen-details.component';

/** Ordered Step 2 sub-steps. */
const SUB_STEPS: { id: CreateScreenSubStep; label: string }[] = [
    { id: 'screen-details', label: 'Create Screen' },
    { id: 'assign-playlist', label: 'Assign Playlist' },
];

/**
 * Step 2 — Create Screen.
 *
 * @description
 * Drives the two Step 2 sub-steps via a horizontal pantry `ntv-stepper`: sub-step 0
 * combines the screen-details form with the template picker (one page), sub-step 1
 * assigns a playlist to each template zone. Sub-step state lives in
 * {@link CreateHostStepsService} so the orchestrator's Next button can advance it.
 */
@Component({
    selector: 'app-create-screen',
    imports: [Stepper, ScreenDetailsComponent, AssignPlaylistComponent],
    templateUrl: './create-screen.component.html',
    styleUrl: './create-screen.component.scss',
})
export class CreateScreenComponent {
    /** Shared step engine — owns the active sub-step. */
    private stepsService = inject(CreateHostStepsService);

    /** Wizard draft — read to mark the details sub-step complete. */
    private state = inject(CreateHostStateService);

    /** Active sub-step id from the shared step engine. */
    protected activeSubStep = this.stepsService.createScreenSubStep;

    /** Zero-based index of the active sub-step (drives the stepper). */
    protected activeIndex = computed(() =>
        SUB_STEPS.findIndex((sub) => sub.id === this.activeSubStep()),
    );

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

    /** Step data for the pantry stepper; details step completes once its fields are filled. */
    protected steps = computed<StepData[]>(() => {
        const details = this.state.screenDetails();
        const detailsComplete = !!details.screenName && !!details.screenType && !!details.templateId;
        const activeIndex = this.activeIndex();
        return SUB_STEPS.map((sub, index) => ({
            id: sub.id,
            label: sub.label,
            active: index === activeIndex,
            completed: index < activeIndex && (sub.id !== 'screen-details' || detailsComplete),
        }));
    });

    /**
     * Activates the sub-step the user clicked in the stepper.
     *
     * @param event - The stepper click event.
     * @returns {void}
     */
    protected onStepClick(event: StepClickEvent): void {
        this.stepsService.setCreateScreenSubStep(SUB_STEPS[event.index].id);
    }
}
