/** Angular imports */
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    effect,
    forwardRef,
    inject,
    input,
    model,
    output,
    signal,
    untracked,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, skip } from 'rxjs';

/** Core imports */
import { AuthService, DealerService } from '@core';

/** Local imports */
import { FormControl, NG_VALUE_ACCESSOR, ReactiveFormsModule } from '@angular/forms';
import { ApiDealerInformation } from '@core/services/dealer/dealer.interface';
import { AutocompleteComponent } from '@shared/components/autocomplete/autocomplete.component';
import { ClientTypeName } from '@shared/interfaces';
import { Logger, searchHandler, withLoading } from '@shared/utils';
import { isEqual } from 'lodash';

interface DealerAutocomplete {
    label: string;
    value: string;
}

interface DealerDropdownConfig {
    searchable?: boolean;
    placeholder?: string;
    multiple?: boolean;
    showLabel?: boolean;
    showError?: boolean;
    usingCVA?: boolean;
    /** Loads the starting dealer list even for dealer-scoped users. */
    alwaysLoadOptions?: boolean;
}

@Component({
    selector: 'app-dealer-dropdown',
    imports: [ReactiveFormsModule, AutocompleteComponent],
    providers: [
        {
            provide: NG_VALUE_ACCESSOR,
            useExisting: forwardRef(() => DealerDropdownComponent),
            multi: true,
        },
    ],
    templateUrl: './dealer-dropdown.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './dealer-dropdown.component.scss',
})
export class DealerDropdownComponent {
    /** Manages auto-unscription on component destroy */
    private destroyRef = inject(DestroyRef);

    /** Service in managing authentication  */
    private authService = inject(AuthService);

    /** Service in managing dealer data and API calls */
    private dealerService = inject(DealerService);

    public label = input<string>('Select Dealer');

    /** Custom error message. Defaults to `'Dealer is required'` */
    public errorMessage = input<string>('Dealer is required');

    /** Autocomplete configurations.
     * - `searchable`: boolean - Whether this converts our autocomplete to support searching
     * - `placeholder`: string - Placeholder for the search input
     * - `multiple`: boolean - Whether to enable multiple selection (eg. with checkbox)
     * - `showLabel`: boolean - Whether to show the label
     * - `showError`: boolean - Whether to show the error message
     * - `usingCVA`: boolean - Whether the consuming component is communicating with this component without using formGroup
     */
    public autocompleteConfig = input<DealerDropdownConfig>({
        searchable: true,
        placeholder: 'Search dealer alias, or name',
        multiple: false,
        showLabel: true,
        showError: true,
        usingCVA: true,
    });

    /** Internal form controls that bridges the consuming component and the autocomplete component */
    public innerControl = new FormControl<DealerAutocomplete[] | null>(null);

    /** Holds the dealer selection options */
    protected dealerOptions = signal<DealerAutocomplete[]>([]);

    /** Holds the selected dealers and emitts to the consuming component through model two-way binding */
    public selectedDealers = model<DealerAutocomplete[]>([]);

    /** Debounced search key for filtering dealers */
    protected searchKey = signal<string>('');

    protected isLoadingDealers = signal<boolean>(false);

    /** Current logged user role taken from session storage */
    protected clientTypeName = computed(() => {
        return this.authService.user()?.data.clientTypeName;
    });

    /** Emits the selected dealer to the consuming component not using CVA */
    public dealerSelectionChange = output<DealerAutocomplete[] | null>();

    /** Internal callback that registers the parent component's onChange function. Used for ControlValueAccessor implementation. */
    private onChange: (value: DealerAutocomplete[] | null) => void = () => {};

    /** Internal callback that registers the parent component's onTouched function. Used for ControlValueAccessor implementation. */
    private onTouched: () => void = () => {};

