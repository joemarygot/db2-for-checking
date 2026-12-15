/** Angular Imports */
import {
    Component,
    computed,
    DestroyRef,
    effect,
    inject,
    OnInit,
    signal,
    untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

/** Third Party Imports */
import { FieldState, form, FormField } from '@angular/forms/signals';
import { Dropdown, DropdownConfig, DropdownOption } from '@ntv360/component-pantry';
import { catchError, of } from 'rxjs';

/** Core Imports */
import {
    ApiPlaylist,
    ApiScreenType,
    ApiTemplate,
    CreateHostStateService,
    CreateHostStepsService,
    DealerService,
    ScreensService,
    TemplatesService,
} from '@core';

/** Shared Imports */
import { InputFieldComponent } from '@shared';
import { SVG_ICONS } from '@shared/constants';
import { capitalizeFirst, withLoading } from '@shared/utils';

/** Local Imports */
import {
    ScreenTemplateOption,
    toPreviewZones,
} from '@features/hosts/constants/create-screen.constant';
import {
    DEMO_SCREEN_CATEGORIES,
    DemoScreenCategory,
} from '@features/hosts/constants/demo-screens.constant';
import { isSelectableScreenType } from '@features/screens/utils/screen-type.util';
import { TemplateCardComponent } from '../components/template-card/template-card.component';
import { screenFormSchema } from './screen-form.schema';

/** Playlists requested from the dealer's library when a demo assigns its zones. */
const DEMO_PLAYLISTS_LIMIT = 50;

/**
 * Step 2 sub-step 0 — Screen Details + Choose a template (combined page), and the
 * Choose Demo Screen page that replaces it.
 *
 * @description
 * A Signal Forms form bound to the shared screen draft: screen name, optional description
 * and screen type up top, followed by the template grid. Picking a template card writes
 * `templateId`/`templateName`/`totalZones` into the draft and seeds one blank
 * zone-playlist assignment per template zone for the Assign Playlist sub-step. The demo
 * picker applies a demo's template and playlists to the draft and skips Assign Playlist.
 *
 * @example
 * <app-screen-details />
 */
@Component({
    selector: 'app-screen-details',
    imports: [Dropdown, FormField, InputFieldComponent, TemplateCardComponent],
    templateUrl: './screen-details.component.html',
    styleUrl: './screen-details.component.scss',
})
export class ScreenDetailsComponent implements OnInit {
    /** Shared wizard draft store (the form's source of truth). */
    private state = inject(CreateHostStateService);

    /** Sidebar step engine — receives this sub-step's completed/error status. */
    private stepsService = inject(CreateHostStepsService);

    /** Templates API service (cached reads). */
    private templatesService = inject(TemplatesService);

    /** Screens API service — source of the Screen Type options. */
    private screensService = inject(ScreensService);

    /** Dealer API service — source of the playlists a demo assigns to its zones. */
    private dealerService = inject(DealerService);

    /** Destroy ref for subscription teardown. */
    private destroyRef = inject(DestroyRef);

    /** Shared SVG icon lookup + sprite path for inline icons. */
    protected icons = SVG_ICONS;
    protected spritePath = 'assets/icons/icons-sprite.svg';

    /** The Step 2 Signal Form, bound to the draft `screenDetails` signal. */
    protected screenForm = form(this.state.screenDetails, screenFormSchema);

    /** Layout templates rendered as selectable cards, fetched from the templates API. */
    protected templates = signal<ScreenTemplateOption[]>([]);

    /** Whether the Choose Demo Screen sub-step is active, which replaces the form. */
    protected isDemoPickerOpen = computed<boolean>(
        () => this.stepsService.createScreenSubStep() === 'choose-demo',
    );

    /** Demo categories listed in the picker. */
    protected demoCategories = DEMO_SCREEN_CATEGORIES;

    /** Search text typed above the demo categories. */
    protected demoSearch = signal<string>('');

    /** Id of the demo category being previewed, null until one is picked. */
    protected selectedDemoId = this.stepsService.selectedDemoId;

    /** Demo categories matching the search text. */
    protected visibleDemoCategories = computed<DemoScreenCategory[]>(() => {
        const term = this.demoSearch().trim().toLowerCase();
        return this.demoCategories.filter((demo) => !term || demo.name.toLowerCase().includes(term));
    });

    /** The demo category being previewed, if any. */
    protected selectedDemo = computed<DemoScreenCategory | null>(
        () => this.demoCategories.find((demo) => demo.id === this.selectedDemoId()) ?? null,
    );

    /** Whether Next was pressed on the demo picker without a category chosen. */
    protected showDemoError = signal<boolean>(false);

    /** Whether the template grid is showing its skeleton state. */
    protected isTemplatesLoading = signal<boolean>(true);

    /** Screen-type options for the dropdown, loaded from the screen-types API. */
    protected screenTypeOptions = signal<DropdownOption[]>([]);

    /** Whether the screen-type options are still loading. */
    protected isScreenTypesLoading = signal<boolean>(true);

    /** Stable config for the Screen Type dropdown. */
    protected readonly screenTypeConfig: Partial<DropdownConfig> = {
        placeholder: 'Select a screen type',
        fullWidth: true,
        size: 'md',
        minWidth: '0',
        maxWidth: 'none',
    };

    /**
     * Validation-tick value at mount — earlier blocks (e.g. on Step 1) must not
     * pre-redden this form on entry.
     */
    private readonly baselineTick = this.stepsService.validationTick();

    constructor() {
        /** Apply the demo confirmed on the Choose Demo Screen sub-step. */
        effect(() => {
            const id = this.stepsService.demoToApply();
            if (!id || this.isTemplatesLoading() || this.isScreenTypesLoading()) return;
            const demo = this.demoCategories.find((category) => category.id === id);
            this.stepsService.clearDemoToApply();
            if (demo) untracked(() => this.applyDemo(demo));
        });

        /** Mirror form validity into the sidebar stepper's `create-screen` status. */
        effect(() => {
            if (this.isDemoPickerOpen()) return;
            const state = this.screenForm();
            const valid = state.valid();
            this.stepsService.setStepCompleted('create-screen', valid);
            this.stepsService.setStepError('create-screen', !valid && state.touched());
        });

        /** Reveal all field errors when Next blocks on this sub-step. */
        effect(() => {
            const tick = this.stepsService.validationTick();
            if (tick <= this.baselineTick) return;
            if (this.isDemoPickerOpen()) {
                if (!this.selectedDemoId()) this.showDemoError.set(true);
                return;
            }
            this.screenForm().markAsTouched();
        });
    }

    public ngOnInit(): void {
        this.fetchTemplates();
        this.fetchScreenTypes();
    }

    /**
     * Loads the screen-type options from the screen-types API.
     *
     * @returns {void}
     */
    private fetchScreenTypes(): void {
        this.screensService
            .getScreenTypes()
            .pipe(
                withLoading(this.isScreenTypesLoading),
                catchError(() => of([] as ApiScreenType[])),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (types) =>
                    this.screenTypeOptions.set(
                        types
                            .filter((type) => isSelectableScreenType(type.name))
                            .map((type) => ({
                                label: capitalizeFirst(type.name),
                                value: type.name,
                            })),
                    ),
            });
    }

    /**
     * Fetches the template list from the templates API and maps it into
     * selectable card options.
     *
     * @returns {void}
     */
    private fetchTemplates(): void {
        this.templatesService
            .getAll()
            .pipe(
                withLoading(this.isTemplatesLoading),
                catchError(() => of([] as ApiTemplate[])),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((templates) => this.templates.set(this.mapTemplates(templates)));
    }

    /**
     * Maps raw API templates into the card options rendered by the grid.
     *
     * @param templates - The raw templates returned by the API.
     * @returns Card options with zone names and preview zones.
     */
    private mapTemplates(templates: ApiTemplate[]): ScreenTemplateOption[] {
        return templates.map((template) => {
            const zones = [...(template.zones ?? [])].sort((a, b) => a.order - b.order);
            return {
                id: template.templateId,
                name: template.name,
                zones,
                previewZones: toPreviewZones(zones),
            };
        });
    }

    /**
     * First validation message for a touched field, or `null`.
     *
     * @param field - The called field state (e.g. `screenForm.screenName()`).
     * @returns The error text to display, or `null` when hidden/valid.
     */
    protected fieldError(field: FieldState<unknown>): string | null {
        if (!field.touched() || field.valid()) return null;
        return field.errors()[0]?.message ?? 'This field is invalid';
    }

    /**
     * Writes the selected screen type into the form (the dropdown isn't a form-control),
     * and marks the field touched so its error clears/updates.
     *
     * @param value - The chosen option value, or `null` when cleared.
     * @returns {void}
     */
    protected onScreenTypeChange(value: string | number | null): void {
        this.screenForm.screenType().value.set(value != null ? String(value) : '');
        this.screenForm.screenType().markAsTouched();
    }

    /**
     * Applies a clicked template card to the draft (id/name/zones).
     *
     * @param template - The picked template option.
     * @returns {void}
     */
    protected selectTemplate(template: ScreenTemplateOption): void {
        this.state.selectTemplate(template.id, template.name, template.zones);
        this.screenForm.templateId().markAsTouched();
    }

    /**
     * Whether a template card is the current selection.
     *
     * @param template - The template card to test.
     * @returns `true` when selected.
     */
    protected isSelected(template: ScreenTemplateOption): boolean {
        return this.state.screenDetails().templateId === template.id;
    }

    /**
     * Finds the loaded template a demo category applies.
     *
     * @param demo - The demo category.
     * @returns The matching template, or null when none is loaded under that name.
     */
    protected demoTemplate(demo: DemoScreenCategory): ScreenTemplateOption | null {
        const name = demo.templateName.toLowerCase();
        return this.templates().find((template) => template.name.toLowerCase() === name) ?? null;
    }

    /**
     * Previews a demo category and remembers it for Next.
     *
     * @param id - The demo category id.
     * @returns {void}
     */
    protected pickDemo(id: string): void {
        this.showDemoError.set(false);
        this.stepsService.setSelectedDemoId(id);
    }

    /**
     * Opens the demo screen picker.
     *
     * @returns {void}
     */
    protected openDemoPicker(): void {
        this.showDemoError.set(false);
        this.stepsService.setCreateScreenSubStep('choose-demo');
    }

    /**
     * Closes the demo screen picker and goes back to the form.
     *
     * @returns {void}
     */
    protected closeDemoPicker(): void {
        this.stepsService.setCreateScreenSubStep('screen-details');
    }

    /**
     * Applies a demo to the draft: its template, a screen type when none is set, and one
     * dealer playlist per zone, then moves on to Set Installation Date.
     *
     * @remarks
     * When the dealer's playlists can't fill every zone the wizard opens Assign Playlist
     * instead, so the rest can be assigned by hand.
     *
     * @param demo - The demo category to apply.
     * @returns {void}
     */
    protected applyDemo(demo: DemoScreenCategory): void {
        const firstType = this.screenTypeOptions()[0];
        if (firstType && !this.screenForm.screenType().value()) {
            this.onScreenTypeChange(firstType.value as string | number | null);
        }
        const template = this.demoTemplate(demo) ?? this.templates()[0];
        if (!template) return;
        this.state.selectTemplate(template.id, template.name, template.zones);

        const dealerId = this.state.hostDetails().dealerId;
        if (!dealerId) {
            this.stepsService.setCreateScreenSubStep('assign-playlist');
            return;
        }

        this.dealerService
            .getDealerPlaylists(dealerId, { page: 1, limit: DEMO_PLAYLISTS_LIMIT })
            .pipe(
                catchError(() => of({ data: [] as ApiPlaylist[] })),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((response) => {
                const playlists = response.data ?? [];
                const offset = this.demoCategories.indexOf(demo);
                template.zones.forEach((zone, index) => {
                    const playlist = playlists[(index + offset) % (playlists.length || 1)];
                    if (playlist) {
                        this.state.assignZonePlaylist(
                            zone.name,
                            playlist.playlistId,
                            playlist.playlistName,
                        );
                    }
                });
                const complete =
                    playlists.length > 0 &&
                    this.state.screenDetails().zonePlaylists.every((zone) => !!zone.playlistId);
                if (!complete) {
                    this.stepsService.setCreateScreenSubStep('assign-playlist');
                    return;
                }
                this.stepsService.setStepCompleted('create-screen', true);
                this.stepsService.goNextStep();
            });
    }
}
