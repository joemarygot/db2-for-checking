/** Angular Imports */
import { CdkConnectedOverlay, CdkOverlayOrigin, ConnectedPosition } from '@angular/cdk/overlay';
import { Component, computed, ElementRef, input, output, signal, viewChild } from '@angular/core';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';

/** Local Imports */
import { UiScheduleOption } from '@features/playlists/utils/content-schedule.util';

/** Where the menu opens: below the button, or above it when there is no room. */
const MENU_POSITIONS: ConnectedPosition[] = [
    { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 4 },
    { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -4 },
];

/** Dropdown of schedules with an optional search box and `+ New` action. */
@Component({
    selector: 'app-schedule-picker',
    standalone: true,
    imports: [CdkConnectedOverlay, CdkOverlayOrigin],
    templateUrl: './schedule-picker.component.html',
    styleUrl: './schedule-picker.component.scss',
})
export class SchedulePickerComponent {
    /** Options in the list. */
    public options = input<UiScheduleOption[]>([]);

    /** Picked option id. */
    public value = input<string>('');

    /** Text on the button when nothing matches {@link value}. */
    public placeholder = input<string>('No Schedule');

    /** Whether the menu has a search box. */
    public searchable = input<boolean>(true);

    /** Whether the menu has a `+ New` action. */
    public showNew = input<boolean>(false);

    /** Prefix for the `data-testid` values. */
    public testId = input<string>('schedule-picker');

    /** Emits the picked option id. */
    public valueChange = output<string>();

    /** Emits when `+ New` is clicked. */
    public createNew = output<void>();

    /** Whether the menu is open. */
    public isOpen = signal<boolean>(false);

    /** Search text. */
    public query = signal<string>('');

    /** Menu width, matched to the button. */
    public menuWidth = signal<number>(0);

    /** Menu positions. */
    public readonly positions: ConnectedPosition[] = MENU_POSITIONS;

    /** Path to the global SVG sprite. */
    public readonly spritePath = 'assets/icons/icons-sprite.svg';

    /** Icon key map for `<use href>` references. */
    public readonly icons = SVG_ICONS;

    /** The button the menu hangs from. */
    private trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');

    /** The picked option. */
    public picked = computed<UiScheduleOption | undefined>(() =>
        this.options().find((option) => option.id === this.value()),
    );

    /** Options matching the search text. */
    public shownOptions = computed<UiScheduleOption[]>(() => {
        const term = this.query().trim().toLowerCase();
        return term
            ? this.options().filter((option) => option.name.toLowerCase().includes(term))
            : this.options();
    });

    /** Opens or closes the menu. */
    public toggle(): void {
        if (this.isOpen()) {
            this.close();
            return;
        }
        this.menuWidth.set(this.trigger().nativeElement.offsetWidth);
        this.isOpen.set(true);
    }

    /** Closes the menu and clears the search. */
    public close(): void {
        this.isOpen.set(false);
        this.query.set('');
    }

    /**
     * Picks an option and closes the menu.
     *
     * @param id - The option id.
     */
    public pick(id: string): void {
        this.close();
        this.valueChange.emit(id);
    }

    /** Closes the menu and asks for a new schedule. */
    public onNew(): void {
        this.close();
        this.createNew.emit();
    }

    /**
     * Updates the search text.
     *
     * @param event - The input event.
     */
    public onSearch(event: Event): void {
        this.query.set((event.target as HTMLInputElement).value);
    }

    /**
     * Closes the menu on a click outside it, ignoring the button itself.
     *
     * @param event - The click.
     */
    public onOutsideClick(event: MouseEvent): void {
        if (this.trigger().nativeElement.contains(event.target as Node)) return;
        this.close();
    }

    /**
     * Closes the menu on Escape.
     *
     * @param event - The key press.
     */
    public onKeydown(event: KeyboardEvent): void {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        this.close();
    }
}
