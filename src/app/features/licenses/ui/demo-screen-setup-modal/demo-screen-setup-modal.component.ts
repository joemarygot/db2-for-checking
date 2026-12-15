/** Angular Imports */
import { Component, computed, DestroyRef, inject, input, output, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY } from 'rxjs';

/** Third Party Imports */
import { Modal } from '@ntv360/component-pantry';

/** Core Imports */
import { LicensesService } from '@core';
import {
    ApiDemoScreen,
    ApiDemoScreenContent,
    ApiDemoScreenZone,
} from '@core/services/demo-screens/demo-screens.interfaces';
import { DemoScreensService } from '@core/services/demo-screens/demo-screens.service';

/** Shared Imports */
import { ButtonComponent } from '@shared';
import { SVG_ICONS } from '@shared/constants';
import { withLoading } from '@shared/utils';

/** Local Imports */
import { DEMO_SCREEN_MODAL_WIDTH } from '../../constants/demo-screen-setup.constants';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/** A zone of a demo screen placed on the preview, in percent of the screen. */
interface DemoPreviewZone {
    /** Zone id. */
    id: string;
    /** Zone name. */
    name: string;
    /** Left edge. */
    left: number;
    /** Top edge. */
    top: number;
    /** Width. */
    width: number;
    /** Height. */
    height: number;
    /** Stacking order. */
    order: number;
    /** Fill colour used while the zone has no picture. */
    color: string;
    /** Picture the zone shows, or null. */
    image: string | null;
}

/** Modal where a license with no content picks a demo screen and previews its zones and content. */
@Component({
    selector: 'app-demo-screen-setup-modal',
    standalone: true,
    imports: [ModalCloseComponent, ButtonComponent, Modal],
    templateUrl: './demo-screen-setup-modal.component.html',
    styleUrl: './demo-screen-setup-modal.component.scss',
})
export class DemoScreenSetupModalComponent {
    /** Clears up subscriptions when the modal is destroyed. */
    private destroyRef = inject(DestroyRef);

    /** Reads the demo screens and gives one to the license. */
    private demoScreensService = inject(DemoScreensService);

    /** Clears the license caches once the license has a demo screen. */
    private licensesService = inject(LicensesService);

    /** UUID of the license that gets the demo screen. */
    public licenseId = input.required<string>();

    /** Emits once the license has the chosen demo screen. */
    public applied = output<void>();

    /** Emits when the modal closes without applying. */
    public closed = output<void>();

    /** Sprite icon ids. */
    protected readonly icons: typeof SVG_ICONS = SVG_ICONS;

    /** Path to the icon sprite file. */
    protected readonly spritePath: string = 'assets/icons/icons-sprite.svg';

    /** Width handed to the pantry modal. */
    protected readonly modalWidth: string = DEMO_SCREEN_MODAL_WIDTH;

    /** Step the setup is on: 1 picks a demo screen, 2 previews it. */
    protected readonly step = signal<1 | 2>(1);

    /** Id of the picked demo screen. */
    protected readonly selectedId = signal<string | null>(null);

    /** Id of the zone picked in the preview, or null for all zones. */
    protected readonly selectedZoneId = signal<string | null>(null);

    /** Whether the demo screen is being given to the license. */
    protected readonly isSaving = signal<boolean>(false);

    /** Demo screens fetched from the API. */
    private readonly demoScreensResource = rxResource({
        stream: () => this.demoScreensService.getAll(),
    });

    /** Demo screens to pick from, empty until the first response. */
    protected readonly demoScreens = computed<ApiDemoScreen[]>(() =>
        this.demoScreensResource.hasValue() ? this.demoScreensResource.value() : [],
    );

    /** Whether the demo screens are still loading. */
    protected readonly isLoading = computed<boolean>(
        () => this.demoScreensResource.status() === 'loading',
    );

    /** The picked demo screen. */
    protected readonly selectedDemo = computed<ApiDemoScreen | null>(
        () => this.demoScreens().find((d) => d.demoScreenId === this.selectedId()) ?? null,
    );

