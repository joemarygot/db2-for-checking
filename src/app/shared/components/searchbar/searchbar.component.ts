import {
    Component,
    DestroyRef,
    effect,
    inject,
    input,
    OnInit,
    output,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime, filter, Subject } from 'rxjs';

import { Searchbar, SearchbarSize } from '@ntv360/component-pantry';
import { SVG_ICONS } from '@shared/constants';

@Component({
    selector: 'app-searchbar',
    imports: [Searchbar],
    templateUrl: './searchbar.component.html',
    styleUrl: './searchbar.component.scss',
})
export class SearchbarComponent implements OnInit {
    /** Destroy ref for subscription cleanup */
    private readonly destroyRef = inject(DestroyRef);

    /**
     * Reference to the underlying pantry searchbar.
     * Pantry no longer emits a value-change output; it exposes the current
     * value via its public `searchValue` signal, which we observe instead.
     */
    private readonly searchbarRef = viewChild.required(Searchbar);

    /** Previous value seen from the pantry searchbar, to skip no-op emissions. */
    private previousValue = '';

    /**
     * Subject for debouncing search input
     */
    private readonly searchSubject = new Subject<string>();

    constructor() {
        effect(() => {
            this.handleValueChange(this.searchbarRef().searchValue());
        });
    }

    /**
     * Debounce time in milliseconds
     */
    public debounceTime = input<number>(300);

    /**
     * Size of the searchbar
     */
    public size = input<SearchbarSize>('md');

    /**
     * Hide the outer search button
     */
    public hideOuterSearchButton = input<boolean>(true);

    /**
     * Show clear button
     */
    public showClearButton = input<boolean>(true);

    /**
     * Minimum characters required
     */
    public minCharacters = input<number>(3);

    /**
     * Placeholder text for searchbar
     */
    public placeholder = input<string>('Search...');

    /**
     * Seeds the underlying pantry searchbar's displayed value once, on first render (e.g. a
     * value restored from a URL query param). This is a one-time seed, not a two-way binding —
     * once the user types, the pantry searchbar owns its own value.
     */
    public initialValue = input<string>('');

    /**
     * Emits when the search input value changes (immediate)
     */
    public searchValueChange = output<string>();

    /**
     * Emits when search should be triggered (after debounce - user stops typing)
     */
    public searchTriggered = output<string>();

    /**
     * Reference to navbar icon constants.
     */
    public icons = SVG_ICONS;

    /**
     * Path to the SVG sprite file.
     */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /**
     * Current search value
     */
    public currentValue = '';

    /**
     * Right icon
     */
    public rightIcon = input<boolean>(false);

    /**
     * Hide elements for now
     */
    public isHiddenForNow = input<boolean>(true);

    /**
     * @public
     * @description Initializes debounced search trigger stream.
     * @returns void
     */
    public ngOnInit(): void {
        this.searchSubject
            .pipe(
                debounceTime(this.debounceTime()),
                // Drops a term still pending when clear() emptied the field.
                filter((value) => value === this.currentValue),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((value) => {
                this.searchTriggered.emit(value);
            });
    }

    /**
     * Whether Enter key behavior should be disabled.
     */
    public disableEnterKey = input<boolean>(false);

    /**
     * @public
     * @description Handles search value changes from ntv-searchbar's native input event.
     * @param event - The native input event from the searchbar
     * @returns void
     */
    public onSearchValueChange(event: Event): void {
        this.handleValueChange((event.target as HTMLInputElement).value);
    }

    /**
     * @public
     * @description Empties the input without emitting — a term still waiting on the debounce is
     * dropped too — for hosts that reset their own search state (e.g. removing a search chip) and
     * reload themselves.
     * @returns void
     */
    public clear(): void {
        this.previousValue = '';
        this.currentValue = '';
        this.searchbarRef().searchValue.set('');
    }

    /**
     * @private
     * @description Emits value changes from either the native input event or the
     * pantry `searchValue` signal, skipping duplicates so both paths stay in sync.
     * @param value - The new search value
     * @returns void
     */
    private handleValueChange(value: string): void {
        if (value === this.previousValue) {
            return;
        }
        this.previousValue = value;
        this.currentValue = value;
        this.searchValueChange.emit(value);
        this.searchSubject.next(value);
    }

    /**
     * @public
     * @description Prevents Enter key propagation for contexts that disable Enter-triggered search.
     * @param event - Enter key event
     * @returns void
     */
    public onEnterKey(event: Event): void {
        if (!this.disableEnterKey()) {
            return;
        }

        event.preventDefault();
        event.stopPropagation();
        if (
            'stopImmediatePropagation' in event &&
            typeof event.stopImmediatePropagation === 'function'
        ) {
            event.stopImmediatePropagation();
        }
    }
}
