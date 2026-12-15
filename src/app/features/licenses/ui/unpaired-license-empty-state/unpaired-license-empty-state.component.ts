/** Angular Imports */
import { Component, inject, OnDestroy, OnInit, output } from '@angular/core';

/** Third Party Imports */
import { Button } from '@ntv360/component-pantry';

/** Core Imports */
import { LayoutService } from '@core/services/layout/layout.service';

@Component({
    selector: 'app-unpaired-license-empty-state',
    imports: [Button],
    templateUrl: './unpaired-license-empty-state.component.html',
    styleUrl: './unpaired-license-empty-state.component.scss',
})
export class UnpairedLicenseEmptyStateComponent implements OnInit, OnDestroy {
    private layoutService = inject(LayoutService);

    /** Emitted when the user asks to link a device to this license. */
    public pairDevice = output<void>();

    ngOnInit(): void {
        this.layoutService.setOverflowHidden(true);
    }

    /**
     * Releases the shell's overflow lock so the page scrolls normally again once this empty state
     * is replaced — most notably right after a successful pairing.
     */
    ngOnDestroy(): void {
        this.layoutService.setOverflowHidden(false);
    }
}
