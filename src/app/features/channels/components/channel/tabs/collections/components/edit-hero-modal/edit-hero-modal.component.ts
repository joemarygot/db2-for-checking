/** Angular Imports */
import { NgTemplateOutlet } from '@angular/common';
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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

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
import {
    catchError,
    EMPTY,
    forkJoin,
    map,
    Observable,
    of,
    shareReplay,
    Subscription,
    take,
} from 'rxjs';

/** Core Imports */
import { ChannelService } from '@core';
import { ApiContentChannel } from '@core/services/channels/channel-library.interfaces';
import { ChannelLibraryService } from '@core/services/channels/channel-library.service';

/** Shared Imports */
import { SearchbarComponent } from '@shared/components/searchbar/searchbar.component';
import { SUB_STEPPER_CONFIG } from '@shared/constants/stepper.constant';
import { withLoading } from '@shared/utils';

/** Local Imports */
import { GenreObject } from '@features/channels/components/channel/channels-list/channels-list.interfaces';
import {
    EDIT_HERO_CONTENT_SEARCH_FIELD,
    EDIT_HERO_CONTENT_SKELETONS,
    EDIT_HERO_CONTENT_SORT_BY,
    EDIT_HERO_CONTENT_SORT_ORDER,
    EDIT_HERO_CONTENTS_PAGE_SIZE,
    EDIT_HERO_MODAL_WIDTH,
    EDIT_HERO_PRIMARY_BUTTON,
    EDIT_HERO_SECONDARY_BUTTON,
    EDIT_HERO_SECONDARY_TEXT_COLOR,
    EDIT_HERO_STEPS,
    HERO_MAX_CONTENTS,
} from '../../collections.constants';
import { UIGenreTag, UIHeroContentOption } from '../../collections.interfaces';
import { toContentGenreTag, toGenreList, toHeroContentOption } from '../../collections.utils';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/**
 * Two-step hero editor (Figma "Edit Hero Modal"): select up to {@link HERO_MAX_CONTENTS}
 * channel library contents, then preview them before saving.
 *
 * @description
 * Contents come from `GET /api/channel-library`, newest first, a page at a time via "Show More".
 * Each card's genre tag is the genre of the first channel holding the content. Owns the selection
 * only — the parent saves it, toggling {@link isSaving} while it runs.
 *
 * @example
 * <app-edit-hero-modal
 *     [isVisible]="showEditHero()"
 *     [isSaving]="isSavingHero()"
 *     (save)="confirmHeroChange($event)"
 *     (modalClose)="showEditHero.set(false)" />
 */
@Component({
    selector: 'app-edit-hero-modal',
    standalone: true,
    imports: [ModalCloseComponent, Button, Modal, NgTemplateOutlet, SearchbarComponent, Skeleton, Stepper],
    templateUrl: './edit-hero-modal.component.html',
    styleUrl: './edit-hero-modal.component.scss',
})
export class EditHeroModalComponent {
    /** Channel library API — the content list and each content's channels */
    private channelLibraryService = inject(ChannelLibraryService);

    /** Channels API — the genre catalogue */
    private channelService = inject(ChannelService);

    /** Teardown for every subscription */
    private destroyRef = inject(DestroyRef);

    /** Whether the modal is visible */
    public isVisible = input.required<boolean>();

    /** Whether the parent's save request is in flight; drives Save Hero's spinner */
    public isSaving = input<boolean>(false);

    /** Emits the selected content ids, in preview order */
    public save = output<string[]>();

    /** Emits when the modal is dismissed */
    public modalClose = output<void>();

    /** Width handed to the pantry modal */
    public modalWidth: string = EDIT_HERO_MODAL_WIDTH;

    /** Wizard steps */
    public steps: StepData[] = EDIT_HERO_STEPS;

    /** Stepper look — labels only, not clickable (Next/Previous drive it) */
    public stepperConfig: StepperConfig = {
        ...SUB_STEPPER_CONFIG,
        clickable: false,
        showDescriptions: false,
        size: 'md',
    };

    /** Look of Next / Save Hero */
    public primaryButton: Partial<ButtonConfig> = EDIT_HERO_PRIMARY_BUTTON;

    /** Look of Previous */
    public secondaryButton: Partial<ButtonConfig> = EDIT_HERO_SECONDARY_BUTTON;

    /** Label colour of Previous */
    public secondaryTextColor: string = EDIT_HERO_SECONDARY_TEXT_COLOR;

    /** Placeholder tiles for the first content page */
    public contentSkeletons: number[] = EDIT_HERO_CONTENT_SKELETONS;

    /** Most contents the hero can hold */
    public maxContents: number = HERO_MAX_CONTENTS;

    /** Active step: `0` select assets, `1` preview */
    public currentStep = signal<number>(0);

    /** Bumped on every open; keys the searchbar so it mounts empty each time */
    public openCount = signal<number>(0);

    /** Contents loaded so far */
    public contents = signal<UIHeroContentOption[]>([]);

    /** Contents matching the search, for "Showing N of M" */
    public totalContents = signal<number>(0);

    /** Whether the API has contents past the loaded pages */
    public hasMoreContents = signal<boolean>(false);

    /** Whether the first content page is loading */
    public isLoadingContents = signal<boolean>(false);

    /** Whether a "Show More" content page is loading */
    public isLoadingMoreContents = signal<boolean>(false);

    /** Genre tag per content id; `null` when its channels have no genre */
    public genreTags = signal<Record<string, UIGenreTag | null>>({});

