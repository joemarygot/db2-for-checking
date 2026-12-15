/** Angular Imports */
import { Component, inject } from '@angular/core';

/** Third Party Imports */
import { Button, Modal } from '@ntv360/component-pantry';

/** Core Imports */
import { AdvertiserScrapeService } from '@core/services/advertiser-scrape/advertiser-scrape.service';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/** Lists the details the scrape found and lets the user save them or leave them. */
@Component({
    selector: 'app-advertiser-changes-modal',
    standalone: true,
    imports: [ModalCloseComponent, Button, Modal],
    templateUrl: './advertiser-changes-modal.component.html',
    styleUrl: './advertiser-changes-modal.component.scss',
})
export class AdvertiserChangesModalComponent {
    /** Button looks shared by the modal footers. */
    public modalButtons = MODAL_BUTTONS;

    /** Scrape state shared across pages. */
    protected scrape = inject(AdvertiserScrapeService);
}