    /** Zones the preview draws on top of the background, ready to position. */
    protected readonly previewZones = computed<DemoPreviewZone[]>(() =>
        (this.selectedDemo()?.zones ?? []).flatMap((zone: ApiDemoScreenZone, index: number) =>
            this.isBackground(zone)
                ? []
                : [
                      {
                          id: this.zoneIdOf(index),
                          name: zone.name,
                          left: zone.xPos / 19.2,
                          top: zone.yPos / 10.8,
                          width: zone.width / 19.2,
                          height: zone.height / 10.8,
                          order: zone.order,
                          color: zone.background,
                          image: zone.contents[0]?.thumbnailUrl ?? null,
                      },
                  ],
        ),
    );

    /** Background zone of the picked demo screen, or null when it has none. */
    protected readonly backgroundZone = computed<DemoPreviewZone | null>(() => {
        const zones = this.selectedDemo()?.zones ?? [];
        const index = zones.findIndex((zone: ApiDemoScreenZone) => this.isBackground(zone));
        if (index < 0) return null;
        const zone = zones[index];
        return {
            id: this.zoneIdOf(index),
            name: zone.name,
            left: 0,
            top: 0,
            width: 100,
            height: 100,
            order: zone.order,
            color: zone.background,
            image: zone.contents[0]?.thumbnailUrl ?? null,
        };
    });

    /**
     * Tells whether a zone is the background.
     *
     * @param zone - Zone to check.
     * @returns True for the background zone.
     */
    private isBackground(zone: ApiDemoScreenZone): boolean {
        return zone.name.trim().toLowerCase() === 'background';
    }

    /** Id of the background zone, or null when the demo screen has none. */
    protected readonly backgroundZoneId = computed<string | null>(
        () => this.backgroundZone()?.id ?? null,
    );

    /** Name of the picked zone, or null when all zones are shown. */
    protected readonly selectedZoneName = computed<string | null>(() => {
        const index = (this.selectedDemo()?.zones ?? []).findIndex(
            (_zone, i) => this.zoneIdOf(i) === this.selectedZoneId(),
        );
        return index < 0 ? null : (this.selectedDemo()?.zones[index].name ?? null);
    });

    /** Sample content of the picked zone, or of every zone when none is picked. */
    protected readonly previewContents = computed<ApiDemoScreenContent[]>(() => {
        const zones = this.selectedDemo()?.zones ?? [];
        const name = this.selectedZoneName();
        return (name ? zones.filter((zone) => zone.name === name) : zones).flatMap(
            (zone) => zone.contents,
        );
    });

    /**
     * Builds the id a zone has on the zone map.
     *
     * @param index - Position of the zone in the demo screen.
     * @returns The zone id.
     */
    private zoneIdOf(index: number): string {
        return `demo-zone-${index}`;
    }

    /**
     * Picks a demo screen.
     *
     * @param demoScreenId - Id of the demo screen.
     */
    protected onSelect(demoScreenId: string): void {
        this.selectedId.set(demoScreenId);
        this.selectedZoneId.set(null);
    }

    /**
     * Picks a zone in the preview, or clears it when it is already picked.
     *
     * @param zoneId - Id of the clicked zone.
     */
    protected onZoneSelect(zoneId: string): void {
        this.selectedZoneId.set(this.selectedZoneId() === zoneId ? null : zoneId);
    }

    /** Picks the background zone, or clears it when it is already picked. */
    protected onBackgroundToggle(): void {
        const id = this.backgroundZoneId();
        this.selectedZoneId.set(this.selectedZoneId() === id ? null : id);
    }

    /** Goes back to the demo screen list. */
    protected onBack(): void {
        this.step.set(1);
        this.selectedZoneId.set(null);
    }

    /** Goes to the preview, or gives the license the demo screen from the preview. */
    protected onProceed(): void {
        if (!this.selectedId()) return;

        if (this.step() === 1) {
            this.step.set(2);
            return;
        }

        this.demoScreensService
            .assignToLicense(this.licenseId(), { demoScreenId: this.selectedId() as string })
            .pipe(
                withLoading(this.isSaving),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.licensesService.clearCache(this.licenseId());
                    this.applied.emit();
                },
            });
    }

    /** Closes the modal without applying. */
    protected onClose(): void {
        this.closed.emit();
    }
}
