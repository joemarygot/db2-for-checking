import {
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    effect,
    inject,
    input,
    OnInit,
    output,
    signal,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { DealerService } from '@core/services/dealer/dealer.service';
import { Button, Input, Modal } from '@ntv360/component-pantry';
import { AutocompleteComponent } from '@shared/components/autocomplete/autocomplete.component';
import { Logger, withLoading } from '@shared/utils';
import { catchError, EMPTY } from 'rxjs';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

export interface GenerateLicenseForm {
    dealerId: string | null;
    dealerName: string | null;
    count: number | null;
}

@Component({
    selector: 'app-generate-license-modal',
    standalone: true,
    imports: [ModalCloseComponent, Modal, Button, Input, FormsModule, AutocompleteComponent],
    templateUrl: './generate-license-modal.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './generate-license-modal.component.scss',
})
export class GenerateLicenseModalComponent implements OnInit {
    /** Service for fetching dealer data. */
    private dealerService = inject(DealerService);

    /** Destroy ref used to scope HTTP subscriptions to the component lifecycle. */
    private destroyRef = inject(DestroyRef);

    /** Controls modal visibility. Required by the parent. */
    public isVisible = input.required<boolean>();

    /** Emitted when the modal is closed by the user. */
    public modalClose = output<void>();

    /** Emitted when the user submits the form with valid dealer and count values. */
    public generate = output<GenerateLicenseForm>();

    /** Flat list of dealer options rendered in the autocomplete dropdown. */
    public dealerOptions = signal<{ label: string; value: string }[]>([]);

    /** True while the initial page of dealers is being fetched. */
    public isLoadingDealers = signal(false);

    /** True while an additional page of dealers is being appended (infinite scroll). */
    public isLoadingMore = signal(false);

    /** True while the generate API call is in flight. Blocks close and disables the button. */
    public isGenerating = signal(false);

    /** Current pagination page for the dealer list. */
    private currentPage = signal(1);

    /** Whether the dealer API has a next page available for infinite scroll. */
    private hasNextPage = signal(false);

    /** Current search term for dealer business name filtering. */
    private searchTerm = signal('');

    /** Tracks the autocomplete's selected items for two-way binding and reset on close. */
    public selectedDealerOptions = signal<{ label: string; value: string }[]>([]);

    /** Current form state holding the selected dealer ID and license count. */
    public form = signal<GenerateLicenseForm>({ dealerId: null, count: null, dealerName: null });

    /** Validation message shown under the license count field; `null` while the value is valid. */
    public countError = signal<string | null>(null);

    /** License count field; takes focus once a dealer is picked. */
    private countInput = viewChild(Input);

    /** Static config passed to the dealer autocomplete. */
    public autocompleteConfig = { placeholder: 'Ex. NCompass TV', searchable: true };

    /** Highest number of licenses that can be generated in a single request. */
    private static readonly MAX_LICENSE_COUNT: number = 50;

    /** Lowest number of licenses that can be generated in a single request. */
    private static readonly MIN_LICENSE_COUNT: number = 1;

    constructor() {
        effect(() => {
            if (!this.isVisible()) {
                this.form.set({ dealerId: null, count: null, dealerName: null });
                this.countError.set(null);
                this.selectedDealerOptions.set([]);
                this.isGenerating.set(false);
                this.currentPage.set(1);
                this.hasNextPage.set(false);
                this.searchTerm.set('');
            }
        });
    }

    /** True when a dealer is selected and the license count is within the allowed 1-50 range. */
    protected get isFormValid(): boolean {
        const { dealerId, count } = this.form();
        return (
            !!dealerId &&
            !!count &&
            count >= GenerateLicenseModalComponent.MIN_LICENSE_COUNT &&
            count <= GenerateLicenseModalComponent.MAX_LICENSE_COUNT
        );
    }

    ngOnInit(): void {
        this.loadDealers();
    }

    /**
     * Fetches the first page of dealers on init and populates the autocomplete options.
     * Also seeds the pagination state (`currentPage`, `hasNextPage`).
     */
    private loadDealers(search = ''): void {
        this.dealerService
            .getAll({
                limit: 100,
                page: 1,
                search: search || undefined,
                searchFields: search ? 'clientInformation.businessName' : undefined,
            })
            .pipe(
                withLoading(this.isLoadingDealers),
                catchError((err: unknown) => {
                    Logger.error('GenerateLicenseModal', 'Failed to load dealers', err);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((res) => {
                this.dealerOptions.set(
                    res.data.map((d) => ({
                        label: d.clientInformation.businessName,
                        value: d.user.userId,
                    })),
                );
                this.hasNextPage.set(res.meta.pagination.hasNextPage);
                this.currentPage.set(1);
            });
    }

    /**
     * Triggered by the autocomplete's scroll-end event.
     * Fetches the next page of dealers and appends them to the existing options.
     * No-ops if there is no next page or a fetch is already in flight.
     */
    protected onScrollEnd(): void {
        if (!this.hasNextPage() || this.isLoadingMore()) return;
        const nextPage = this.currentPage() + 1;
        const search = this.searchTerm();
        this.dealerService
            .getAll({
                limit: 100,
                page: nextPage,
                search: search || undefined,
                searchFields: search ? 'clientInformation.businessName' : undefined,
            })
            .pipe(
                withLoading(this.isLoadingMore),
                catchError((err: unknown) => {
                    Logger.error('GenerateLicenseModal', 'Failed to load more dealers', err);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((res) => {
                const newOptions = res.data.map((d) => ({
                    label: d.clientInformation.businessName,
                    value: d.user.userId,
                }));
                this.dealerOptions.update((opts) => [...opts, ...newOptions]);
                this.hasNextPage.set(res.meta.pagination.hasNextPage);
                this.currentPage.set(nextPage);
            });
    }

    /**
     * Triggered by the autocomplete's debounced search.
     * Refetches the dealer list using the current search term.
     */
    protected onSearch(term: string): void {
        this.searchTerm.set(term);
        this.loadDealers(term);
    }

    /**
     * Updates the form's `dealerId` when the user selects a dealer from the autocomplete,
     * then moves focus to the license count field.
     * @param event - The selected option, or null when the selection is cleared.
     */
    protected onDealerChange(event: { label: string; value: string } | null): void {
        this.form.update((f) => ({
            ...f,
            dealerId: event?.value ?? null,
            dealerName: event?.label ?? null,
        }));
        if (event) this.countInput()?.focus();
    }

    /** Keys that must never reach the license count field (sign, decimal, and scientific-notation characters). */
    private static readonly DISALLOWED_COUNT_KEYS = new Set(['-', '+', '.', ',', 'e', 'E']);

    /** Message shown below the license count field when the typed value falls outside 1-50. */
    private static readonly COUNT_RANGE_ERROR = 'Only 1-50 licenses are allowed.';

    /**
     * Updates the form's `count` when the license number input changes, surfacing
     * {@link COUNT_RANGE_ERROR} while the value is outside the allowed 1-50 range rather than
     * capping what can be typed — the field stays an honest reflection of what the user entered,
     * and `isFormValid` is what actually blocks submission.
     * @param value - Raw string value from the input.
     */
    protected onCountChange(value: string): void {
        if (value === '') {
            this.form.update((f) => ({ ...f, count: null }));
            this.countError.set(null);
            return;
        }

        const isNonNegativeInteger = /^\d+$/.test(value);
        if (!isNonNegativeInteger) return;

        const count = Number(value);
        this.form.update((f) => ({ ...f, count }));
        this.countError.set(
            count < GenerateLicenseModalComponent.MIN_LICENSE_COUNT ||
                count > GenerateLicenseModalComponent.MAX_LICENSE_COUNT
                ? GenerateLicenseModalComponent.COUNT_RANGE_ERROR
                : null,
        );
    }

    /**
     * Blocks disallowed keys (`-`, `+`, `.`, `,`, `e`/`E`) before they ever reach the
     * license count field, so an invalid value like `-1` or `--1` can't even be typed.
     * Enter submits the form, the same as clicking Generate License.
     * @param event - The keydown event from the license count input.
     */
    protected onCountKeyDown(event: KeyboardEvent): void {
        if (event.key === 'Enter') {
            event.preventDefault();
            if (!this.isGenerating()) this.onGenerate();
            return;
        }
        if (GenerateLicenseModalComponent.DISALLOWED_COUNT_KEYS.has(event.key)) {
            event.preventDefault();
        }
    }

    /**
     * Rejects pasted content for the license count field unless it's purely digits,
     * preventing a pasted value like "-1" or "1e5" from ever landing in the field.
     * @param event - The paste (clipboard) event from the license count input.
     */
    protected onCountPaste(event: ClipboardEvent): void {
        const pasted = event.clipboardData?.getData('text') ?? '';
        if (!/^\d*$/.test(pasted)) event.preventDefault();
    }

    /**
     * Emits the current form to the parent and sets `isGenerating` to block further interaction.
     * The parent is responsible for closing the modal on API success.
     */
    protected onGenerate(): void {
        if (!this.isFormValid) return;
        this.isGenerating.set(true);
        this.generate.emit(this.form());
    }

    /**
     * Emits `modalClose` to the parent unless a generation is in flight,
     * preventing accidental dismissal during an API call.
     */
    protected onClose(): void {
        if (this.isGenerating()) return;
        this.modalClose.emit();
    }
}
