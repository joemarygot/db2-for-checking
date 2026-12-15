/** Angular Imports */
import { NgClass, NgTemplateOutlet } from '@angular/common';
import {
    Component,
    DestroyRef,
    ElementRef,
    HostListener,
    OnInit,
    computed,
    inject,
    input,
    output,
    signal,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { catchError, forkJoin, of } from 'rxjs';

/** Core Imports */
import {
    ApiAppCategory,
    ApiAppRegistry,
    ApiRegistryApp,
    AppSwitcherOpenIn,
    AppSwitcherUser,
    AppSwitcherVariant,
    UIAppGroup,
} from '@core/services/app-switcher/app-switcher.interfaces';
import { AppSwitcherService } from '@core/services/app-switcher/app-switcher.service';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';

/** Local Imports */
import { APP_SWITCHER_GLYPH_CELLS, AppSwitcherGlyphCell } from './app-switcher.constants';

/**
 * Header icon that opens a panel for jumping to any other NTV360 app.
 *
 * @remarks Fed by the app registry API (served by the mock backend for now). Pinned apps are
 * saved through the API so they follow the user from app to app.
 */
@Component({
    selector: 'app-switcher',
    standalone: true,
    imports: [FormsModule, NgClass, NgTemplateOutlet],
    templateUrl: './app-switcher.component.html',
    styleUrl: './app-switcher.component.scss',
})
export class AppSwitcherComponent implements OnInit {
    private appSwitcherService = inject(AppSwitcherService);
    private destroyRef = inject(DestroyRef);
    private el = inject(ElementRef<HTMLElement>);

    /** Id of the app that hosts the switcher; marked "You're here". */
    public currentAppId = input.required<string>();

    /** Signed-in user shown in the account strip. */
    public user = input.required<AppSwitcherUser>();

    /** Layout of the panel. */
    public variant = input<AppSwitcherVariant>('grid');

    /** How a picked app opens. */
    public openIn = input<AppSwitcherOpenIn>('same-tab');

    /** Bundled list used if the registry API is down. */
    public fallbackApps = input<ApiRegistryApp[]>([]);

    /** Emitted with the picked app, for analytics or unsaved-changes prompts. */
    public appSelected = output<ApiRegistryApp>();

    /** Emitted with the pinned app ids after they change. */
    public favoritesChanged = output<string[]>();

    /** Search box inside the panel. */
    public searchRef = viewChild<ElementRef<HTMLInputElement>>('searchRef');

    /** Panel that holds the app tiles. */
    public panelRef = viewChild<ElementRef<HTMLElement>>('panelRef');

    /** Header icon that opens the panel. */
    public triggerRef = viewChild<ElementRef<HTMLButtonElement>>('triggerRef');

    /** Squares of the header icon. */
    public glyphCells: AppSwitcherGlyphCell[] = APP_SWITCHER_GLYPH_CELLS;

    /** Reference to icon constants. */
    public icons = SVG_ICONS;

    /** Path to the SVG sprite file. */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /** Whether the panel is open. */
    public isOpen = signal<boolean>(false);

    /** Whether the registry request is running. */
    public isLoading = signal<boolean>(true);

    /** Whether the registry could not be loaded and the bundled list is shown. */
    public isOffline = signal<boolean>(false);

    /** Whether tiles pin and unpin instead of opening apps. */
    public isEditing = signal<boolean>(false);

    /** Text typed in the search box. */
    public searchTerm = signal<string>('');

    /** Categories and apps from the registry. */
    public registry = signal<ApiAppRegistry>({ categories: [], apps: [], defaultFavorites: [] });

    /** Pinned app ids, in order. */
    public favoriteIds = signal<string[]>([]);

    /** Pinned apps that match the search, in pinned order. */
    public favoriteApps = computed<ApiRegistryApp[]>(() => {
        const appsById = new Map(this.registry().apps.map((app) => [app.id, app]));
        return this.favoriteIds()
            .map((id) => appsById.get(id))
            .filter((app): app is ApiRegistryApp => !!app && this.matches(app));
    });

    /** Apps that match the search, grouped by category in the fixed category order. */
    public groups = computed<UIAppGroup[]>(() => {
        const { categories, apps } = this.registry();
        return [...categories]
            .sort((a, b) => a.order - b.order)
            .map((category) => ({
                id: category.id,
                name: category.name,
                apps: apps
                    .filter((app) => app.category === category.id && this.matches(app))
                    .sort((a, b) => a.order - b.order),
            }))
            .filter((group) => group.apps.length > 0);
    });

    /** Total number of apps the user can open. */
    public totalApps = computed<number>(() => this.registry().apps.length);

    /** Whether the search matches nothing. */
    public hasNoResults = computed<boolean>(
        () => this.groups().length === 0 && this.favoriteApps().length === 0,
    );

    ngOnInit(): void {
        this.loadRegistry();
    }

    /** Loads the registry and favorites, falling back to the bundled list on failure. */
    private loadRegistry(): void {
        forkJoin({
            registry: this.appSwitcherService.getRegistry(),
            favorites: this.appSwitcherService.getFavorites(),
        })
            .pipe(
                catchError(() => of(null)),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((result) => {
                if (result) {
                    this.registry.set(result.registry);
                    this.favoriteIds.set(
                        result.favorites.appIds.length
                            ? result.favorites.appIds
                            : result.registry.defaultFavorites,
                    );
                } else {
                    this.applyFallback();
                }
                this.isLoading.set(false);
            });
    }

    /** Shows the bundled fallback list when the registry is unreachable. */
    private applyFallback(): void {
        const apps = this.fallbackApps();
        const categories: ApiAppCategory[] = [...new Set(apps.map((app) => app.category))].map(
            (id, index) => ({ id, name: id.charAt(0).toUpperCase() + id.slice(1), order: index }),
        );
        this.registry.set({ categories, apps, defaultFavorites: [] });
        this.isOffline.set(true);
    }

    /**
     * Tests an app against the search text by name and category.
     *
     * @param app - App to test.
     * @returns True when the app matches or the search is empty.
     */
    private matches(app: ApiRegistryApp): boolean {
        const term = this.searchTerm().trim().toLowerCase();
        if (!term) return true;
        const category = this.registry().categories.find((c) => c.id === app.category);
        return (
            app.name.toLowerCase().includes(term) ||
            (category?.name.toLowerCase().includes(term) ?? false)
        );
    }

    /**
     * Builds the avatar letters of an app tile.
     *
     * @param app - App to describe.
     * @returns Up to two capital letters.
     */
    public initialsOf(app: ApiRegistryApp): string {
        const words = app.name.split(' ');
        const meaningful = words.filter((word) => !/^(ntv360|x|&)$/i.test(word));
        return (meaningful.length ? meaningful : words)
            .slice(0, 2)
            .map((word) => word.charAt(0))
            .join('')
            .toUpperCase();
    }

    /**
     * Tells whether an app is pinned.
     *
     * @param app - App to test.
     * @returns True when the app is in the favorites.
     */
    public isFavorite(app: ApiRegistryApp): boolean {
        return this.favoriteIds().includes(app.id);
    }

    /** Opens or closes the panel. */
    public toggle(): void {
        if (this.isOpen()) {
            this.close();
        } else {
            this.open();
        }
    }

    /** Opens the panel and focuses the search box. */
    public open(): void {
        this.isOpen.set(true);
        setTimeout(() => this.searchRef()?.nativeElement.focus());
    }

    /** Closes the panel, clears the search and returns focus to the header icon. */
    public close(): void {
        if (!this.isOpen()) return;
        this.isOpen.set(false);
        this.isEditing.set(false);
        this.searchTerm.set('');
        this.triggerRef()?.nativeElement.focus();
    }

    /** Switches Edit mode on or off. */
    public toggleEdit(): void {
        this.isEditing.update((value) => !value);
    }

    /**
     * Handles a tile click: pins or unpins in Edit mode, otherwise opens the app.
     *
     * @param app - Clicked app.
     */
    public onTileClick(app: ApiRegistryApp): void {
        if (this.isEditing()) {
            this.toggleFavorite(app);
            return;
        }
        this.appSelected.emit(app);
        if (app.id === this.currentAppId()) {
            this.close();
            return;
        }
        if (this.openIn() === 'new-tab') {
            window.open(app.url, '_blank', 'noopener');
        } else {
            window.location.assign(app.url);
        }
        this.close();
    }

    /**
     * Pins or unpins an app and saves the new list.
     *
     * @param app - App to pin or unpin.
     */
    private toggleFavorite(app: ApiRegistryApp): void {
        const previous = this.favoriteIds();
        const next = this.isFavorite(app)
            ? previous.filter((id) => id !== app.id)
            : [...previous, app.id];
        this.favoriteIds.set(next);
        this.appSwitcherService
            .saveFavorites({ appIds: next })
            .pipe(
                catchError(() => {
                    this.favoriteIds.set(previous);
                    return of(null);
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((saved) => {
                if (saved) this.favoritesChanged.emit(saved.appIds);
            });
    }

    /**
     * Updates the search text.
     *
     * @param value - New text.
     */
    public onSearch(value: string): void {
        this.searchTerm.set(value);
    }

    /**
     * Closes the panel when a click lands outside the switcher.
     *
     * @param event - Document click.
     */
    @HostListener('document:click', ['$event'])
    public onDocumentClick(event: MouseEvent): void {
        if (this.isOpen() && !this.el.nativeElement.contains(event.target)) this.close();
    }

    /**
     * Handles global shortcuts: Ctrl/Cmd + K for the palette, `/` for search, Esc to close.
     *
     * @param event - Key press.
     */
    @HostListener('document:keydown', ['$event'])
    public onKeydown(event: KeyboardEvent): void {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
            if (this.variant() === 'palette') {
                event.preventDefault();
                this.toggle();
            }
            return;
        }
        if (!this.isOpen()) return;
        if (event.key === 'Escape') {
            this.close();
            return;
        }
        const target = event.target as HTMLElement;
        const isTyping = target.tagName === 'INPUT';
        if (event.key === '/' && !isTyping) {
            event.preventDefault();
            this.searchRef()?.nativeElement.focus();
            return;
        }
        if (event.key.startsWith('Arrow')) this.moveFocus(event);
    }

    /**
     * Moves focus between tiles with the arrow keys.
     *
     * @param event - Arrow key press.
     */
    private moveFocus(event: KeyboardEvent): void {
        const tiles = Array.from(
            this.panelRef()?.nativeElement.querySelectorAll<HTMLElement>('[data-app-tile]') ?? [],
        );
        if (!tiles.length) return;
        const current = tiles.indexOf(document.activeElement as HTMLElement);
        const columns = this.variant() === 'grid' ? 4 : 1;
        const step: Record<string, number> = {
            ArrowRight: 1,
            ArrowLeft: -1,
            ArrowDown: columns,
            ArrowUp: -columns,
        };
        const delta = step[event.key] ?? 0;
        if (!delta) return;
        event.preventDefault();
        const next = current === -1 ? 0 : Math.min(Math.max(current + delta, 0), tiles.length - 1);
        tiles[next].focus();
    }
}
