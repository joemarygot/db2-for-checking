/** Angular imports */
import {
    ChangeDetectionStrategy,
    Component,
    effect,
    inject,
    OnInit,
    signal,
    untracked,
} from '@angular/core';

/** Component imports */
import { ToggleButton } from '@ntv360/component-pantry';
import { AccordionComponent, EmptyComponent } from '@shared';

/** Local imports */
import { ApiHostLocation, HostsService } from '@core';
import { CreatePlaylistStepsService } from '@features/playlists/services/steps/steps.service';
import { Logger } from '@shared/utils';
import { catchError, EMPTY } from 'rxjs';

@Component({
    selector: 'app-select-hosts',
    imports: [AccordionComponent, ToggleButton, EmptyComponent],
    templateUrl: './select-hosts.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './select-hosts.component.scss',
})
export class SelectHostsComponent implements OnInit {
    /** Service in managing create playlist step and its draft data */
    private stepsService = inject(CreatePlaylistStepsService);

    /** Service in managing host data and API operations */
    private hostService = inject(HostsService);

    /** [Temporary Data]: Available hosts */
    protected hosts = signal<any[]>([]);

    /** Holds the selected license IDs */
    protected selectedLicenses = signal<string[]>([]);

    constructor() {
        effect(() => {
            const selected = this.selectedLicenses();
            untracked(() => {
                this.stepsService.updateDraft('selectHosts', selected);
            });
        });
    }

    ngOnInit(): void {
        this.initializeFromDraft();
        this.loadDealerHosts();
    }

    /**
     * Initializes the component state from the draft in the steps service
     */
    private initializeFromDraft(): void {
        const draft = this.stepsService.playlistDraft().selectHosts;
        if (draft) {
            this.selectedLicenses.set(draft as any);
        }
    }

    /**
     * Toggles the selection of a license
     * @param licenseId The ID of the license to toggle
     */
    protected onToggleLicense(licenseId: string): void {
        this.selectedLicenses.update((selected) => {
            if (selected.includes(licenseId)) {
                return selected.filter((id) => id !== licenseId);
            } else {
                return [...selected, licenseId];
            }
        });
    }

    /**
     * Maps API response to UI requirements
     */
    private mapDataToUi(hosts: ApiHostLocation[]): void {
        this.hosts.set(
            hosts.map((host) => {
                return {
                    name: host.hostLocationName,
                    hostLocationId: host.hostLocationId,
                    // Mocking licenses for now as requested since they are missing from API
                    host: [
                        {
                            licenseId: `L-${host.hostLocationId.slice(0, 8)}`,
                        },
                    ],
                };
            }),
        );
    }

    /** =============================== API Call ====================================== */

    /**
     * Load available hosts associated by a dealer and its licenses
     */
    private loadDealerHosts(): void {
        const dealerId = this.stepsService.playlistDraft().fillInformation.assignToDealer;

        if (!dealerId) return;

        this.hostService
            .getHostsByDealer(dealerId as string)
            .pipe(
                catchError((err) => {
                    Logger.error('SelectHostStep', 'Error fetching dealer hosts', err);
                    return EMPTY;
                }),
            )
            .subscribe((res) => {
                this.mapDataToUi(res.data);
            });
    }
}
