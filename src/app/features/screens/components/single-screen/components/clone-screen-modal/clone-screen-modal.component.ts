/** Angular Imports */
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { form, FormField } from '@angular/forms/signals';
import { catchError, map, of, timeout } from 'rxjs';

/** Third Party Imports */
import {
    AutocompleteChangeEvent,
    Button,
    Dropdown,
    DropdownOption,
    Modal,
    ToggleButton,
} from '@ntv360/component-pantry';

/** Core Imports */
import { DealerService, HostsService } from '@core';

/** Shared Imports */
import { BaseQueryParams, InputFieldComponent } from '@shared';
import { AsyncAutocompleteComponent, AsyncAutocompleteFetcher } from '@shared/components';

/** Local Imports */
import {
    CLONE_SCREEN_MODAL_WIDTH,
    CLONE_SCREEN_TEXT_FIELDS,
    CREATE_SCREEN_DEALER_CONFIG,
    CREATE_SCREEN_DEALER_PAGE_SIZE,
    CREATE_SCREEN_DEALER_PAGE_TIMEOUT_MS,
    CREATE_SCREEN_DEALER_SEARCH_FIELDS,
    CREATE_SCREEN_HOST_CONFIG,
    CREATE_SCREEN_HOST_PAGE_SIZE,
    CREATE_SCREEN_PRIMARY_BUTTON,
    CREATE_SCREEN_SECONDARY_BUTTON,
    CREATE_SCREEN_SECONDARY_TEXT_COLOR,
    CREATE_SCREEN_TYPE_CONFIG,
    createEmptyCloneScreenDraft,
} from '@features/screens/constants';
import { CloneScreenDraft } from '@features/screens/interfaces';
import { isSelectableScreenType } from '@features/screens/utils/screen-type.util';
import { cloneScreenSchema } from './clone-screen.schema';

/** Clone Screen modal of the Single Screen page: the basic details of the copy, then Proceed. */
@Component({
    selector: 'app-clone-screen-modal',
    standalone: true,
    imports: [
        AsyncAutocompleteComponent,
        Button,
        Dropdown,
        FormField,
        FormsModule,
        InputFieldComponent,
        Modal,
        ToggleButton,
    ],
    templateUrl: './clone-screen-modal.component.html',
    styleUrl: './clone-screen-modal.component.scss',
})
export class CloneScreenModalComponent {
    /** Dealers API, behind the Dealer Business Name search. */
    private dealerService: DealerService = inject(DealerService);

    /** Hosts API, behind the Host search. */
    private hostsService: HostsService = inject(HostsService);

    /** Modal width from the design. */
    protected readonly modalWidth = CLONE_SCREEN_MODAL_WIDTH;

    /** Screen Name and Description, drawn from one list of text fields. */
    protected readonly textFields = CLONE_SCREEN_TEXT_FIELDS;

    /** Screen Type dropdown config. */
    protected readonly screenTypeConfig = CREATE_SCREEN_TYPE_CONFIG;

    /** Dealer Business Name search config. */
    protected readonly dealerConfig = CREATE_SCREEN_DEALER_CONFIG;

    /** Dealer search page size. */
    protected readonly dealerPageSize = CREATE_SCREEN_DEALER_PAGE_SIZE;

    /** Host search config, placeholder "Enter Host Name". */
    protected readonly hostConfig = CREATE_SCREEN_HOST_CONFIG;

    /** Host search page size. */
    protected readonly hostPageSize = CREATE_SCREEN_HOST_PAGE_SIZE;

    /** Cancel button look. */
    protected readonly cancelConfig = CREATE_SCREEN_SECONDARY_BUTTON;

    /** Cancel button label colour. */
    protected readonly cancelTextColor = CREATE_SCREEN_SECONDARY_TEXT_COLOR;

    /** Proceed button look. */
    protected readonly proceedConfig = CREATE_SCREEN_PRIMARY_BUTTON;

    /** Whether the modal is open. */
    public isVisible = input.required<boolean>();

    /** Name of the screen being cloned, quoted in the title. */
    public screenName = input<string>('');

    /** Every Screen Type option the page loaded, valued by screen-type id. */
    public screenTypeOptions = input<DropdownOption[]>([]);