    constructor() {
        /** Manages dealer search using searchHandler utility
         * It debounces the searchKey and calls the dealerService.searchDealers method
         * It automatically handles loading states and error handling
         * It automatically resets the dealerOptions when searchKey is empty
         */
        searchHandler(
            this.searchKey,
            (searchKey) => {
                return this.dealerService
                    .searchDealers(searchKey)
                    .pipe(withLoading(this.isLoadingDealers));
            },
            this.destroyRef,
            {
                next: (data) => {
                    this.mapDataToUi(data.data);
                },
                onEmpty: () => {
                    if (
                        this.clientTypeName() !== ClientTypeName.DEALER ||
                        this.autocompleteConfig().alwaysLoadOptions
                    ) {
                        // I just noticed, this one gets executed on first load
                        // that's why autocomplete gets populated right away
                        setTimeout(() => this.loadInitialDealers(), 0);
                    }
                },
            },
        );

        // Listen to when the autocomplete component emits a value change
        this.innerControl.valueChanges
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((value) => {
                this.dealerSelectionChange.emit(value);
                this.onChange(value);
                this.onTouched();
            });

        // This is for consuming component that DO NOT use formGroup to talk to the component
        effect(() => {
            const options = this.dealerOptions();
            const usingCVA = this.autocompleteConfig().usingCVA;
            const selectedDealers = this.selectedDealers();

            if (options.length === 0 || !usingCVA || selectedDealers.length === 0) return;

            untracked(() => {
                if (selectedDealers.length > 0) {
                    // Re-set to trigger autocomplete's writeValue with options now available
                    this.innerControl.setValue(selectedDealers, { emitEvent: false });
                }
            });
        });
    }

    /**
     * Writes a new value to the element.
     * This method is called by the forms API to write to the view when programmatic changes from model to view are requested.
     * @param value The new value for the element
     */
    public writeValue(value: DealerAutocomplete[] | null): void {
        this.innerControl.setValue(value, { emitEvent: false });
    }

    /**
     * Registers a callback function that is called when the control's value changes in the UI.
     * This method is called by the forms API on initialization to update the form model when values change.
     * @param fn The callback function to register
     */
    public registerOnChange(fn: (value: DealerAutocomplete[] | null) => void): void {
        this.onChange = fn;
    }

    /**
     * Registers a callback function that is called by the forms API on initialization to update the form model on blur.
     * @param fn The callback function to register
     */
    public registerOnTouched(fn: () => void): void {
        this.onTouched = fn;
    }

    /**
     * Function that is called by the forms API when the control status changes to or from 'DISABLED'.
     * Depending on the status, it enables or disables the appropriate DOM element.
     * @param isDisabled The disabled status to set on the element
     */
    public setDisabledState(isDisabled: boolean): void {
        if (isDisabled) {
            this.innerControl.disable();
        } else {
            this.innerControl.enable();
        }
    }

    /** Maps API response to UI requirements
     * Transforms and maps dealer options from API to UI format
     *
     * @param dealers The API response containing dealer data
     */
    private mapDataToUi(dealers: ApiDealerInformation[]): void {
        this.dealerOptions.set(
            dealers.map((d) => ({
                ...d.clientInformation,
                label: d.clientInformation.businessName,
                value: d.clientInformation.ownerId,
            })),
        );
    }

    /** ============================== API Calls ================================ */

    /**
     * [Admin Control] Loads initial dealers (without search key)
     * This is for just initial autocomplete data, we let the user use the search bar, this is better for both performance and UX
     * * Limits to `34` initial dealers
     */
    private loadInitialDealers(): void {
        if (this.isLoadingDealers()) return;

        this.dealerService
            .getAllReplacement({ limit: 34 })
            .pipe(
                withLoading(this.isLoadingDealers),
                takeUntilDestroyed(this.destroyRef),
                catchError((err) => {
                    Logger.error('CreatePlaylist', 'error loading dealers', err);
                    return EMPTY;
                }),
            )
            .subscribe((res) => {
                this.mapDataToUi(res.data);
            });
    }

    /**
     * [Dealer Admin Control] Loads his own dealers
     */
    // Just implement later
}
