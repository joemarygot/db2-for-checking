/** Angular imports */
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    inject,
    OnInit,
    output,
    signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY } from 'rxjs';

/** Core imports */
import { SharedService } from '@core';

/** Component imports */
import { TableToolbarButton, TableToolbarComponent, ToolbarAction } from '@shared';
import {
    FilterDropdownComponent,
    FilterOption,
} from '@shared/components/filter-dropdown/filter-dropdown.component';

/** Local imports */
import {
    USERS_CONTROLS_BUTTONS,
    USERS_FILTER_GROUPS,
    USERS_FILTER_ROLE_ID,
    USERS_ROLE_NAMES,
} from '@features/users/constants';
import { ReportDateRangePickerComponent } from '@shared/components/report-date-range-picker/report-date-range-picker.component';
import { withLoading } from '@shared/utils';

@Component({
    selector: 'app-users-toolbar',
    imports: [TableToolbarComponent, FilterDropdownComponent, ReportDateRangePickerComponent],
    templateUrl: './user-app-toolbar.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './user-app-toolbar.component.scss',
})
export class UserAppToolbarComponent implements OnInit {
    /** Manages shared service for reusability */
    private readonly sharedService = inject(SharedService);

    /** Manages component destruction and subscription cleanup */
    private readonly destroyRef = inject(DestroyRef);

    /** Loading state for client types */
    protected isLoadingClientTypes = signal<boolean>(false);

    /** User controls */
    protected readonly controlButtons: TableToolbarButton[] = [...USERS_CONTROLS_BUTTONS];

    /** Filter by dropdown groups — Role (client types, loaded) and Status */
    public filterDropdownOptions = signal<FilterOption[]>(USERS_FILTER_GROUPS);

    public ngOnInit(): void {
        this.loadUserClientTypes();
    }

    /** Emit the debounced search key */
    public searchChange = output<string>();

    /** Emit selected date range */
    public dateRangeChange = output<{ start: Date; end: Date }>();

    /** Emit toolbar action change */
    public toolbarActionChange = output<ToolbarAction>();

    /** Emit the checked filter options, as the dropdown's pruned group tree */
    public filterByOptionChange = output<FilterOption[]>();

    /**
     * On talble toolbar action  click (the button or controls above the table)
     * @param {string} name The name of the event
     */
    protected onToolbarAction(name: string): void {
        switch (name) {
            case 'Export':
                this.toolbarActionChange.emit(ToolbarAction.EXPORT);
                break;
            default:
                break;
        }
    }

    /**
     * On search change, triggers after a the set debounce time in the table toolbar component
     * @param {string} value The value of the search input
     */
    protected onSearchValueChange(value: string): void {
        this.searchChange.emit(value);
    }

    /**
     * On date range picker dates change
     * @param {{start: Date, end: Date}} dates selected in the date range picker
     */
    protected onDatesChange(dates: { start: Date; end: Date }): void {
        this.dateRange.set(dates);
        this.dateRangeChange.emit(dates);
    }

    /** Applied date range shown in both date pickers. */
    protected dateRange = signal<{ start: Date; end: Date } | null>(null);

    /**
     * Emit when filter by options change to the consuming component
     * @param {FilterOption[]} options The checked options, grouped under Role / Status
     */
    protected onFilterByOptionSelected(options: FilterOption[]): void {
        this.filterByOptionChange.emit(options);
    }

    /** ================================= API Calls ================================ */

    /**
     * Fetches user client types eg. "Super Admin" | "Dealer" and
     * maps them to dropdown options, and updates the filter options state
     */
    private loadUserClientTypes(): void {
        this.sharedService
            .getAllClientTypes()
            .pipe(
                withLoading(this.isLoadingClientTypes),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (response) => {
                    const roles: FilterOption[] = response.data
                        .filter((clientType) =>
                            USERS_ROLE_NAMES.includes(clientType.clientTypeName),
                        )
                        .sort(
                            (a, b) =>
                                USERS_ROLE_NAMES.indexOf(a.clientTypeName) -
                                USERS_ROLE_NAMES.indexOf(b.clientTypeName),
                        )
                        .map((clientType) => ({
                            label: clientType.clientTypeName,
                            value: clientType.clientTypeId,
                            checked: false,
                            id: USERS_FILTER_ROLE_ID,
                        }));

                    this.filterDropdownOptions.update((groups) =>
                        groups.map((group) =>
                            group.label === 'Role' ? { ...group, children: roles } : group,
                        ),
                    );
                },
            });
    }
}
