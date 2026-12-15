/** Angular Imports */
import { Component, DestroyRef, inject, input, OnInit, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { FieldTree, FormField } from '@angular/forms/signals';

/** Third Party Imports */
import {
    AutocompleteChangeEvent,
    AutocompleteConfig,
    Card,
    Dropdown,
    DropdownConfig,
    DropdownOption,
    ScreenTemplateDefinition,
    Skeleton,
    TemplatePicker,
    ToggleButton,
} from '@ntv360/component-pantry';
import { catchError, map, of, timeout } from 'rxjs';

/** Core Imports */
import { ApiScreenType, ApiTemplate, DealerService, ScreensService, TemplatesService } from '@core';

/** Shared Imports */
import { ConfirmationModalComponent, InputFieldComponent } from '@shared';
import {
    AsyncAutocompleteComponent,
    AsyncAutocompleteFetcher,
    AsyncAutocompleteResolver,
} from '@shared/components';
import { capitalizeFirst, withLoading } from '@shared/utils';

/** Local Imports */
import {
    CREATE_SCREEN_DEALER_CONFIG,
    CREATE_SCREEN_DEALER_PAGE_SIZE,
    CREATE_SCREEN_DEALER_SEARCH_FIELDS,
    CREATE_SCREEN_DEMO_MODAL_MESSAGE,
    CREATE_SCREEN_DEMO_MODAL_TITLE,
    CREATE_SCREEN_TEMPLATE_LIMIT,
    CREATE_SCREEN_TEXT_FIELDS,
    CREATE_SCREEN_TYPE_CONFIG,
    CREATE_SCREEN_DEALER_PAGE_TIMEOUT_MS as DEALER_PAGE_TIMEOUT_MS,
} from '@features/screens/constants/create-screen.constants';
import { CreateScreenSetup, CreateScreenTextField } from '@features/screens/interfaces';
import {
    filterAllowedTemplates,
    toScreenTemplateDefinition,
} from '@features/screens/utils/screen-template.util';
import { isSelectableScreenType } from '@features/screens/utils/screen-type.util';

/**
 * Create Screen step 1 — Screen Details and the template picker.
 *
 * @remarks
 * Stateless over its form: the draft and its Signal Form belong to the Create Screen page, so
 * the entered values survive moving between steps. Template cards come from the pantry's
 * `ntv-template-picker`.
 */
@Component({
    selector: 'app-create-screen-setup',
    standalone: true,
    imports: [
        AsyncAutocompleteComponent,
        Card,
        ConfirmationModalComponent,
        Dropdown,
        FormField,
        FormsModule,
        InputFieldComponent,
        Skeleton,
        TemplatePicker,
        ToggleButton,
    ],
    templateUrl: './setup.component.html',
    styleUrl: './setup.component.scss',
})
export class SetupStepComponent implements OnInit {
    /** Screen-types API, the source of the Screen Type options. */
    private screensService = inject(ScreensService);

    /** Templates API, the source of the template cards. */
    private templatesService = inject(TemplatesService);

    /** Dealers API, the source of the Dealer Business Name search. */
    private dealerService = inject(DealerService);

    /** Destroy ref for subscription teardown. */
    private destroyRef = inject(DestroyRef);

    /** The Setup Signal Form, owned by the Create Screen page. */
    public setupForm = input.required<FieldTree<CreateScreenSetup>>();

    /** Emits the template the user picks, so the Assign Playlist step can draw its zones. */
    public templateChange = output<ScreenTemplateDefinition>();

    /** Business name of the restored dealer, so the picker can label an id it hasn't loaded. */
    public dealerLabel = input<string>('');

    /** Emits the picked dealer's business name, so the page can keep it for a refresh. */
    public dealerPicked = output<string>();

    /**
     * Gives the dealer picker the label of a dealer restored after a refresh.
     *
     * @param value - The dealer's owner id.
     * @returns The dealer's option, or `null` when no label is known.
     */
    public readonly resolveDealer: AsyncAutocompleteResolver = (value) =>
        of(this.dealerLabel() ? { label: this.dealerLabel(), value } : null);

    /** Screen Type dropdown options. */
    public screenTypeOptions = signal<DropdownOption[]>([]);

    /** Templates shown in the picker. */
    public templates = signal<ScreenTemplateDefinition[]>([]);

    /** Whether the template grid shows its skeleton. */
    public isTemplatesLoading = signal<boolean>(true);

    /** Screen Type dropdown config. */
    public readonly screenTypeConfig: Partial<DropdownConfig> = CREATE_SCREEN_TYPE_CONFIG;

    /** Dealer Business Name search config. */
    protected readonly dealerConfig: Partial<AutocompleteConfig> = CREATE_SCREEN_DEALER_CONFIG;

    /** Dealer search page size. */
    protected readonly dealerPageSize: number = CREATE_SCREEN_DEALER_PAGE_SIZE;

    /** Screen Name and Description, drawn from one list of text fields. */
    protected readonly textFields: CreateScreenTextField[] = CREATE_SCREEN_TEXT_FIELDS;

    /** Whether the Mark Screen as Demo confirmation is open. */
    public showDemoModal = signal<boolean>(false);

    /** Title of the Mark Screen as Demo confirmation. */
    protected readonly demoModalTitle: string = CREATE_SCREEN_DEMO_MODAL_TITLE;

    /** Body of the Mark Screen as Demo confirmation. */
    protected readonly demoModalMessage: string = CREATE_SCREEN_DEMO_MODAL_MESSAGE;

    /** Loads the screen types and templates the step offers. */
    public ngOnInit(): void {
        this.fetchScreenTypes();
        this.fetchTemplates();
    }

    /**
     * Fetches one page of dealers for the Dealer Business Name search, matching alias and
     * business name.
     *
     * @param request - Page, page size and search term from the autocomplete.
     * @returns The page's options, valued by owner id and labelled with the business name.
     */
    public readonly fetchDealers: AsyncAutocompleteFetcher = ({ page, limit, search }) =>
        this.dealerService
            .getAllReplacement({
                page,
                limit,
                ...(search ? { search, searchFields: CREATE_SCREEN_DEALER_SEARCH_FIELDS } : {}),
            })
            .pipe(
                map((res) => ({
                    options: res.data.map(({ clientInformation }) => ({
                        value: clientInformation.ownerId,
                        label: clientInformation.businessName,
                    })),
                    hasNextPage: res.meta.pagination.hasNextPage,
                })),
                // The dealers list totals licenses, hosts and advertisers per dealer, so a page can
                // be slow: give up on one after 20s rather than leaving the dropdown spinning. The
                // error goes on to the autocomplete, which retries a later page on the next scroll.
                timeout(DEALER_PAGE_TIMEOUT_MS),
            );

    /**
     * Writes the chosen screen type into the form; the dropdown isn't a form control.
     *
     * @param value - The chosen option value, or `null` when cleared.
     */
    public onScreenTypeChange(value: string | number | null): void {
        const field = this.setupForm().screenType();
        field.value.set(value != null ? String(value) : '');
        field.markAsTouched();
    }

    /**
     * Writes the chosen dealer into the form.
     *
     * @param value - The chosen dealer's owner id, or `null` when cleared.
     */
    public onDealerChange(value: unknown): void {
        const field = this.setupForm().dealerId();
        field.value.set(typeof value === 'string' ? value : '');
        field.markAsTouched();
    }

    /**
     * Reports the picked dealer's name to the page.
     *
     * @param event - The autocomplete's change event.
     */
    public onDealerSelected(event: AutocompleteChangeEvent): void {
        const option = Array.isArray(event.option) ? event.option[0] : event.option;
        this.dealerPicked.emit(option?.label ?? '');
    }

    /**
     * Handles the Tag as Demo switch. Turning it on waits on the Mark Screen as Demo
     * confirmation, so the switch only moves once the admin accepts; turning it off is immediate.
     *
     * @param checked - The toggle's requested state.
     */
    public onDemoToggle(checked: boolean): void {
        if (checked) {
            this.showDemoModal.set(true);
            return;
        }
        this.setupForm().isDemo().value.set(false);
    }

    /** Tags the screen as a demo and drops its dealer, which a demo screen isn't tied to. */
    public onConfirmDemo(): void {
        this.setupForm().isDemo().value.set(true);
        this.setupForm().dealerId().value.set('');
        this.showDemoModal.set(false);
    }

    /** Dismisses the Mark Screen as Demo confirmation, leaving the switch off. */
    public closeDemoModal(): void {
        this.showDemoModal.set(false);
    }

    /**
     * Writes the picked template into the form.
     *
     * @param template - The template picked in the picker.
     */
    public selectTemplate(template: ScreenTemplateDefinition): void {
        const field = this.setupForm().templateId();
        field.value.set(template.id);
        field.markAsTouched();
        this.templateChange.emit(template);
    }

    /** Loads the Screen Type options from the screen-types API. */
    private fetchScreenTypes(): void {
        this.screensService
            .getScreenTypes()
            .pipe(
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

    /** Loads the templates from the templates API (its page size defaults to 10, so ask for more). */
    private fetchTemplates(): void {
        this.templatesService
            .getAll({ page: 1, limit: CREATE_SCREEN_TEMPLATE_LIMIT })
            .pipe(
                withLoading(this.isTemplatesLoading),
                catchError(() => of([] as ApiTemplate[])),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((templates) =>
                this.templates.set(this.mapTemplates(filterAllowedTemplates(templates))),
            );
    }

    /**
     * Maps raw API templates into picker definitions.
     *
     * @param templates - The raw templates.
     * @returns The picker definitions.
     */
    private mapTemplates(templates: ApiTemplate[]): ScreenTemplateDefinition[] {
        return templates.map((template) => toScreenTemplateDefinition(template));
    }
}
