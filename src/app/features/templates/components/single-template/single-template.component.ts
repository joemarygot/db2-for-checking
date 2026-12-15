/** Angular Imports */
import { Component, computed, effect, inject, input, OnDestroy, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';

/** Third Party Imports */
import { Button, Skeleton, ToggleButton } from '@ntv360/component-pantry';

/** Core Imports */
import { ApiTemplate, TemplatesService } from '@core';
import { MainLayoutStore } from '@layouts/main-layout';
import { SVG_ICONS, SVG_SPRITE_PATH } from '@shared/constants';

/** Local Imports */
import {
    SINGLE_TEMPLATE_LABELS,
    SINGLE_TEMPLATE_LOADING_BREADCRUMB,
    SINGLE_TEMPLATE_ZONE_GROUPS,
    SINGLE_TEMPLATE_ZONE_SKELETONS,
    TEMPLATE_DEFAULT_CANVAS_BACKGROUND,
    TEMPLATE_DEFAULT_CANVAS_HEIGHT,
    TEMPLATE_DEFAULT_CANVAS_WIDTH,
    TEMPLATE_DUMMY_DEALERS,
    TEMPLATE_ZONE_DEFAULT_BACKGROUND,
} from '../../constants/templates.constants';
import {
    DealerPickerOption,
    HiddenDealer,
    SingleTemplateLabels,
    UISingleTemplate,
    UITemplateZone,
    ZoneSettingGroup,
} from '../../interfaces/templates.interfaces';
import { ASPECT_PRESETS } from '../template-editor/template-editor.constants';
import { AspectPresetOption } from '../template-editor/template-editor.interfaces';
import { parseTemplateMetadata } from '../template-editor/template-editor.utils';

@Component({
    selector: 'app-single-template',
    standalone: true,
    imports: [Button, Skeleton, ToggleButton],
    templateUrl: './single-template.component.html',
    styleUrl: './single-template.component.scss',
})
export class SingleTemplateComponent implements OnDestroy {
    /** Templates API service. */
    private templatesService = inject(TemplatesService);

    /** Template id, bound from the `:id` route param. */
    public id = input<string>();

    /** The template, mapped for the page. */
    private templateResource = rxResource({
        params: () => this.id(),
        stream: ({ params: id }) =>
            this.templatesService.getById(id).pipe(map((template) => this.toUITemplate(template))),
    });

    /** Page copy */
    public labels: SingleTemplateLabels = SINGLE_TEMPLATE_LABELS;

    /** Shared SVG icon ids */
    public icons: typeof SVG_ICONS = SVG_ICONS;

    /** Path to the shared SVG sprite */
    public spritePath: string = SVG_SPRITE_PATH;

    /** Zone list placeholders. */
    public zoneSkeletons: number[] = SINGLE_TEMPLATE_ZONE_SKELETONS;

    /** Dimension and position groups in the zone settings */
    public zoneGroups: ZoneSettingGroup[] = SINGLE_TEMPLATE_ZONE_GROUPS;

    /** 16:9 and 9:16 resolution presets. */
    public aspectPresets: AspectPresetOption[] = ASPECT_PRESETS;

    /** The loaded template, or null. */
    public template = computed<UISingleTemplate | null>(() =>
        this.templateResource.hasValue() ? this.templateResource.value() : null,
    );

    /** Whether the template is loading. */
    public isLoading = computed<boolean>(() => this.templateResource.isLoading());

    /** Whether the template request failed. */
    public hasError = computed<boolean>(() => this.templateResource.status() === 'error');

    /** Zones in stacking order. */
    public zones = computed<UITemplateZone[]>(() => this.template()?.zones ?? []);

    /** Zones front-most first, as the layer list shows them */
    public layers = computed<UITemplateZone[]>(() => [...this.zones()].reverse());

    /** Canvas width over height */
    public canvasRatio = computed<number>(() => {
        const template = this.template();
        return template
            ? template.canvasWidth / template.canvasHeight
            : TEMPLATE_DEFAULT_CANVAS_WIDTH / TEMPLATE_DEFAULT_CANVAS_HEIGHT;
    });

    /** Label of the preset matching the canvas ratio, or null for a custom ratio. */
    public activeAspect = computed<string | null>(() => {
        const template = this.template();
        if (!template) return null;
        const match = this.aspectPresets.find(
            (preset) =>
                template.canvasWidth * preset.size.height ===
                template.canvasHeight * preset.size.width,
        );
        return match?.label ?? null;
    });

    /** Id of the clicked zone. */
    public selectedZoneId = signal<string | null>(null);

    /** The clicked zone, or null. */
    public selectedZone = computed<UITemplateZone | null>(
        () => this.zones().find((zone) => zone.id === this.selectedZoneId()) ?? null,
    );

    /** Search term of the dealer list. */
    public dealerSearch = signal<string>('');

    /** Whether the dealer list under the search is open. */
    public isPickerOpen = signal<boolean>(false);

    /** Dealer ids the template is hidden from (local only until the API is ready) */
    public hiddenDealerIds = signal<string[]>([]);

    /** Dealers matching the search, each flagged when the template is hidden from it. */
    public dealerOptions = computed<DealerPickerOption[]>(() => {
        const term = this.dealerSearch().trim().toLowerCase();
        const hiddenIds = this.hiddenDealerIds();
        return TEMPLATE_DUMMY_DEALERS.filter((dealer) =>
            dealer.label.toLowerCase().includes(term),
        ).map((dealer) => ({
            id: String(dealer.value),
            name: dealer.label,
            isOn: hiddenIds.includes(String(dealer.value)),
        }));
    });

    /** Dealers the template is hidden from, in the order they were picked. */
    public hiddenDealers = computed<HiddenDealer[]>(() =>
        this.hiddenDealerIds().map((id) => ({
            id,
            name: TEMPLATE_DUMMY_DEALERS.find((dealer) => dealer.value === id)?.label ?? id,
        })),
    );

    /** Names of the dealers the template is hidden from */
    public hiddenDealerNames = computed<string[]>(() =>
        this.hiddenDealerIds().map(
            (id) => TEMPLATE_DUMMY_DEALERS.find((dealer) => dealer.value === id)?.label ?? id,
        ),
    );

    constructor() {
        MainLayoutStore.setBreadcrumb(SINGLE_TEMPLATE_LOADING_BREADCRUMB);
        effect(() => {
            const template = this.template();
            if (template) MainLayoutStore.setBreadcrumb(template.name);
            else if (this.hasError()) MainLayoutStore.setBreadcrumb(this.id() ?? '');
        });
    }

    /** Clears the breadcrumb. */
    public ngOnDestroy(): void {
        MainLayoutStore.clearBreadcrumb();
    }

    /**
     * Shows a zone's settings, or hides them when the shown zone is clicked again.
     *
     * @param zoneId - The clicked zone's id.
     */
    public onZoneClick(zoneId: string): void {
        this.selectedZoneId.update((current) => (current === zoneId ? null : zoneId));
    }

    /**
     * Filters the dealer list by the typed search and opens it.
     *
     * @param event - Input event of the search box.
     */
    public onDealerSearch(event: Event): void {
        this.dealerSearch.set((event.target as HTMLInputElement).value);
        this.isPickerOpen.set(true);
    }

    /** Opens the dealer list when the search gets focus. */
    public onDealerSearchFocus(): void {
        this.isPickerOpen.set(true);
    }

    /** Closes the dealer list. */
    public closePicker(): void {
        this.isPickerOpen.set(false);
    }

    /**
     * Hides the template from a dealer, or shows it to the dealer again.
     *
     * @param dealerId - The dealer's id.
     */
    public toggleDealer(dealerId: string): void {
        this.hiddenDealerIds.update((ids) =>
            ids.includes(dealerId) ? ids.filter((id) => id !== dealerId) : [...ids, dealerId],
        );
    }

    /** Shows the template to every dealer again. */
    public clearDealers(): void {
        this.hiddenDealerIds.set([]);
    }

    /**
     * Maps a raw template to the page's view of it, sizing the canvas from metadata when set.
     *
     * @param template - The raw template.
     * @returns The template with its zones sorted and resolved to canvas percentages.
     */
    private toUITemplate(template: ApiTemplate): UISingleTemplate {
        const meta = parseTemplateMetadata(template.metadata);
        const zones = [...(template.zones ?? [])].sort((a, b) => a.order - b.order);
        const metaWidth = Number(meta['width']);
        const metaHeight = Number(meta['height']);
        const canvasWidth =
            metaWidth > 0
                ? metaWidth
                : Math.max(
                      TEMPLATE_DEFAULT_CANVAS_WIDTH,
                      ...zones.map((zone) => zone.xPos + zone.width),
                  );
        const canvasHeight =
            metaHeight > 0
                ? metaHeight
                : Math.max(
                      TEMPLATE_DEFAULT_CANVAS_HEIGHT,
                      ...zones.map((zone) => zone.yPos + zone.height),
                  );
        const description = template.description || meta['description'];
        const backgroundColor = meta['backgroundColor'];

        return {
            id: template.templateId,
            name: template.name,
            description: typeof description === 'string' && description ? description : '—',
            canvasWidth,
            canvasHeight,
            backgroundColor:
                typeof backgroundColor === 'string' && backgroundColor
                    ? backgroundColor
                    : TEMPLATE_DEFAULT_CANVAS_BACKGROUND,
            zones: zones.map((zone) => ({
                id: zone.templateZoneId,
                name: zone.name,
                background: zone.background || TEMPLATE_ZONE_DEFAULT_BACKGROUND,
                isMainZone: zone.isMainZone,
                xPos: zone.xPos,
                yPos: zone.yPos,
                width: zone.width,
                height: zone.height,
                order: zone.order,
                left: (zone.xPos / canvasWidth) * 100,
                top: (zone.yPos / canvasHeight) * 100,
                widthPercent: (zone.width / canvasWidth) * 100,
                heightPercent: (zone.height / canvasHeight) * 100,
            })),
        };
    }
}
