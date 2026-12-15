/** Angular Imports */
import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';

/** Third Party Imports */
import { Button } from '@ntv360/component-pantry';

/** Core Imports */
import { CreateHostStateService, CreateHostStepsService } from '@core';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';

/** A single label/value pair rendered in a review card grid. */
interface ReviewField {
    /** Field label, e.g. `'Business Name'`. */
    label: string;
    /** Display value; `'—'` when empty. */
    value: string;
}

/** Wizard step indexes used by the Edit shortcuts. */
const STEP_INDEX = { createHost: 0, createScreen: 1, setInstallation: 2 } as const;

/**
 * Step 4 — Review Information.
 *
 * @description
 * Read-only summary of the whole draft — host details, screen/template/zone playlists, and
 * installation dates — each card with an Edit shortcut back to its step. There is nothing to
 * tick here: the step is always complete and Submit opens the confirmation.
 *
 * @example
 * <app-review-information />
 */
@Component({
    selector: 'app-review-information',
    imports: [Button, DatePipe],
    templateUrl: './review-information.component.html',
    styleUrl: './review-information.component.scss',
})
export class ReviewInformationComponent {
    /** Shared wizard draft store. */
    private state = inject(CreateHostStateService);

    /** Sidebar step engine — receives this step's completed status. */
    private stepsService = inject(CreateHostStepsService);

    /** Sprite sheet holding the app's SVG icons. */
    protected readonly spritePath = 'assets/icons/icons-sprite.svg';

    /** Icon id lookup for the sprite. */
    protected readonly icons = SVG_ICONS;

    /** Host-details label/value rows for the summary grid. */
    protected hostFields = computed<ReviewField[]>(() => {
        const host = this.state.hostDetails();
        return [
            { label: 'Business Name', value: host.businessName || '—' },
            { label: 'Address', value: host.address || '—' },
            { label: 'City', value: host.city || '—' },
            { label: 'State', value: host.state || '—' },
            { label: 'Region', value: host.region || '—' },
            { label: 'Postal Code', value: host.postalCode || '—' },
            { label: 'General Category', value: host.generalCategory || '—' },
            { label: 'Category', value: host.category || '—' },
            { label: 'Timezone', value: host.timezone || '—' },
            { label: 'Contact Person', value: host.contactPerson || '—' },
            { label: 'Contact Number', value: host.contactNumber || '—' },
            { label: 'Number of Licenses', value: String(host.numberOfLicense.length || '—') },
        ];
    });

    /** Screen-details label/value rows for the summary grid. */
    protected screenFields = computed<ReviewField[]>(() => {
        const screen = this.state.screenDetails();
        return [
            { label: 'Screen Name', value: screen.screenName || '—' },
            { label: 'Description', value: screen.description || '—' },
            { label: 'Screen Type', value: screen.screenType || '—' },
            { label: 'Template', value: screen.templateName || '—' },
        ];
    });

    /** Zone → playlist assignment rows from the chosen template. */
    protected zoneAssignments = computed(() => this.state.screenDetails().zonePlaylists);

    /** Installation-date assignments, in the order the licenses were generated. */
    protected installationDates = computed(() => {
        const order = this.state.hostDetails().numberOfLicense.map((license) => license.licenseId);
        const rank = (id: string): number => {
            const index = order.indexOf(id);
            return index < 0 ? order.length : index;
        };
        return [...this.state.installationDates()].sort(
            (a, b) => rank(a.licenseId) - rank(b.licenseId),
        );
    });

    constructor() {
        this.stepsService.setStepCompleted('review-information', true);
        this.stepsService.setStepError('review-information', false);
    }

    /** Jumps back to Step 1 (Create Host). */
    protected editHostDetails(): void {
        this.stepsService.goToStepIdx(STEP_INDEX.createHost);
    }

    /** Jumps back to Step 2 (Create Screen). */
    protected editScreenDetails(): void {
        this.stepsService.goToStepIdx(STEP_INDEX.createScreen);
    }

    /** Jumps back to Step 3 (Set Installation Date). */
    protected editInstallationDetails(): void {
        this.stepsService.goToStepIdx(STEP_INDEX.setInstallation);
    }
}