    /** Emits when the modal is closed without cloning. */
    public modalClose = output<void>();

    /** Emits the new screen's details on Proceed. */
    public proceed = output<CloneScreenDraft>();

    /** The details entered for the copy; every field starts empty. */
    private cloneModel = signal<CloneScreenDraft>(createEmptyCloneScreenDraft());

    /** Signal Form over the details, which gates Proceed. */
    protected cloneForm = form(this.cloneModel, cloneScreenSchema);

    /** Screen Type dropdown options, narrowed to Ad, Menu and Closed. */
    protected typeOptions = computed<DropdownOption[]>(() =>
        this.screenTypeOptions().filter((option) => isSelectableScreenType(option.label)),
    );

    /** Business name of the picked dealer, shown on its chip. */
    protected dealerName = signal<string>('');

    /** Whether the required fields are filled, which enables Proceed. */
    protected canProceed = computed<boolean>(() => this.cloneForm().valid());

    /**
     * Flips the Tag as Demo switch; it changes nothing else yet.
     * @param checked - The switch's new state.
     */
    protected onDemoToggle(checked: boolean): void {
        this.cloneForm.isDemo().value.set(checked);
    }

    /**
     * Writes the picked screen type into the form; the dropdown isn't a form control.
     * @param value - The screen-type id, or `null` when cleared.
     */
    protected onScreenTypeChange(value: string | number | null): void {
        const field = this.cloneForm.screenTypeId();
        field.value.set(value != null ? String(value) : '');
        field.markAsTouched();
    }

    /**
     * Takes the dealer picked in the search, which then shows as a chip and opens the Host search.
     * @param event - The autocomplete's change event.
     */
    protected onDealerSelected(event: AutocompleteChangeEvent): void {
        const option = Array.isArray(event.option) ? event.option[0] : event.option;
        const ownerId = typeof event.value === 'string' ? event.value : '';
        if (!ownerId) return;
        this.dealerName.set(option?.label ?? '');
        this.cloneForm.dealerId().value.set(ownerId);
        this.cloneForm.hostId().value.set('');
    }

    /** Drops the picked dealer and its host, bringing the dealer search back. */
    protected onDealerRemove(): void {
        this.dealerName.set('');
        this.cloneForm.dealerId().value.set('');
        this.cloneForm.hostId().value.set('');
    }

    /**
     * Takes the host picked in the Host search.
     * @param value - The host id, or `null` when cleared.
     */
    protected onHostChange(value: string | number | null): void {
        const field = this.cloneForm.hostId();
        field.value.set(typeof value === 'string' ? value : '');
        field.markAsTouched();
    }

    /** Hands the entered details back once the required fields are filled. */
    protected onProceed(): void {
        if (!this.canProceed()) return;
        const draft = this.cloneModel();
        this.proceed.emit({
            ...draft,
            screenName: draft.screenName.trim(),
            description: draft.description.trim(),
        });
    }

    /**
     * Fetches a page of dealers for the Dealer Business Name search, matching alias and business name.
     * @param request - Page, page size and search term from the autocomplete.
     * @returns The page's options, valued by owner id and labelled with the business name.
     */
    protected readonly fetchDealers: AsyncAutocompleteFetcher = ({ page, limit, search }) =>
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
                timeout(CREATE_SCREEN_DEALER_PAGE_TIMEOUT_MS),
                catchError(() => of({ options: [], hasNextPage: false })),
            );

    /**
     * Fetches a page of the picked dealer's hosts for the Host search.
     * @param request - Page, page size and search term from the autocomplete.
     * @returns The page's options, valued by host id and labelled with the host name.
     */
    protected readonly fetchHosts: AsyncAutocompleteFetcher = ({ page, limit, search }) => {
        const params: BaseQueryParams = { page, limit };
        if (search) params.search = search;
        return this.hostsService.getHostsByDealerId(this.cloneForm.dealerId().value(), params).pipe(
            map((res) => ({
                options: (res.data ?? []).map((host) => ({
                    label: host.hostLocationName,
                    value: host.hostLocationId,
                })),
                hasNextPage: res.meta?.pagination?.hasNextPage ?? false,
            })),
            catchError(() => of({ options: [], hasNextPage: false })),
        );
    };
}
