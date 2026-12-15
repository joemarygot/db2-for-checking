import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';

import { CreateUserStepsService } from '@core';
import { CreateTerritoryStepRoles, DealerSteps } from '@features/users/interfaces';
import { TerritoryMapComponent } from '@shared';

@Component({
    selector: 'app-territory-summary',
    imports: [TerritoryMapComponent, DatePipe],
    templateUrl: './territory-summary.component.html',
    styleUrl: './territory-summary.component.scss',
})
export class TerritorySummaryComponent {
    /**
     * Inject create user service to get access to the draft
     */
    private createUserStepsService = inject(CreateUserStepsService);

    /** Details listed under the map. */
    protected readonly summaryDetails: {
        label: string;
        field: string;
        format?: 'date' | 'fixed2';
    }[] = [
        { label: 'Territory Name', field: 'territoryName' },
        { label: 'State', field: 'state' },
        { label: 'Total Area', field: 'area', format: 'fixed2' },
        { label: 'Created', field: 'createdAt', format: 'date' },
    ];

    /**
     * Selected user role/type to be created. We need this for type inference
     */
    private selectedUserType = this.createUserStepsService.selectedUserType;

    /**
     * Territory data from the draft
     */
    protected territoryInfo = computed(() => {
        return this.createUserStepsService.getDraft(
            this.selectedUserType()?.id as CreateTerritoryStepRoles,
        )['create-territory'];
    });

    /**
     * Dealer info from draft
     */
    protected dealerInfo = computed(() => {
        return this.createUserStepsService.getDraft(this.selectedUserType()?.id!)[
            'input-information'
        ];
    });

    /**
     * Territory coordinates — reactive so it updates when the draft changes
     */
    protected territoryCoordinates = computed(() => {
        return this.territoryInfo()?.coordinates || [];
    });

    /**
     * Get detail value based on field
     * @param field The field to get value for
     * @returns The formatted value
     */
    protected getDetailValue(
        field: string,
    ): string | number | number[][] | Date | { marker: unknown; latLang: unknown }[] {
        const data = this.territoryInfo() as DealerSteps['create-territory'];
        if (!data) return '';

        if (field === 'assignedTo') {
            return `${this.dealerInfo()?.firstName} ${this.dealerInfo()?.lastName}`;
        }

        return data[field as keyof typeof data] ?? '';
    }

    /**
     * Formats an area for display.
     *
     * @param value - Raw area value.
     * @returns The area rounded to a whole number with thousands separators, or a dash when it is not a number.
     */
    protected formatArea(value: unknown): string {
        const area = Number(value);
        return Number.isFinite(area) ? Math.round(area).toLocaleString('en-US') : '—';
    }

    /**
     * Go to create territory step
     */
    protected goToCreateTerritoryStep(): void {
        this.createUserStepsService.goToStep('create-territory');
    }
}
