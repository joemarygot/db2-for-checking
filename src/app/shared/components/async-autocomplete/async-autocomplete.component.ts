/** Angular Imports */
import {
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    forwardRef,
    inject,
    input,
    OnInit,
    output,
    signal,
    untracked,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { catchError, debounceTime, of, Subject, Subscription, switchMap, tap } from 'rxjs';

/** Third Party Imports */
import {
    Autocomplete,
    AutocompleteChangeEvent,
    AutocompleteConfig,
    AutocompleteOption,
} from '@ntv360/component-pantry';

/** Shared Imports */
import { appendScrollLoader, removeScrollLoader } from '@shared/utils';

/** Local Imports */
import {
    AsyncAutocompleteFetcher,
    AsyncAutocompleteResolver,
} from './async-autocomplete.interfaces';

/** Default page size for the infinite-scroll fetch. */
const DEFAULT_PAGE_SIZE = 50;

/** Default distance (px) from the dropdown bottom that triggers the next page. */
const DEFAULT_SCROLL_THRESHOLD = 48;

/** Debounce (ms) applied to the search term before hitting the fetcher. */
const SEARCH_DEBOUNCE_MS = 300;

/** Room an open panel needs: the pantry's 240px cap plus its 8px trigger gap. */
const PANEL_SPACE_NEEDED = 248;

/**
 * Reusable async autocomplete backed by a paged, server-searchable data source.
 *
 * @description
 * Wraps `@ntv360/component-pantry`'s `ntv-autocomplete`, adding: debounced server-side
 * search, infinite-scroll paging (with an injected loader row), a pinned-selection so the
 * chosen value always resolves/displays, a loading spinner, and a reset-to-default when the
 * search is cleared or the dropdown closes. Implements `ControlValueAccessor`, so it binds
 * with `[formField]`, `formControlName`, or `[(ngModel)]`; selection side effects come via
 * `(selectionChange)`.
 *
 * @example
 * <app-async-autocomplete
 *     [fetcher]="fetchDealers"
 *     [resolveOption]="resolveDealer"
 *     [config]="dealerConfig"
 *     [formField]="hostForm.dealer"
 *     (selectionChange)="onDealerSelected($event)" />
 */
@Component({
    selector: 'app-async-autocomplete',
    standalone: true,
    imports: [Autocomplete],
    templateUrl: './async-autocomplete.component.html',
    styleUrl: './async-autocomplete.component.scss',
    providers: [
        {
            provide: NG_VALUE_ACCESSOR,
            useExisting: forwardRef(() => AsyncAutocompleteComponent),
            multi: true,
        },
    ],
})
export class AsyncAutocompleteComponent implements ControlValueAccessor, OnInit {
    /** Host element ref — used to locate the dropdown's scroll container. */
    private el = inject<ElementRef<HTMLElement>>(ElementRef);

    /** Teardown handle for the fetch/search subscriptions. */
    private destroyRef = inject(DestroyRef);

    /** Fetches one page of options for a given page/search (required). */
    public fetcher = input.required<AsyncAutocompleteFetcher>();

    /** Optional resolver to recover a selected value's option (e.g. restored from a draft). */
    public resolveOption = input<AsyncAutocompleteResolver | null>(null);

    /**
     * Anything the fetcher depends on (e.g. a dealer id); a change refetches the first page so
     * the list doesn't keep options fetched for the old one.
     */
    public reloadKey = input<unknown>(null);

    /**
     * Options always offered above the fetched page — e.g. client-side drafts the server
     * list can't return yet.
     */
    public pinnedOptions = input<AutocompleteOption[]>([]);

    /** Autocomplete config forwarded to the pantry component. */
    public config = input<Partial<AutocompleteConfig>>({});

    /** Field label. */
    public label = input<string | null>(null);

    /** Whether to render the label. */
    public showLabel = input<boolean>(true);

    /** Error message (red state). */
    public error = input<string | null>(null);

    /** Infinite-scroll page size. */
    public pageSize = input<number>(DEFAULT_PAGE_SIZE);

    /** Near-bottom distance (px) that triggers loading the next page. */
    public scrollThreshold = input<number>(DEFAULT_SCROLL_THRESHOLD);

    /** `data-testid` forwarded to the inner autocomplete. */
    public testId = input<string>('', { alias: 'data-testid' });

    /** Emits the pantry selection change (for selection side effects). */
    public selectionChange = output<AutocompleteChangeEvent>();

    /** Emits the selected value (single-select), or `''` on clear. */
    public valueChange = output<unknown>();

    /** The inner pantry autocomplete — used to reach its scrollable dropdown element. */
    private autocomplete = viewChild<Autocomplete>('ac');

    /** Raw options from the fetcher (default page or search results; grows on scroll). */
    private baseOptions = signal<AutocompleteOption[]>([]);

    /** Whether the base options currently hold search results (suppresses the selection pin). */
    private searchActive = signal<boolean>(false);

    /** The currently selected option, pinned into the default list so its label persists. */
    private selectedOption = signal<AutocompleteOption | null>(null);

    /** The current control value (from the form/ngModel or a selection). */
    protected currentValue = signal<unknown>(null);

    /** Whether a first-page/search fetch is in flight. */
    protected loading = signal<boolean>(false);

    /** CVA disabled state. */
    protected isDisabled = signal<boolean>(false);

    /**
     * Forced panel placement, or `null` to leave the choice to the pantry. Resolved against the
     * scrolling ancestor rather than the viewport — see {@link updateDropdownPlacement}.
     */
    protected dropdownPlacement = signal<'above' | 'below' | null>(null);

    /** Whether the panel is open; freezes the placement so it can't flip mid-interaction. */
    private isDropdownOpen = false;

    /**
     * Options rendered by the autocomplete: the pinned options followed by the fetched page
     * (raw search results as-is), plus the current selection pinned on top of the default
     * list (so its label resolves and shows selected).
     */
    protected displayOptions = computed<AutocompleteOption[]>(() => {
        const pinned = this.pinnedOptions();
        const pinnedValues = new Set(pinned.map((option) => String(option.value)));
        const fetched = pinnedValues.size
            ? this.baseOptions().filter((option) => !pinnedValues.has(String(option.value)))
            : this.baseOptions();
        const base = pinned.length ? [...pinned, ...fetched] : fetched;
        if (this.searchActive()) return base;

        const selected = this.selectedOption();
        if (!selected || base.some((option) => option.value === selected.value)) return base;
        return [selected, ...base];
    });

    /** Emits the search term on each keystroke; debounced into a fetch. */
    private search$ = new Subject<string>();

    /** Active search term (threaded through pagination). */
    private searchTerm = '';

    /** Whether the user has typed a non-empty search since the last reset. */
    private hasSearchInput = false;

    /** First-page fetch in flight, cancelled when a reload replaces it. */
    private firstPageSub: Subscription | null = null;

    /** Last loaded page (1-based). */
    private page = 1;

    /** Whether the fetcher reports more pages after the current one. */
    private hasNextPage = false;

    /** Guards against overlapping next-page fetches. */
    private isLoadingMore = false;

    /** The dropdown scroll container the listener is bound to. */
    private scrollEl: HTMLElement | null = null;

    /** Manually-injected loader row shown below the last option while paging. */
    private loaderEl: HTMLElement | null = null;

    /** CVA change callback. */
    private onChange: (value: unknown) => void = () => {};

    /** CVA touched callback. */
    private onTouched: () => void = () => {};

    constructor() {
        /**
         * Keep the selected option resolved so {@link displayOptions} can pin/highlight it:
         * prefer a match already in the loaded options, else the resolver, else a bare value.
         */
        effect(() => {
            const value = this.currentValue();
            if (!value) {
                this.selectedOption.set(null);
                return;
            }
            if (String(this.selectedOption()?.value) === String(value)) return;

            const found = [...this.pinnedOptions(), ...this.baseOptions()].find(
                (option) => String(option.value) === String(value),
            );
            if (found) {
                this.selectedOption.set(found);
                return;
            }

            const resolver = this.resolveOption();
            if (resolver) {
                // Shown while the resolver answers, instead of the raw value (e.g. an id).
                this.selectedOption.set({ label: 'Loading…', value });
                resolver(String(value))
                    .pipe(
                        catchError(() => of(null)),
                        takeUntilDestroyed(this.destroyRef),
                    )
                    .subscribe((resolved) => {
                        const option = resolved ?? { label: String(value), value };
                        this.selectedOption.set(option);
                        // The pantry labels a value only when it is written, so a resolver that
                        // answers later needs the value written again once its option is listed.
                        setTimeout(() => {
                            if (String(this.currentValue()) === String(option.value)) {
                                this.autocomplete()?.writeValue(this.currentValue());
                            }
                        });
                    });
            } else {
                this.selectedOption.set({ label: String(value), value });
            }
        });

        // The first page is loaded by ngOnInit; later key changes reload it.
        let previousKey: unknown = undefined;
        let isFirstKey = true;
        effect(() => {
            const key = this.reloadKey();
            untracked(() => {
                if (!isFirstKey && key !== previousKey) {
                    this.hasSearchInput = false;
                    this.loadFirstPage();
                }
                isFirstKey = false;
                previousKey = key;
            });
        });

        this.destroyRef.onDestroy(() => this.detachScroll());
    }

    /** @inheritdoc */
    public ngOnInit(): void {
        this.initSearch();
        this.loadFirstPage();
    }

    // === ControlValueAccessor ===

    /** @inheritdoc */
    public writeValue(value: unknown): void {
        this.currentValue.set(value ?? null);
    }

    /** @inheritdoc */
    public registerOnChange(fn: (value: unknown) => void): void {
        this.onChange = fn;
    }

    /** @inheritdoc */
    public registerOnTouched(fn: () => void): void {
        this.onTouched = fn;
    }

    /** @inheritdoc */
    public setDisabledState(isDisabled: boolean): void {
        this.isDisabled.set(isDisabled);
    }

    // === Pantry event handlers ===

    /**
     * Propagates a selection to the form/consumers and pins the chosen option.
     *
     * @param event - The pantry selection change.
     * @returns {void}
     */
    protected onSelectionChange(event: AutocompleteChangeEvent): void {
        const value = event.value ?? '';
        const option = Array.isArray(event.option) ? event.option[0] : event.option;

        this.currentValue.set(value || null);
        if (value && option) this.selectedOption.set(option);

        this.onChange(value);
        this.onTouched();
        this.valueChange.emit(value);
        this.selectionChange.emit(event);

        // Clearing the selection (✕) emits no searchChange — reset the list here too.
        if (!value) this.resetSearch();
    }

    /**
     * Emits the current search term into the debounced search stream.
     *
     * @param term - The text typed into the autocomplete.
     * @returns {void}
     */
    protected onSearch(term: string): void {
        const value = term ?? '';
        // Set synchronously (before the debounce) so a fast close still knows to reset.
        this.hasSearchInput = value.trim().length > 0;
        this.search$.next(value);
    }

    /**
     * Wires up (or tears down) the infinite-scroll listener on open/close and restores the
     * default list when a stale search is left applied.
     *
     * @param open - Whether the dropdown is now open.
     * @returns {void}
     */
    protected onDropdownToggle(open: boolean): void {
        // Covers keyboard opens, where focus opens the panel before `focusin` reaches us. The
        // pantry defers its first positioning to a macrotask, so this input still lands in time.
        if (open) this.resolveDropdownPlacement();
        this.isDropdownOpen = open;

        if (!open) {
            this.detachScroll();
            // The autocomplete clears the typed text on close — drop any active search.
            this.resetSearch();
            // Re-resolve the display against the current options so the selected option's
            // full label (e.g. `City, State`) shows instead of the raw value.
            const value = this.currentValue();
            if (value) setTimeout(() => this.autocomplete()?.writeValue(value));
            return;
        }
        // Restore the default list if a prior search is still applied (outside-click closes
        // may not emit a toggle event), then wire up infinite scroll.
        this.resetSearch();
        this.attachScroll();
    }

    // === Placement ===

    /**
     * Resolves the placement on pointer-down / focus-in, i.e. before the pantry opens the panel,
     * so the input is already applied when it positions. Frozen while open so the panel can't
     * flip under the cursor.
     *
     * @returns {void}
     */
    protected updateDropdownPlacement(): void {
        if (this.isDropdownOpen) return;
        this.resolveDropdownPlacement();
    }

    /**
     * Picks the side the panel opens on, measured against the scrolling ancestor instead of the
     * viewport. The pantry only looks at the viewport, so a field near the bottom of a scrolling
     * panel still opens downward — and because the panel is absolutely positioned inside that
     * scroller, its height lands in the scroll range as empty space below the form.
     *
     * @returns {void}
     */
    private resolveDropdownPlacement(): void {
        if (typeof window === 'undefined') return;

        const scroller = this.findScrollParent();
        if (!scroller) {
            // Nothing scrolls above us: the pantry's viewport measurement is the right one.
            this.dropdownPlacement.set(null);
            return;
        }

        const field = this.el.nativeElement.getBoundingClientRect();
        const bounds = scroller.getBoundingClientRect();
        const spaceBelow = bounds.bottom - field.bottom;
        const spaceAbove = field.top - bounds.top;

        if (spaceBelow >= PANEL_SPACE_NEEDED) {
            this.dropdownPlacement.set(null);
            return;
        }
        if (spaceAbove >= PANEL_SPACE_NEEDED) {
            this.dropdownPlacement.set('above');
            return;
        }
        // Neither side fits: take the roomier one, but leave a tie to the pantry.
        this.dropdownPlacement.set(spaceAbove > spaceBelow ? 'above' : null);
    }

    /**
     * Walks up for the ancestor that actually scrolls — the one whose scroll range an
     * absolutely positioned panel would extend.
     *
     * @returns The scrolling ancestor, or `null` when only the page scrolls.
     */
    private findScrollParent(): HTMLElement | null {
        let node = this.el.nativeElement.parentElement;

        while (node && node !== document.body) {
            const overflowY = getComputedStyle(node).overflowY;
            const scrolls = overflowY === 'auto' || overflowY === 'scroll';
            if (scrolls && node.scrollHeight > node.clientHeight) return node;
            node = node.parentElement;
        }

        return null;
    }

    // === Data flow ===

    /**
     * Wires the debounced search: each term fetches page 1 (filtered when non-empty),
     * cancelling any in-flight request.
     *
     * @returns {void}
     */
    private initSearch(): void {
        this.search$
            .pipe(
                debounceTime(SEARCH_DEBOUNCE_MS),
                tap((term) => {
                    this.searchTerm = term.trim();
                    this.searchActive.set(this.searchTerm.length > 0);
                    this.loading.set(true);
                }),
                switchMap(() =>
                    this.fetcher()({
                        page: 1,
                        limit: this.pageSize(),
                        search: this.searchTerm,
                    }).pipe(catchError(() => of({ options: [], hasNextPage: false }))),
                ),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((result) => {
                this.loading.set(false);
                this.page = 1;
                this.hasNextPage = result.hasNextPage;
                this.baseOptions.set(result.options);
            });
    }

    /**
     * Loads the first (default, unfiltered) page.
     *
     * @returns {void}
     */
    private loadFirstPage(): void {
        this.searchActive.set(false);
        this.searchTerm = '';
        this.loading.set(true);
        this.firstPageSub?.unsubscribe();

        this.firstPageSub = this.fetcher()({ page: 1, limit: this.pageSize(), search: '' })
            .pipe(
                takeUntilDestroyed(this.destroyRef),
                catchError(() => of({ options: [], hasNextPage: false })),
            )
            .subscribe((result) => {
                this.loading.set(false);
                this.page = 1;
                this.hasNextPage = result.hasNextPage;
                this.baseOptions.set(result.options);
            });
    }

    /**
     * Fetches and appends the next page (deduped) when more pages exist.
     *
     * @returns {void}
     */
    private loadMore(): void {
        if (this.isLoadingMore || !this.hasNextPage) return;

        this.isLoadingMore = true;
        this.showLoader();

        this.fetcher()({ page: this.page + 1, limit: this.pageSize(), search: this.searchTerm })
            .pipe(
                takeUntilDestroyed(this.destroyRef),
                // A failed page isn't the end of the list: keep `page` and `hasNextPage` as they
                // were, so scrolling to the bottom again tries the same page once more.
                catchError(() => of(null)),
            )
            .subscribe((result) => {
                this.isLoadingMore = false;
                this.hideLoader();
                if (!result) return;
                this.page += 1;
                // An empty page is the end, whatever the API claims, so a backend that keeps
                // reporting a next page can't send the list into an endless fetch loop.
                this.hasNextPage = result.hasNextPage && result.options.length > 0;
                // Plain concat — no value-dedup, so entries that legitimately share a value
                // (e.g. same city name in different states) are preserved. The pinned
                // selection lives only in `displayOptions`, so it can't double here.
                this.baseOptions.update((prev) => [...prev, ...result.options]);
            });
    }

    /**
     * Clears any active search and restores the default list (through the debounced stream,
     * so it also supersedes a keystroke still pending). No-op when nothing is filtered.
     *
     * @returns {void}
     */
    private resetSearch(): void {
        if (!this.hasSearchInput && !this.searchTerm) return;
        this.hasSearchInput = false;
        this.search$.next('');
    }

    // === Infinite-scroll plumbing ===

    /**
     * Attaches the near-bottom scroll listener, retrying across frames until the dropdown
     * element has rendered.
     *
     * @param attempts - Internal retry counter.
     * @returns {void}
     */
    private attachScroll(attempts = 0): void {
        const el = this.findScrollEl();
        if (!el) {
            if (attempts < 10) requestAnimationFrame(() => this.attachScroll(attempts + 1));
            return;
        }
        if (el === this.scrollEl) return;
        this.detachScroll();
        this.scrollEl = el;
        el.addEventListener('scroll', this.onScroll, { passive: true });
    }

    /**
     * Resolves the dropdown's scrollable element.
     *
     * @returns The scroll container, or `null` when the dropdown is not rendered.
     */
    private findScrollEl(): HTMLElement | null {
        const fromRef = this.autocomplete()?.dropdownRef()?.nativeElement as
            HTMLElement | undefined;
        if (fromRef) return fromRef;
        return this.el.nativeElement.querySelector<HTMLElement>('.autocomplete__dropdown');
    }

    /**
     * Removes the scroll listener and any injected loader.
     *
     * @returns {void}
     */
    private detachScroll(): void {
        this.hideLoader();
        if (!this.scrollEl) return;
        this.scrollEl.removeEventListener('scroll', this.onScroll);
        this.scrollEl = null;
    }

    /**
     * Loads the next page once the dropdown is scrolled near its bottom.
     *
     * @returns {void}
     */
    private onScroll = (): void => {
        const el = this.scrollEl;
        if (!el) return;
        if (el.scrollTop + el.clientHeight >= el.scrollHeight - this.scrollThreshold()) {
            this.loadMore();
        }
    };

    /**
     * Appends an animated spinner row below the last option while a page loads.
     *
     * @returns {void}
     */
    private showLoader(): void {
        const host = this.scrollEl;
        if (!host || this.loaderEl) return;
        this.loaderEl = appendScrollLoader(host);
    }

    /**
     * Removes the injected loader row, if present.
     *
     * @returns {void}
     */
    private hideLoader(): void {
        removeScrollLoader(this.loaderEl);
        this.loaderEl = null;
    }
}
