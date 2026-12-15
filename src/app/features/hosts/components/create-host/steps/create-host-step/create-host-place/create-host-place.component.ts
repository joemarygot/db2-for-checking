/** Angular Imports */
import {
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    HostListener,
    inject,
    signal,
    untracked,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { map, of } from 'rxjs';

/** Third Party Imports */
import { FieldState, form, FormField } from '@angular/forms/signals';
import {
    Autocomplete,
    AutocompleteChangeEvent,
    AutocompleteConfig,
    AutocompleteOption,
    Button,
    Input,
    Modal,
    Toast,
} from '@ntv360/component-pantry';

/** Core Imports */
import {
    AuthService,
    BusinessCategoriesService,
    CityService,
    CreateHostLicensesService,
    CreateHostStateService,
    CreateHostStepsService,
    HostDetails,
} from '@core';
import { ApiBusinessCategory } from '@core/services/business-categories/business-categories.interfaces';

/** Shared Imports */
import {
    AsyncAutocompleteComponent,
    AsyncAutocompleteFetcher,
    AsyncAutocompleteResolver,
    ClientTypeName,
    InputFieldComponent,
} from '@shared';
import { SVG_ICONS } from '@shared/constants';
import { Logger } from '@shared/utils';

/** Local Imports */
import { BusinessHoursComponent } from '../components/business-hours/business-hours.component';
import { DEFAULT_TIMEZONE, findUsState } from '../utils/us-states.util';
import { hostFormSchema } from './host-form.schema';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/** Shared character limit for the counter-bearing text fields. */
const MAX_TEXT_LENGTH = 100;

/** Exact digit count required of the contact number (mirrors the form schema). */
const CONTACT_NUMBER_LENGTH = 10;

/** Minimum spinner time on the Generate button before the success toast (ms). */
const GENERATE_MIN_LOADING_MS = 2000;

/** Distance (px) from the license panel's bottom that triggers the next license page. */
const LICENSE_SCROLL_THRESHOLD = 48;

/**
 * Step 1 sub-step 1 — the manual host-details form.
 *
 * @description
 * A Signal Forms (`@angular/forms/signals`) form bound directly to the shared
 * {@link CreateHostStateService} draft. The {@link hostFormSchema} encodes every
 * Phase 6 validation rule; field errors surface once a control is touched, and an
 * effect mirrors overall validity into the sidebar stepper's `create-host` status.
 *
 * @example
 * <app-create-host-place />
 */
@Component({
    selector: 'app-create-host-place',
    imports: [ModalCloseComponent, 
        AsyncAutocompleteComponent,
        Autocomplete,
        BusinessHoursComponent,
        Button,
        FormField,
        FormsModule,
        Input,
        InputFieldComponent,
        Modal,
        Toast,
    ],
    templateUrl: './create-host-place.component.html',
    styleUrl: './create-host-place.component.scss',
})
export class CreateHostPlaceComponent {
    /** Button looks shared by the modal footers. */
    public modalButtons = MODAL_BUTTONS;

    /** Shared host-details draft store (the form's source of truth). */
    private state = inject(CreateHostStateService);

    /** Sidebar step engine — receives this step's completed/error status. */
    private stepsService = inject(CreateHostStepsService);

    /** City/state dataset service backing the City autocomplete. */
    private cityService = inject(CityService);

    /** Business-categories service backing the Category autocomplete. */
    private businessCategoriesService = inject(BusinessCategoriesService);

    /** Pager feeding the license panel's infinite scroll. */
    private licensePager = inject(CreateHostLicensesService);

    /** Teardown handle for the Generate loading timer. */
    private destroyRef = inject(DestroyRef);

    /** Pending Generate loading timer, cleared on destroy. */
    private generateTimer: ReturnType<typeof setTimeout> | null = null;

    /** Whether the Generate button is in its loading (spinner) state. */
    protected isGenerating = signal<boolean>(false);

    /** Whether the success toast is visible after a generate. */
    protected showSuccessToast = signal<boolean>(false);

    /** Whether the required-fields error toast is visible (shown after a blocked Next). */
    protected showRequiredToast = signal<boolean>(false);

    /** Shared max length for counter-bearing fields. */
    protected readonly maxTextLength = MAX_TEXT_LENGTH;

    /** Digit cap for the contact number field. */
    protected readonly contactNumberLength = CONTACT_NUMBER_LENGTH;

    /**
     * The Step 1 Signal Form, bound to the draft `hostDetails` signal.
     *
     * @remarks
     * Mutating any bound control updates the draft in place; the schema re-runs on
     * every change so {@link CreateHostPlaceComponent.fieldError} reflects live state.
     */
    protected hostForm = form(this.state.hostDetails, hostFormSchema);

    /** Every business category loaded from the API (general categories and their children). */
    private categories = signal<ApiBusinessCategory[]>([]);

    /** Currently chosen category name. */
    private selectedCategory = computed<string>(() => this.state.hostDetails().category ?? '');

    /** Current state text. */
    private selectedState = computed<string>(() => this.state.hostDetails().state ?? '');

    /** Current address text. */
    private addressValue = computed<string>(() => this.state.hostDetails().address ?? '');

    /** Currently chosen general category name. */
    protected selectedGeneralCategory = computed<string>(
        () => this.state.hostDetails().generalCategory ?? '',
    );


    /** General (top-level) category options. */
    protected generalCategoryOptions = computed<AutocompleteOption[]>(() =>
        this.categories()
            .filter((category) => !category.parentCategoryId)
            .map((category) => ({ label: category.categoryName, value: category.categoryName })),
    );

    /** Category options that belong to the chosen general category. */
    protected categoryOptions = computed<AutocompleteOption[]>(() => {
        const general = this.selectedGeneralCategory();
        if (!general) return [];
        return this.categories()
            .filter((category) => category.parentCategoryName === general)
            .map((category) => ({ label: category.categoryName, value: category.categoryName }));
    });

    /** Autocomplete config for the General Category field. */
    protected readonly generalCategoryConfig: Partial<AutocompleteConfig> = {
        placeholder: 'Select a general category',
        searchable: false,
        clearable: false,
        maxDisplayItems: 10000,
    };

    /** Autocomplete config for the Category field; its placeholder asks for a general category first. */
    protected categoryConfig = computed<Partial<AutocompleteConfig>>(() => ({
        placeholder: this.selectedGeneralCategory()
            ? 'Select a category'
            : 'Select a general category first',
        searchable: false,
        clearable: false,
        maxDisplayItems: 10000,
    }));

    /** Region last filled from the state, so a manual region edit is never overwritten. */
    private autoRegion = '';

    /** Timezone last filled from the state, so the search's coordinate timezone is kept. */
    private autoTimezone = '';

    /**
     * Fetches a page of city options for the async autocomplete — searched by name when a
     * term is present, else the default paged list.
     */
    protected fetchCities: AsyncAutocompleteFetcher = ({ page, limit, search }) =>
        this.cityService.getCitiesPage(page, limit, search).pipe(
            map(({ cities, hasNextPage }) => ({
                options: this.toCityOptions(cities),
                hasNextPage,
            })),
        );

    /**
     * Recovers a selected city's option (e.g. restored from a draft). Prefers the saved
     * `cityFullName` for an instant `City, State` label; falls back to a dataset lookup.
     */
    protected resolveCity: AsyncAutocompleteResolver = (city) => {
        const fullName = this.state.hostDetails().cityFullName?.trim();
        if (fullName) return of({ label: fullName, value: city });

        return this.cityService
            .findCityByNameAndState(city, this.state.hostDetails().state?.trim() ?? '')
            .pipe(
                map((match) => {
                    if (!match) return null;
                    const label = match.state ? `${match.city}, ${match.state}` : match.city;
                    return { label, value: match.city };
                }),
            );
    };

    /** Maps a city option's label (`City, State`) to its dataset id, for id-based lookups. */
    private cityIdByLabel = new Map<string, number>();

    /** Stable autocomplete config for the City field. */
    protected readonly cityConfig: Partial<AutocompleteConfig> = {
        placeholder: 'Select a city',
        searchable: true,
        clearable: true,
        // Default caps at 10; lift it so every paged/infinite-scrolled city renders.
        maxDisplayItems: 10000,
    };

    /** Shared SVG icon lookup + sprite path for inline icons. */
    protected icons = SVG_ICONS;
    protected spritePath = 'assets/icons/icons-sprite.svg';

    /** Generated license slots. */
    protected licenses = computed(() => this.state.hostDetails().numberOfLicense);

    /**
     * License field error from the schema; the license is optional, so none is raised for an
     * empty selection.
     */
    protected licenseError = computed<string | null>(() => {
        return this.fieldError(this.hostForm.numberOfLicense());
    });

    /** Whether the generated-license selection panel is open. */
    protected showLicensePanel = signal(false);

    /** Reference to the license selector wrapper, used to detect outside clicks. */
    protected licenseSelectRef = viewChild<ElementRef<HTMLElement>>('licenseSelectRef');

    /** Set of checked license ids in the selection panel (wizard-scoped so it survives steps). */
    protected selectedLicenseIds = this.state.selectedLicenseIds;

    /**
     * Whether the dealer has more licenses to page in — renders the panel's trailing
     * loader row, which doubles as the scroll sentinel for the next page.
     */
    protected hasMoreLicenses = this.licensePager.hasNextPage;

    /** Signed-in user, whose role decides whether licenses can be generated here */
    private authService = inject(AuthService);

    /** Whether the signed-in user is a Dealer, limited to licenses an Admin assigned them */
    protected isDealerUser = computed<boolean>(
        () => this.authService.user()?.data.clientTypeName === ClientTypeName.DEALER,
    );

    /** Whether a Dealer has no assigned licenses to pick from once loading settles */
    protected hasNoDealerLicenses = computed<boolean>(
        () => this.isDealerUser() && !this.licensePager.isLoading() && !this.licenses().length,
    );

    /** Whether the Generate Licenses modal is open. */
    protected showGenerateModal = signal(false);

    /** License count entered in the Generate Licenses modal (1–50). */
    protected generateCount = signal<number | null>(null);

    /** Lower/upper bounds for the modal's license-count input. */
    protected readonly minLicenses = 1;
    protected readonly maxLicenses = 50;

    /** True when the modal's count is a whole number within the allowed range. */
    protected isGenerateCountValid = computed<boolean>(() => {
        const count = this.generateCount();
        if (count === null || !Number.isInteger(count)) return false;
        return count >= this.minLicenses && count <= this.maxLicenses;
    });

    /** True while the modal's Generate button cannot be actioned. */
    protected isGenerateDisabled = computed<boolean>(
        () => !this.isGenerateCountValid() || this.isGenerating(),
    );

    /**
     * Validation-tick value at mount — a blocked Next on the prior search sub-step may
     * have already bumped it. Only ticks *after* this baseline should touch this form.
     */
    private readonly baselineTick = this.stepsService.validationTick();

    /** Last validation tick already handled for the summary toast (avoids re-popping on edits). */
    private lastToastTick = this.baselineTick;

    constructor() {
        /**
         * Reflect overall form validity into the sidebar stepper so the `create-host`
         * step shows accent when complete and red once touched while still invalid.
         */
        effect(() => {
            const state = this.hostForm();
            // At least one license must be *selected* (checked), not merely generated.
            const valid = state.valid();
            this.stepsService.setStepCompleted('create-host', valid);
            this.stepsService.setStepError('create-host', !valid && state.touched());
        });

        /**
         * Reveal all field errors when the orchestrator blocks Next on *this* step.
         * `markAsTouched()` cascades to every descendant by default.
         */
        effect(() => {
            // Ignore the baseline (and earlier) tick so a blocked Next on the search
            // sub-step doesn't pre-redden this form on entry.
            const tick = this.stepsService.validationTick();
            if (tick <= this.baselineTick) return;
            this.hostForm().markAsTouched();

            // Pop the summary toast once per *new* block — not on every field edit
            // (this effect also re-runs when the form value changes).
            if (tick === this.lastToastTick) return;
            this.lastToastTick = tick;
            if (!this.hostForm().valid()) this.showRequiredToast.set(true);
        });

        /**
         * Surface the address's US/Canada validation error the moment it resolves, rather
         * than waiting for a blur or blocked Next — the field is commonly prefilled from
         * the search sub-step, which the user never manually touches.
         */
        effect(() => {
            const address = this.hostForm.address();
            if (address.touched()) return;
            if (address.errors().some((error) => error.kind === 'address')) {
                address.markAsTouched();
            }
        });

        /**
         * Fills the General Category from the Category's parent when a Category arrives
         * without one (e.g. auto-filled from the place search).
         */
        effect(() => {
            const category = this.selectedCategory();
            const generalCategory = this.selectedGeneralCategory();
            const parent = this.categories().find(
                (entry) => entry.categoryName === category,
            )?.parentCategoryName;
            if (!category || generalCategory || !parent) return;
            untracked(() => this.state.patchHostDetails({ generalCategory: parent }));
        });

        /**
         * Fills Region and Timezone when the State changes to a known US state. A region or
         * timezone the user (or the place search) already set is kept.
         */
        effect(() => {
            const stateName = this.selectedState();
            untracked(() => this.autofillFromState(stateName));
        });

        /** Derives the postal code from the address so no extra input is needed. */
        effect(() => {
            const postalCode = this.extractPostalCode(this.addressValue());
            if (!postalCode) return;
            untracked(() => {
                if (this.state.hostDetails().postalCode === postalCode) return;
                this.state.patchHostDetails({ postalCode });
            });
        });

        this.destroyRef.onDestroy(() => {
            if (this.generateTimer !== null) clearTimeout(this.generateTimer);
        });

        this.seedDefaultHours();
        this.loadCategories();
    }

    /**
     * Opens every day 09:00-17:00 for a manually entered host whose hours are still the
     * untouched all-closed defaults, so the form starts with a usable schedule.
     *
     * @returns {void}
     */
    private seedDefaultHours(): void {
        if (this.state.searchHostPlace()) return;
        const { businessHours } = this.state.hostDetails();
        const pristine = businessHours.every(
            (day) =>
                !day.enabled &&
                !day.is24Hours &&
                day.periods.length === 1 &&
                day.periods[0].open === '09:00' &&
                day.periods[0].close === '17:00',
        );
        if (!pristine) return;
        this.state.setBusinessHours(businessHours.map((day) => ({ ...day, enabled: true })));
    }

    /**
     * Loads every business category so the General Category and Category lists can be built.
     *
     * @returns {void}
     */
    private loadCategories(): void {
        this.businessCategoriesService
            .getAll({ sortBy: 'categoryName', sortOrder: 'asc', limit: 10000 })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (categories) => this.categories.set(categories),
                error: (error: unknown) => {
                    Logger.error('CreateHostPlaceComponent', 'Failed to load categories:', error);
                },
            });
    }

    /**
     * Fills Region and Timezone for a known state, never overwriting a manual edit.
     *
     * @param stateName - The state as typed or auto-filled.
     * @returns {void}
     */
    private autofillFromState(stateName: string): void {
        const details = this.state.hostDetails();
        const info = findUsState(stateName);
        const patch: Partial<HostDetails> = {};

        if (info) {
            if (!details.region || details.region === this.autoRegion) {
                patch.region = info.region;
            }
            if (!details.timezone || details.timezone === this.autoTimezone) {
                patch.timezone = info.timezone;
            }
            this.autoRegion = info.region;
            this.autoTimezone = info.timezone;
        } else if (!details.timezone) {
            patch.timezone = DEFAULT_TIMEZONE;
            this.autoTimezone = DEFAULT_TIMEZONE;
        }

        const changed =
            (patch.region !== undefined && patch.region !== details.region) ||
            (patch.timezone !== undefined && patch.timezone !== details.timezone);
        if (changed) this.state.patchHostDetails(patch);
    }

    /**
     * Pulls a US ZIP or Canadian postal code out of a free-text address.
     *
     * @param address - The address text.
     * @returns The postal code, or an empty string when none is present.
     */
    private extractPostalCode(address: string): string {
        const text = String(address ?? '');
        const us = /\b\d{5}(?:-\d{4})?\b/.exec(text);
        if (us) return us[0];
        const canada = /\b[A-Za-z]\d[A-Za-z][ -]?\d[A-Za-z]\d\b/.exec(text);
        return canada ? canada[0].toUpperCase() : '';
    }

    /**
     * Sets the General Category and clears the Category when it no longer belongs to it.
     *
     * @param event - The autocomplete selection change (its `value` is the name).
     * @returns {void}
     */
    protected onGeneralCategorySelected(event: AutocompleteChangeEvent): void {
        const generalCategory = event.value ? String(event.value) : '';
        const category = this.state.hostDetails().category;
        const stillValid = this.categories().some(
            (entry) =>
                entry.categoryName === category && entry.parentCategoryName === generalCategory,
        );
        this.state.patchHostDetails({
            generalCategory,
            ...(stillValid ? {} : { category: '' }),
        });
    }

    /**
     * Maps raw cities to autocomplete options (`City, State` label, city-name value),
     * recording each option's label → dataset id for id-based lookups on selection.
     *
     * @param cities - The page's cities (each with its dataset id).
     * @returns The mapped autocomplete options.
     */
    private toCityOptions(
        cities: { id: number; city: string; state?: string }[],
    ): AutocompleteOption[] {
        const options: AutocompleteOption[] = [];
        for (const { id, city, state } of cities) {
            if (!city) continue;
            const label = state ? `${city}, ${state}` : city;
            this.cityIdByLabel.set(label, id);
            options.push({ label, value: city });
        }
        return options;
    }

    /**
     * Auto-fills State (as its abbreviation) and Region from the selected city's
     * dataset record; State and Region stay editable, so clearing the city keeps them.
     *
     * @param event - The autocomplete selection change (its `value` is the city name;
     * its `option.label` — `City, State` — disambiguates same-named cities).
     * @returns {void}
     */
    protected onCitySelected(event: AutocompleteChangeEvent): void {
        const city = event.value ? String(event.value) : '';
        if (!city) {
            this.state.patchHostDetails({ cityFullName: '' });
            return;
        }

        const option = Array.isArray(event.option) ? event.option[0] : event.option;
        // The option label is the `City, State` display form — persist it for immediate reuse.
        this.state.patchHostDetails({ cityFullName: option?.label ?? city });

        const cityId = option ? this.cityIdByLabel.get(option.label) : undefined;
        if (cityId === undefined) return;

        this.cityService
            .getCityById(cityId)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (cityRecord) => {
                    this.state.patchHostDetails({
                        state: cityRecord.abbreviation || cityRecord.state,
                        region: cityRecord.region,
                    });
                },
                error: (error: unknown) => {
                    Logger.error(
                        'CreateHostPlaceComponent',
                        'Failed to load selected city:',
                        error,
                    );
                },
            });
    }

    /**
     * First validation message for a touched field, or `null`.
     *
     * @param field - The called field state (e.g. `hostForm.businessName()`).
     * @returns The error text to display, or `null` when hidden/valid.
     */
    protected fieldError(field: FieldState<unknown>): string | null {
        if (!field.touched() || field.valid()) return null;
        return field.errors()[0]?.message ?? 'This field is invalid';
    }

    /**
     * Toggles the generated-license selection panel.
     *
     * @returns {void}
     */
    protected toggleLicensePanel(): void {
        this.showLicensePanel.update((open) => !open);
    }

    /**
     * Closes the generated-license selection panel.
     *
     * @returns {void}
     */
    protected closeLicensePanel(): void {
        this.showLicensePanel.set(false);
    }

    /**
     * Closes the license selection panel when clicking outside its container.
     *
     * @param event - The document mouse event.
     * @returns {void}
     */
    @HostListener('document:click', ['$event'])
    protected onDocumentClick(event: MouseEvent): void {
        if (!this.showLicensePanel()) {
            return;
        }

        const container = this.licenseSelectRef()?.nativeElement;
        if (container && !container.contains(event.target as Node)) {
            this.showLicensePanel.set(false);
        }
    }

    /**
     * Loads the next page of the dealer's licenses once the panel is scrolled near its bottom.
     *
     * @param event - The panel's scroll event.
     * @returns {void}
     */
    protected onLicensePanelScroll(event: Event): void {
        const panel = event.target as HTMLElement;
        if (panel.scrollTop + panel.clientHeight >= panel.scrollHeight - LICENSE_SCROLL_THRESHOLD) {
            this.licensePager.loadMore();
        }
    }

    /**
     * Whether a license is checked in the selection panel.
     *
     * @param licenseId - The license id to test.
     * @returns `true` when selected.
     */
    protected isLicenseSelected(licenseId: string): boolean {
        return this.selectedLicenseIds().has(licenseId);
    }

    /**
     * Toggles a license's checked state in the selection panel.
     *
     * @param licenseId - The license id to toggle.
     * @returns {void}
     */
    protected toggleLicenseSelected(licenseId: string): void {
        this.selectedLicenseIds.update((set) => {
            const next = new Set(set);
            if (next.has(licenseId)) {
                next.delete(licenseId);
            } else {
                next.add(licenseId);
            }
            return next;
        });
    }

    /**
     * Removes a generated license slot and drops it from the selection set.
     *
     * @param licenseId - The license id to remove.
     * @returns {void}
     */
    protected removeLicense(licenseId: string): void {
        // Only wizard-generated slots are removable; dealer's existing licenses are not.
        const license = this.licenses().find((entry) => entry.licenseId === licenseId);
        if (!license?.isGenerated) return;

        this.state.removeLicense(licenseId);
        this.selectedLicenseIds.update((set) => {
            const next = new Set(set);
            next.delete(licenseId);
            return next;
        });
        this.hostForm.numberOfLicense().markAsTouched();
    }

    /**
     * Opens the Generate Licenses modal with the count preset to one license.
     *
     * @returns {void}
     */
    protected generateLicenses(): void {
        this.generateCount.set(1);
        this.showGenerateModal.set(true);
    }

    /**
     * Updates the modal's license count from the number input.
     *
     * @param value - Raw input value; parsed to a number, or `null` when empty.
     * @returns {void}
     */
    protected onGenerateCountChange(value: string): void {
        this.generateCount.set(value ? Number(value) : null);
    }

    /**
     * Confirms the modal: creates the license slots for the entered count and closes.
     *
     * @returns {void}
     */
    protected confirmGenerate(): void {
        const count = this.generateCount();
        if (!this.isGenerateCountValid() || count === null || this.isGenerating()) return;

        // Spin the Generate button for a minimum window, then add the slots + toast.
        this.isGenerating.set(true);
        this.generateTimer = setTimeout(() => {
            this.generateTimer = null;
            this.state.addLicenses(count);
            this.hostForm.numberOfLicense().markAsTouched();
            this.isGenerating.set(false);
            this.closeGenerateModal();
            this.showLicensePanel.set(true);
            this.showSuccessToast.set(true);
        }, GENERATE_MIN_LOADING_MS);
    }

    /**
     * Closes the Generate Licenses modal and clears its input.
     *
     * @returns {void}
     */
    protected closeGenerateModal(): void {
        // Lock the modal shut while a generate is in flight.
        if (this.isGenerating()) return;
        this.showGenerateModal.set(false);
        this.generateCount.set(null);
    }
}