    /** Selected contents, in selection order */
    public selectedContents = signal<UIHeroContentOption[]>([]);

    /** Ids of the selected contents, for the cards' checked state */
    public selectedContentIds = computed<Set<string>>(
        () => new Set(this.selectedContents().map((content) => content.id)),
    );

    /** Whether the hero is full — unselected cards stop accepting clicks */
    public isContentLimitReached = computed<boolean>(
        () => this.selectedContents().length >= HERO_MAX_CONTENTS,
    );

    /** Search term typed into "Search Channel Content" */
    private searchTerm = signal<string>('');

    /** Last content page fetched */
    private contentPage: number = 1;

    /** In-flight first content page, cancelled when a newer search starts */
    private firstPageSub: Subscription | null = null;

    /** Genre catalogue, fetched once */
    private genres$: Observable<GenreObject[]> = this.channelService.getGenres().pipe(
        map(toGenreList),
        catchError(() => of<GenreObject[]>([])),
        shareReplay(1),
    );

    constructor() {
        effect(() => {
            if (!this.isVisible()) return;
            untracked(() => {
                this.openCount.update((n) => n + 1);
                this.currentStep.set(0);
                this.selectedContents.set([]);
                this.searchTerm.set('');
                this.loadFirstContentPage();
            });
        });
    }

    /**
     * Applies the "Search Channel Content" term and reloads the first page.
     *
     * @param term - Term emitted by the searchbar.
     */
    public onSearch(term: string): void {
        this.searchTerm.set(term.trim());
        this.loadFirstContentPage();
    }

    /**
     * Selects or deselects a content. A new selection is ignored once the hero is full.
     *
     * @param content - The clicked card.
     */
    public toggleContent(content: UIHeroContentOption): void {
        if (this.selectedContentIds().has(content.id)) {
            this.removeContent(content.id);
            return;
        }
        if (this.isContentLimitReached()) return;
        this.selectedContents.update((selected) => [...selected, content]);
    }

    /**
     * Deselects a content.
     *
     * @param contentId - The content to drop.
     */
    public removeContent(contentId: string): void {
        this.selectedContents.update((selected) => selected.filter((c) => c.id !== contentId));
    }

    /** Fetches the next content page and appends it */
    public showMoreContents(): void {
        if (!this.hasMoreContents() || this.isLoadingContents() || this.isLoadingMoreContents()) {
            return;
        }
        this.fetchContentPage(this.contentPage + 1);
    }

    /** Moves to the preview once at least one content is selected */
    public onNext(): void {
        if (this.selectedContents().length > 0) this.currentStep.set(1);
    }

    /** Returns to "Select Assets", keeping every selection; the remounted search starts empty */
    public onPrevious(): void {
        this.currentStep.set(0);
        if (!this.searchTerm()) return;
        this.searchTerm.set('');
        this.loadFirstContentPage();
    }

    /** Emits the selected content ids in preview order for the parent to save */
    public onSave(): void {
        const contentIds: string[] = this.selectedContents().map((content) => content.id);
        if (contentIds.length === 0 || this.isSaving()) return;
        this.save.emit(contentIds);
    }

    /** Dismisses the modal */
    public onClose(): void {
        if (this.isSaving()) return;
        this.modalClose.emit();
    }

    /** Replaces the grid with the first page for the current search */
    private loadFirstContentPage(): void {
        this.firstPageSub?.unsubscribe();
        this.contents.set([]);
        this.hasMoreContents.set(false);
        this.firstPageSub = this.fetchContentPage(1);
    }

    /**
     * Fetches one page of contents and appends it.
     *
     * @param page - The page to fetch.
     * @returns The request's subscription.
     */
    private fetchContentPage(page: number): Subscription {
        const term: string = this.searchTerm();

        return this.channelLibraryService
            .getContents({
                page,
                limit: EDIT_HERO_CONTENTS_PAGE_SIZE,
                sortBy: EDIT_HERO_CONTENT_SORT_BY,
                sortOrder: EDIT_HERO_CONTENT_SORT_ORDER,
                ...(term
                    ? { filters: { [EDIT_HERO_CONTENT_SEARCH_FIELD]: { _ilike: term } } }
                    : {}),
            })
            .pipe(
                withLoading(page === 1 ? this.isLoadingContents : this.isLoadingMoreContents),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((response) => {
                const options: UIHeroContentOption[] = response.data.map(toHeroContentOption);

                this.contents.update((loaded) => (page === 1 ? options : [...loaded, ...options]));
                this.contentPage = page;
                this.hasMoreContents.set(response.meta?.pagination?.hasNextPage ?? false);
                this.totalContents.set(
                    response.meta?.pagination?.totalCount ?? this.contents().length,
                );
                options.forEach((option) => this.loadGenreTag(option.id));
            });
    }

    /**
     * Loads a content's genre tag from the channels holding it, unless already loaded.
     *
     * @param contentId - The content id.
     */
    private loadGenreTag(contentId: string): void {
        if (contentId in this.genreTags()) return;
        this.genreTags.update((tags) => ({ ...tags, [contentId]: null }));

        forkJoin({
            genres: this.genres$.pipe(take(1)),
            channels: this.channelLibraryService
                .getContentsInChannels(contentId)
                .pipe(catchError(() => of<ApiContentChannel[]>([]))),
        })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(({ genres, channels }) =>
                this.genreTags.update((tags) => ({
                    ...tags,
                    [contentId]: toContentGenreTag(channels, genres),
                })),
            );
    }
}
