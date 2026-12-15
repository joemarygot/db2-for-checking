/** Angular Imports */
import {
    Component,
    computed,
    DestroyRef,
    effect,
    inject,
    input,
    output,
    signal,
    untracked,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';

/** Third Party Imports */
import {
    Button,
    ButtonConfig,
    Modal,
    Skeleton,
    StepData,
    Stepper,
    StepperConfig,
} from '@ntv360/component-pantry';
import { catchError, EMPTY, Subscription } from 'rxjs';

/** Core Imports */
import { ChannelService } from '@core';

/** Shared Imports */
import { EmptyComponent } from '@shared/components/empty/empty.component';
import { SearchbarComponent } from '@shared/components/searchbar/searchbar.component';
import { SUB_STEPPER_CONFIG } from '@shared/constants/stepper.constant';
import { Logger, withLoading } from '@shared/utils';

/** Local Imports */
import {
    ADD_CHANNELS_MODAL_WIDTH,
    ADD_CHANNELS_PAGE_SIZE,
    ADD_CHANNELS_PRIMARY_BUTTON,
    ADD_CHANNELS_SCROLL_THRESHOLD_PX,
    ADD_CHANNELS_SECONDARY_BUTTON,
    ADD_CHANNELS_SECONDARY_TEXT_COLOR,
    ADD_CHANNELS_SKELETONS,
    ADD_CHANNELS_SORT_BY,
    ADD_CHANNELS_STEPS,
} from './add-channels-modal.constants';
import { AddChannelOption, AddChannelsEmptyState } from './add-channels-modal.interfaces';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/**
 * Two-step channel picker: select channels from a searchable grid, then confirm them.
 *
 * @description
 * Lists every channel through `GET /api/channels`, a page at a time as the grid scrolls, and
 * hides the ones in {@link excludedChannelIds}. Owns the selection only — the parent decides
 * what "add" means and performs it, toggling {@link isSubmitting} while it runs.
 *
 * @example
 * <app-add-channels-modal
 *     [isVisible]="showAddChannels()"
 *     [excludedChannelIds]="collectionChannelIds()"
 *     [isSubmitting]="isAddingChannels()"
 *     (confirm)="onAddChannels($event)"
 *     (modalClose)="showAddChannels.set(false)" />
 */
@Component({
    selector: 'app-add-channels-modal',
    standalone: true,
    imports: [ModalCloseComponent, Button, EmptyComponent, Modal, SearchbarComponent, Skeleton, Stepper],
    templateUrl: './add-channels-modal.component.html',
    styleUrl: './add-channels-modal.component.scss',
})
export class AddChannelsModalComponent {
    /** Channels API — the paged channel list */
    private channelService = inject(ChannelService);

    /** Teardown for every subscription */
    private destroyRef = inject(DestroyRef);

    /** Whether the modal is visible */
    public isVisible = input.required<boolean>();

    /** Channels already in the target (e.g. the collection), left out of the picker */
    public excludedChannelIds = input<string[]>([]);

    /** Whether the parent's add request is in flight; drives the confirm button's spinner */
    public isSubmitting = input<boolean>(false);

    /** Emits the picked channel ids, in the order they were picked */
    public confirm = output<string[]>();

    /** Emits when the modal is dismissed */
    public modalClose = output<void>();

    /** Width handed to the pantry modal */
    public modalWidth: string = ADD_CHANNELS_MODAL_WIDTH;

    /** Wizard steps */
    public steps: StepData[] = ADD_CHANNELS_STEPS;

    /** Stepper look — labels only, not clickable (Next/Previous drive it) */
    public stepperConfig: StepperConfig = {
        ...SUB_STEPPER_CONFIG,
        clickable: false,
        showDescriptions: false,
        size: 'md',
    };

    /** Look of Next / Add Channels */
    public primaryButton: Partial<ButtonConfig> = ADD_CHANNELS_PRIMARY_BUTTON;

    /** Look of Previous */
    public secondaryButton: Partial<ButtonConfig> = ADD_CHANNELS_SECONDARY_BUTTON;

    /** Label colour of Previous */
    public secondaryTextColor: string = ADD_CHANNELS_SECONDARY_TEXT_COLOR;

    /** Placeholder tiles for the first page */
    public skeletons: number[] = ADD_CHANNELS_SKELETONS;

    /** Active step: `0` select, `1` preview */
    public currentStep = signal<number>(0);

    /** Bumped on every open; keys the searchbar so it mounts empty each time */
    public openCount = signal<number>(0);

    /** Channels loaded so far, before exclusion */
    private loadedChannels = signal<AddChannelOption[]>([]);

    /** Channels shown in the picker — loaded ones minus the excluded */
    public channels = computed<AddChannelOption[]>(() => {
        const excluded: Set<string> = new Set(this.excludedChannelIds());
        return this.loadedChannels().filter((channel) => !excluded.has(channel.id));
    });

    /** Picked channels, in pick order */
    public selectedChannels = signal<AddChannelOption[]>([]);

    /** Ids of the picked channels, for the tiles' checked state */
    public selectedIds = computed<Set<string>>(
        () => new Set(this.selectedChannels().map((channel) => channel.id)),
    );

    /** Whether the first page is loading */
    public isLoading = signal<boolean>(false);

    /** Whether a further page is loading */
    public isLoadingMore = signal<boolean>(false);

    /** Search term typed into "Search Channel" */
    private searchTerm = signal<string>('');

    /**
     * Empty-grid copy: a search with no matches, every loaded channel already in the target,
     * or no channels at all.
     */
    public emptyState = computed<AddChannelsEmptyState>(() => {
        const term: string = this.searchTerm();
        if (term) {
            return {
                title: 'No Matching Channels',
                description: `Nothing matches “${term}”. Try a different channel name.`,
            };
        }
        if (this.loadedChannels().length > 0) {
            return {
                title: 'All Channels Added',
                description: 'Every available channel has already been added.',
            };
        }
        return {
            title: 'No Channels Yet',
            description: 'Create a channel first, then come back to add it here.',
        };
    });

    /** Last page fetched */
    private page: number = 1;

    /** Whether the API reported more pages */
    private hasMore: boolean = false;

    /** In-flight first-page request, cancelled when a newer search starts */
    private firstPageSub: Subscription | null = null;

    constructor() {
        // Each open starts fresh: step one, no selection, no search, first page reloaded.
        effect(() => {
            if (!this.isVisible()) return;
            untracked(() => {
                this.openCount.update((n) => n + 1);
                this.currentStep.set(0);
                this.selectedChannels.set([]);
                this.searchTerm.set('');
                this.loadFirstPage();
            });
        });

        toObservable(this.searchTerm)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(() => {
                if (this.isVisible()) this.loadFirstPage();
            });
    }

    /**
     * Applies the debounced search term.
     *
     * @param term - Term emitted by the searchbar.
     */
    public onSearch(term: string): void {
        this.searchTerm.set(term.trim());
    }

    /**
     * Picks or un-picks a channel.
     *
     * @param channel - The clicked tile.
     */
    public toggleChannel(channel: AddChannelOption): void {
        this.selectedChannels.update((selected) =>
            selected.some((c) => c.id === channel.id)
                ? selected.filter((c) => c.id !== channel.id)
                : [...selected, channel],
        );
    }

    /**
     * Loads the next page once the grid is scrolled near its bottom.
     *
     * @param event - Scroll event from the grid container.
     */
    public onGridScroll(event: Event): void {
        const el: EventTarget | null = event.target;
        if (!(el instanceof HTMLElement)) return;

        const remaining: number = el.scrollHeight - el.scrollTop - el.clientHeight;
        if (remaining > ADD_CHANNELS_SCROLL_THRESHOLD_PX) return;
        if (!this.hasMore || this.isLoading() || this.isLoadingMore()) return;

        this.fetchPage(this.page + 1);
    }

    /** Moves to the Preview step. */
    public onNext(): void {
        if (this.selectedChannels().length === 0) return;
        this.currentStep.set(1);
    }

    /** Returns to the Select step, keeping the selection. */
    public onPrevious(): void {
        this.currentStep.set(0);
    }

    /** Emits the picked ids for the parent to add. */
    public onConfirm(): void {
        const ids: string[] = this.selectedChannels().map((channel) => channel.id);
        if (ids.length === 0 || this.isSubmitting()) return;
        this.confirm.emit(ids);
    }

    /** Dismisses the modal. */
    public onClose(): void {
        if (this.isSubmitting()) return;
        this.modalClose.emit();
    }

    /** Replaces the grid with the first page for the current search. */
    private loadFirstPage(): void {
        this.firstPageSub?.unsubscribe();
        this.loadedChannels.set([]);
        this.hasMore = false;
        this.firstPageSub = this.fetchPage(1);
    }

    /**
     * Fetches one page of channels and appends it.
     *
     * @param page - The page to fetch.
     * @returns The request's subscription.
     */
    private fetchPage(page: number): Subscription {
        const term: string = this.searchTerm();

        return this.channelService
            .getChannels({
                page,
                limit: ADD_CHANNELS_PAGE_SIZE,
                sortBy: ADD_CHANNELS_SORT_BY,
                sortOrder: 'ASC',
                ...(term ? { filters: { channelName: { _ilike: term } } } : {}),
            })
            .pipe(
                withLoading(page === 1 ? this.isLoading : this.isLoadingMore),
                catchError((err: unknown) => {
                    Logger.error('AddChannelsModalComponent', 'Failed to load channels:', err);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((response) => {
                const options: AddChannelOption[] = response.data.map((channel) => ({
                    id: channel.channelId,
                    name: channel.channelName,
                    thumbnail: channel.thumbnailUrl ?? '',
                }));

                this.loadedChannels.update((loaded) =>
                    page === 1 ? options : [...loaded, ...options],
                );
                this.page = page;
                this.hasMore = response.meta?.pagination?.hasNextPage ?? false;
            });
    }
}
