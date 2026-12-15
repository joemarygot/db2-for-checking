/** Angular Imports */
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
    ChangeDetectionStrategy,
    ChangeDetectorRef,
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    input,
    NgZone,
    OnInit,
    PLATFORM_ID,
    Renderer2,
    signal,
    Type,
    viewChild,
    viewChildren,
} from '@angular/core';
import {
    AbstractControl,
    FormControl,
    FormGroup,
    ReactiveFormsModule,
    ValidationErrors,
    Validators,
} from '@angular/forms';
import { debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';

/** Core imports */
import { ChannelCreationStateService, type ChannelInformationState, ChannelService } from '@core';

/** Component imports */
import { Autocomplete, Button, Card, Input, ThumbnailTag, Toast } from '@ntv360/component-pantry';

/** Local Imports */
import { resolveChannelDefaultThumbnailUrl } from '@features/channels/channels.util';
import {
    ACCEPTED_THUMBNAIL_TYPES,
    CHANNEL_INFORMATION_TOASTS,
    DEFAULT_THUMBNAIL_NAME,
    DEFAULT_THUMBNAIL_PREVIEW_PATH,
    GENRE_LAYOUT_CONSTANTS,
    THUMBNAIL_DROPZONE_ACTIONS,
    THUMBNAIL_REJECTION_MESSAGES,
} from '@features/channels/constants';
import {
    ChannelInformationToast,
    ChannelInformationToastKey,
    GenreInfo,
    ThumbnailDropzoneAction,
    ThumbnailDropzoneActionKey,
} from '@features/channels/interfaces';
import { estimateGenrePillWidth, fitGenresToRow } from '@features/channels/utils';
import { AiImageModalComponent } from '@shared/components';
import { CHANNEL_FORM_FIELDS } from '@shared/constants/channel-about-form.constants';
import { CHANNEL_STEPS } from '@shared/constants/channel-steps.constant';
import { OverlayPopoverDirective } from '@shared/directives';
import {
    buildGenreChipColorRules,
    ImageFileRejection,
    validateStillImageFile,
} from '@shared/utils';
import { nameCharValidator } from '@shared/utils/name-validator.utils';

const components: Type<unknown>[] = [
    Button,
    Card,
    Input,
    Autocomplete,
    AiImageModalComponent,
    Toast,
    ThumbnailTag,
    OverlayPopoverDirective,
];

@Component({
    selector: 'app-channel-information',
    imports: [components, ReactiveFormsModule],
    templateUrl: './channel-information.component.html',
    styleUrl: './channel-information.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChannelInformationComponent implements OnInit {
    /**
     * @private
     * @description Rejects values that are empty after trimming whitespace.
     * @param control - Form control value to validate
     * @returns ValidationErrors when value is whitespace-only, otherwise null
     */
    private static requiredTrimmedValidator(
        control: AbstractControl<string | null>,
    ): ValidationErrors | null {
        const value = String(control.value ?? '');
        return value.trim().length > 0 ? null : { required: true };
    }

    /**
     * @private
     * @definition Returns true when a channel record is active (not soft-deleted).
     * @description Returns true when a channel record is active (not soft-deleted).
     * @param record - Raw channel record from API
     * @returns boolean
     */
    private isActiveChannelRecord(record: unknown): boolean {
        const deletedAt = (record as { deletedAt?: string | null | undefined })?.deletedAt;
        return deletedAt === null || deletedAt === undefined || String(deletedAt).trim() === '';
    }

    /**
     * @private
     * @definition Checks if API response contains at least one active duplicate name.
     * @description Checks if API response contains at least one active duplicate name.
     * @param records - Raw records returned by duplicate-name query
     * @returns boolean
     */
    private hasActiveDuplicate(records: unknown[]): boolean {
        return records.some((record) => this.isActiveChannelRecord(record));
    }

    /** Services */
    private readonly channelService = inject(ChannelService);

    /** State Service */
    private readonly stateService = inject(ChannelCreationStateService);
    /** Platform Id */
    private readonly platformId = inject(PLATFORM_ID);

    /** Document, used to mount the genre chip colour stylesheet */
    private readonly document = inject(DOCUMENT);

    /** Renderer used to create and remove the genre chip colour stylesheet */
    private readonly renderer = inject(Renderer2);

    /** Destroy reference used to remove the genre chip colour stylesheet */
    private readonly destroyRef = inject(DestroyRef);

    /** Stylesheet carrying one chip colour rule per genre, or null until genres load */
    private genreChipStyle: HTMLStyleElement | null = null;

    /** Whether this step is currently active/visible */
    public readonly isActive = input<boolean>(false);

    /** AI Image modal reference */
    public readonly aiImageModalRef = viewChild<AiImageModalComponent>('aiImageModalRef');

    /** Channel form */
    public readonly channelForm: FormGroup = new FormGroup({
        channelName: new FormControl('', [
            ChannelInformationComponent.requiredTrimmedValidator,
            Validators.maxLength(80),
            nameCharValidator(),
        ]),
        genre: new FormControl(''),
        description: new FormControl('', [Validators.maxLength(80)]),
        position: new FormControl<number | null>(null),
    });

    /** Channel form fields */
    public readonly channelFormFields = CHANNEL_FORM_FIELDS;

    /** Steps */
    public readonly steps = CHANNEL_STEPS;

    /** Action buttons rendered in the thumbnail drop target */
    public readonly dropzoneActions: ThumbnailDropzoneAction[] = THUMBNAIL_DROPZONE_ACTIONS;

    /** Validation toasts rendered by this step */
    public readonly toasts: ChannelInformationToast[] = CHANNEL_INFORMATION_TOASTS;

    /** Genre options for autocomplete, carrying each genre's chip colours from the API */
    public readonly genreOptions = signal<
        { value: string; label: string; bgColor?: string; textColor?: string }[]
    >([]);

    /** Thumbnail image URL - computed from state */
    public readonly thumbnailUrl = signal<string>(
        this.stateService.getDefaultThumbnailPublicPath(),
    );

    /** Uploaded image filename - computed from state */
    public readonly uploadedImageName = signal<string>(DEFAULT_THUMBNAIL_NAME);

    /** Whether the currently previewed thumbnail is the default image */
    public readonly isDefaultThumbnail = computed(() => {
        const currentUrl = this.thumbnailUrl();
        const currentName = (this.uploadedImageName() || '').trim();
        return (
            this.stateService.isDefaultThumbnailUrl(currentUrl) ||
            currentName === DEFAULT_THUMBNAIL_NAME
        );
    });

    /**
     * `<img src>` for preview: default uses bundler-resolved asset URL so the image always loads;
     * custom uploads keep blob/http URLs from state.
     */
    public readonly thumbnailDisplaySrc = computed(() => {
        const url = this.thumbnailUrl();
        if (this.stateService.isDefaultThumbnailUrl(url)) return DEFAULT_THUMBNAIL_PREVIEW_PATH;
        return url;
    });

    /** Selected genre value */
    public readonly selectedGenre = signal<string>('');

    /** Selected genre ids, used (with `genreOptions`) to resolve the preview card's genre tags */
    public readonly selectedGenreIds = signal<string[]>([]);

    /** Signal to control validation visibility */
    public readonly showValidation = signal<boolean>(false);

    /** Signal to control position validation toast */
    public readonly showPositionError = signal<boolean>(false);

    /** Signal to control duplicate channel name error toast */
    public readonly showDuplicateNameError = signal<boolean>(false);

    /** Signal to track name checking state */
    public readonly isCheckingName = signal<boolean>(false);

    /** Signal to track whether the current channel name is a duplicate */
    public readonly isNameDuplicate = signal<boolean>(false);

    /** Tracks current description length to drive the 80-char cap validation message */
    public readonly descriptionLength = signal<number>(0);

    /** Tracks current channel name length for real-time character count display */
    public readonly channelNameLength = signal<number>(0);

    /** Why the last picked or dropped thumbnail was rejected, shown under the drop target */
    public readonly thumbnailError = signal<string | null>(null);

    /** Bumped per picked file, so a slower validation can't overwrite a newer pick */
    private thumbnailValidationId = 0;

    /** Which thumbnail drop target a file is currently dragged over, or null when none */
    public readonly thumbnailDragTarget = signal<'dropzone' | 'preview' | null>(null);

    /** Cdr */
    private readonly cdr = inject(ChangeDetectorRef);

    /** Ng Zone — ResizeObserver callbacks fire outside Angular, so width updates re-enter the zone */
    private readonly ngZone = inject(NgZone);

    constructor() {
        // Effect to sync state changes to local signals
        effect(() => {
            const state: ChannelInformationState = this.stateService.channelInformation();
            this.thumbnailUrl.set(this.normalizeThumbnailUrl(state.thumbnailUrl));
            this.uploadedImageName.set((state.uploadedImageName || DEFAULT_THUMBNAIL_NAME).trim());
            this.selectedGenre.set(state.genre);
            this.selectedGenreIds.set(Array.isArray(state.genreIds) ? state.genreIds : []);
        });

        effect(() => this.applyGenreChipColors(this.genreOptions()));

        this.setupGenreRowResizeObserver();
        this.setupGenreWidthMeasurement();
        this.setupGenreChipsOverflowPopover();

        this.destroyRef.onDestroy(() => this.removeGenreChipStyle());
    }

    /**
     * Colours each genre chip with the genre's own `bgColor` / `textColor` from the API.
     *
     * @remarks
     * `ntv-autocomplete` gives every chip the same classes and has no per-option colour, so the
     * colours are written as CSS variables into a generated stylesheet, one rule per genre,
     * matched through the `title` pantry puts on each visible chip's label. The component SCSS
     * reads those variables and falls back to the accent colour.
     *
     * @param options - The loaded genre options.
     */
    private applyGenreChipColors(
        options: { label: string; bgColor?: string; textColor?: string }[],
    ): void {
        if (!isPlatformBrowser(this.platformId)) return;

        const rules = buildGenreChipColorRules('.channel-form__genre', options);

        if (!this.genreChipStyle) {
            this.genreChipStyle = this.renderer.createElement('style') as HTMLStyleElement;
            this.renderer.appendChild(this.document.head, this.genreChipStyle);
        }

        this.genreChipStyle.textContent = rules;
    }

    /** Removes the generated genre chip stylesheet so it does not outlive the step */
    private removeGenreChipStyle(): void {
        if (!this.genreChipStyle) return;

        this.renderer.removeChild(this.document.head, this.genreChipStyle);
        this.genreChipStyle = null;
    }

    /**
     * @public
     * @definition Initialize component and load genres
     * Initialize component and load genres
     * @returns void
     */
    public ngOnInit(): void {
        this.loadGenres();
        this.initializeFormFromState();
        this.setupFormValueChanges();
        void this.ensureDefaultThumbnailPendingUpload();
    }

    /**
     * @private
     * @definition Initialize form values from saved state
     * Initialize form values from saved state
     * @returns void
     */
    private initializeFormFromState(): void {
        const savedState = this.stateService.channelInformation();

        // Set form values from saved state
        this.channelForm.patchValue({
            channelName: savedState.channelName,
            genre: savedState.genre,
            description: savedState.description,
        });

        // Set local signals from saved state
        this.thumbnailUrl.set(this.normalizeThumbnailUrl(savedState.thumbnailUrl));
        this.uploadedImageName.set((savedState.uploadedImageName || DEFAULT_THUMBNAIL_NAME).trim());
        this.selectedGenre.set(savedState.genre);
        this.descriptionLength.set((savedState.description ?? '').length);
        this.channelNameLength.set((savedState.channelName ?? '').length);
    }

    /**
     * @private
     * @definition Setup form value change subscriptions to auto-save state
     * Setup form value change subscriptions to auto-save state
     * @returns void
     */
    private setupFormValueChanges(): void {
        // Subscribe to form value changes and save to state
        this.channelForm.valueChanges.subscribe((values) => {
            // Validate position field
            this.showPositionError.set(
                values.position !== null && values.position !== undefined && values.position < 2,
            );

            this.descriptionLength.set((values.description ?? '').length);
            this.channelNameLength.set((values.channelName ?? '').length);
            this.stateService.updateChannelInformation({
                channelName: values.channelName || '',
                description: values.description || '',
            });
        });

        this.channelForm
            .get('channelName')
            ?.valueChanges.pipe(distinctUntilChanged())
            .subscribe((value) => {
                const currentValue = String(value ?? '');
                if (currentValue.length <= 80) return;
                this.channelForm.get('channelName')?.setValue(currentValue.slice(0, 80));
            });

        // Real-time debounced uniqueness check so Next doesn't need to await an API call
        this.channelForm
            .get('channelName')!
            .valueChanges.pipe(
                debounceTime(400),
                distinctUntilChanged(),
                switchMap((name: string) => {
                    const trimmed = name?.trim();
                    if (!trimmed || this.channelForm.get('channelName')?.hasError('invalidChars')) {
                        this.isNameDuplicate.set(false);
                        this.isCheckingName.set(false);
                        return of(null);
                    }
                    this.isCheckingName.set(true);
                    return this.channelService.getChannels({
                        page: 1,
                        limit: 1,
                        filters: { channelName: { _eq: trimmed } },
                    });
                }),
            )
            .subscribe({
                next: (response) => {
                    if (response === null) return;
                    const data = Array.isArray(response)
                        ? response
                        : Array.isArray((response as { data?: unknown[] }).data)
                          ? ((response as { data?: unknown[] }).data ?? [])
                          : [];
                    const duplicate = this.hasActiveDuplicate(data);
                    this.isNameDuplicate.set(duplicate);
                    if (duplicate) {
                        this.triggerDuplicateNameError();
                    } else {
                        this.showDuplicateNameError.set(false);
                        this.channelForm
                            .get('channelName')
                            ?.setErrors(
                                this.channelForm.get('channelName')?.hasError('invalidChars')
                                    ? { invalidChars: true }
                                    : null,
                            );
                    }
                    this.isCheckingName.set(false);
                },
                error: () => {
                    this.isCheckingName.set(false);
                    this.isNameDuplicate.set(false);
                },
            });
    }

    /**
     * @public
     * @definition Handles genre selection change from autocomplete
     * Handles genre selection change from autocomplete
     * @param event - The selection event (AutocompleteChangeEvent)
     */
    public onGenreChange(event: unknown): void {
        const typedEvent = event as { value?: string | string[] } | null;
        const values = typedEvent?.value;
        if (values) {
            // Handle both single and multiple selection (Autocomplete multiple=true returns array)
            const idArray = Array.isArray(values) ? values : [values];
            const options = this.genreOptions();

            // Resolve all selected options
            const selectedOptions = idArray
                .map((id) => options.find((opt) => opt.value === id))
                .filter(Boolean);

            // Join labels and IDs for state
            const labels = selectedOptions.map((opt) => opt?.label).join(', ') || values.toString();
            const _ids = idArray.join(',');

            // Use colors from the first selected genre as channel defaults
            const firstGenre = selectedOptions[0] as {
                bgColor?: string;
                textColor?: string;
            };
            const bgColor = firstGenre?.bgColor ?? '';
            const textColor = firstGenre?.textColor ?? '';

            this.selectedGenre.set(labels);
            this.stateService.updateChannelInformation({
                genre: labels,
                genreIds: idArray,
                bgColor: bgColor,
                textColor: textColor,
            });
        } else {
            this.selectedGenre.set('');
            this.stateService.updateChannelInformation({
                genre: '',
                genreIds: [],
                bgColor: '',
                textColor: '',
            });
        }
    }

    /** Reference to the genre row used for width-based overflow fitting. */
    public readonly genreRowRef = viewChild<ElementRef<HTMLElement>>('genreRow');

    /** Hidden off-screen tags, one per `previewGenres()` entry, used only to measure real pill widths. */
    public readonly measureTagRefs = viewChildren<ElementRef<HTMLElement>, ElementRef<HTMLElement>>(
        'measureTag',
        {
            read: ElementRef,
        },
    );

    /** Measured width of the genre row, in px; `0` until the first layout pass. */
    public readonly genreRowWidth = signal<number>(0);

    /**
     * Real rendered width (px) of each genre pill, keyed by `trackGenreForRow`'s key.
     * Measured via the hidden `#measureTag` row (see `setupGenreWidthMeasurement`); more
     * accurate than a character-count estimate, which it falls back to otherwise.
     */
    private readonly measuredPillWidths = signal<Map<string, number>>(new Map());

    /** Whether the "+N More" overflow popover is open. */
    public readonly genrePopoverOpen = signal<boolean>(false);

    /** Whether the genre autocomplete's own chip-overflow popover is open. */
    public readonly genreChipsPopoverOpen = signal<boolean>(false);

    /** Wraps the genre `ntv-autocomplete`; anchors the chip-overflow popover and is listened on
     *  (capture phase) to intercept clicks on the field's own "+N" overflow chip. */
    public readonly genreFieldWrapRef = viewChild<ElementRef<HTMLElement>>('genreFieldWrap');

    /**
     * Selected genres resolved to display info (name + chip colours), for the preview card's tag
     * row. Resolves `selectedGenreIds` against the loaded `genreOptions`; while options are still
     * loading (or for state restored before they arrive), falls back to splitting the
     * comma-joined `selectedGenre` label string, matching `ChannelPreviewComponent.genreList`.
     */
    public readonly previewGenres = computed<GenreInfo[]>(() => {
        const ids = this.selectedGenreIds();
        const options = this.genreOptions();

        if (ids.length > 0 && options.length > 0) {
            const byId = new Map(options.map((option) => [option.value, option]));
            const resolved = ids.flatMap((id) => {
                const option = byId.get(id);
                return option
                    ? [
                          {
                              genreId: id,
                              genreName: option.label,
                              bgColor: option.bgColor,
                              textColor: option.textColor,
                          },
                      ]
                    : [];
            });
            if (resolved.length > 0) return resolved;
        }

        const labels = this.selectedGenre()
            .split(',')
            .map((label) => label.trim())
            .filter(Boolean);
        return labels.map((genreName, index) => ({ genreId: `genre-label-${index}`, genreName }));
    });

    /** Genres that fit the measured row, and the remainder that overflow into "+N More". */
    private readonly genreRowDisplay = computed<{ visible: GenreInfo[]; overflow: GenreInfo[] }>(
        () =>
            fitGenresToRow(
                this.previewGenres(),
                this.genreRowWidth(),
                (genre, index) => this.resolveGenrePillWidth(genre, index),
                {
                    rowGapPx: GENRE_LAYOUT_CONSTANTS.ROW_GAP_PX,
                    moreButtonWidthPx: GENRE_LAYOUT_CONSTANTS.MORE_BUTTON_WIDTH_PX,
                    fallbackVisibleCount: GENRE_LAYOUT_CONSTANTS.FALLBACK_VISIBLE_GENRES,
                },
            ),
    );

    /** Genres shown directly in the preview card's tag row. */
    public readonly visibleGenres = computed<GenreInfo[]>(() => this.genreRowDisplay().visible);

    /** Genres tucked behind the "+N More" popover. */
    public readonly overflowGenres = computed<GenreInfo[]>(() => this.genreRowDisplay().overflow);

    /**
     * @definition Display text for a genre pill
     * @description Display text for a genre pill
     * @param genre - Genre metadata
     * @returns Trimmed label or an em dash
     */
    public genrePillLabel(genre: GenreInfo): string {
        return genre.genreName?.trim() || genre.name?.trim() || genre.label?.trim() || '—';
    }

    /**
     * @definition Stable track key for genre pills in @for
     * @description Stable track key for genre pills in @for
     * @param index - Row index fallback
     * @param genre - Genre row model
     * @returns Track id string
     */
    public trackGenreForRow(index: number, genre: GenreInfo): string {
        return String(genre.genreId ?? genre.id ?? genre.value ?? index);
    }

    /**
     * @definition Toggles the "+N More" overflow popover
     * @description The popover itself is a CDK overlay (see `appOverlayPopover` on the "+N More"
     * button in the template), so outside clicks close it via its own backdrop rather than a
     * document listener here.
     * @param event - Click on the "+N More" button
     * @returns void
     */
    public toggleGenrePopover(event: MouseEvent): void {
        event.stopPropagation();
        this.genrePopoverOpen.update((open) => !open);
    }

    /** Closes the genre overflow popover */
    public closeGenrePopover(): void {
        this.genrePopoverOpen.set(false);
    }

    /** Closes the genre autocomplete's chip-overflow popover */
    public closeGenreChipsPopover(): void {
        this.genreChipsPopoverOpen.set(false);
    }

    /**
     * @private
     * @definition Opens the shared overlay popover when the genre field's "+N" overflow chip
     * is clicked, instead of `ntv-autocomplete`'s own default of scrolling the hidden chips into
     * view within the same cropped row.
     * @description Intercepts the click in the capture phase, ahead of the pantry component's
     * own bubble-phase handler, and opens this component's popover with `previewGenres` instead.
     * @returns void
     */
    private setupGenreChipsOverflowPopover(): void {
        if (!isPlatformBrowser(this.platformId)) return;

        effect((onCleanup) => {
            const el = this.genreFieldWrapRef()?.nativeElement;
            if (!el) return;

            const onClick = (event: MouseEvent): void => {
                if (!(event.target as HTMLElement).closest('.overflow-chip')) return;

                event.stopPropagation();
                event.preventDefault();
                this.ngZone.run(() => this.genreChipsPopoverOpen.update((open) => !open));
            };

            el.addEventListener('click', onClick, { capture: true });
            onCleanup(() => el.removeEventListener('click', onClick, { capture: true }));
        });
    }

    /**
     * @private
     * @definition Observes the genre row width so pills can be fit to one line before overflowing
     * @description Observes the genre row width so pills can be fit to one line before overflowing
     * @returns void
     */
    private setupGenreRowResizeObserver(): void {
        effect((onCleanup) => {
            const el = this.genreRowRef()?.nativeElement;
            if (!el) return;

            const updateWidth = (width: number): void => {
                this.ngZone.run(() => {
                    this.genreRowWidth.set(width);
                });
            };

            updateWidth(el.getBoundingClientRect().width);

            const observer = new ResizeObserver((entries) => {
                const entry = entries[0];
                if (entry) updateWidth(entry.contentRect.width);
            });

            observer.observe(el);
            onCleanup(() => {
                observer.disconnect();
            });
        });
    }

    /**
     * @private
     * @definition Measures each genre pill's real rendered width from the hidden `#measureTag`
     * row, so the row-fitting math (`fitGenresToRow`) can use exact widths instead of a
     * character-count guess.
     * @description Re-runs whenever `previewGenres()` changes and the measurement row has caught
     * up (same length), so a genre added/removed doesn't briefly measure the wrong items.
     * @returns void
     */
    private setupGenreWidthMeasurement(): void {
        effect(() => {
            const genres = this.previewGenres();
            const refs = this.measureTagRefs();
            if (refs.length === 0 || refs.length !== genres.length) return;

            const widths = new Map<string, number>();
            refs.forEach((ref, index) => {
                const key = this.trackGenreForRow(index, genres[index]);
                widths.set(key, ref.nativeElement.getBoundingClientRect().width);
            });

            this.ngZone.run(() => {
                this.measuredPillWidths.set(widths);
            });
        });
    }

    /**
     * @private
     * @definition Resolves a pill's width: the real measurement from `measuredPillWidths` when
     * available, otherwise the character-count estimate (first paint, before the hidden
     * measurement row has rendered this genre).
     * @param genre - Genre entry to size
     * @param index - The genre's position in `previewGenres()`, matching the measurement key
     * @returns Pill width in px
     */
    private resolveGenrePillWidth(genre: GenreInfo, index: number): number {
        const key = this.trackGenreForRow(index, genre);
        const measured = this.measuredPillWidths().get(key);
        if (measured && measured > 0) return measured;

        return estimateGenrePillWidth(
            this.genrePillLabel(genre),
            GENRE_LAYOUT_CONSTANTS.CHAR_WIDTH_PX,
            GENRE_LAYOUT_CONSTANTS.PILL_PADDING_PX,
            GENRE_LAYOUT_CONSTANTS.MIN_PILL_WIDTH_PX,
        );
    }

    /**
     * @private
     * @definition Loads genres from the API
     * Loads genres from the API
     * @returns void
     */
    private loadGenres(): void {
        this.channelService.getGenres().subscribe({
            next: (response: unknown) => {
                interface RawGenre {
                    genreId?: string;
                    id?: string;
                    value?: string;
                    name?: string;
                    label?: string;
                    genreName?: string;
                    bgColor?: string;
                    textColor?: string;
                }

                let genres: RawGenre[] = [];

                if (Array.isArray(response)) genres = response as RawGenre[];
                else if (
                    typeof response === 'object' &&
                    response !== null &&
                    Array.isArray((response as { data?: RawGenre[] }).data)
                )
                    genres = (response as { data?: RawGenre[] }).data ?? [];
                else if (response && typeof response === 'object') genres = [response];

                const mappedGenres = genres.map((genre) => ({
                    value: genre.genreId || genre.id || genre.value || '',
                    label: genre.name || genre.label || genre.genreName || genre.genreId || '',
                    bgColor: genre.bgColor || '',
                    textColor: genre.textColor || '',
                }));
                this.genreOptions.set(mappedGenres);
            },
            error: (_error) => {
                // Fallback to empty array or default options if API fails
                this.genreOptions.set([]);
            },
        });
    }

    /**
     * @public
     * @definition Submits the form
     * Submits the form
     * @returns void
     */
    public submitForm(): void {}

    /**
     * @public
     * @definition Routes a drop target action button to its handler
     * @param key - Which action was clicked
     * @param fileInput - The hidden thumbnail file input, opened by the upload action
     * @returns void
     */
    public onDropzoneAction(key: ThumbnailDropzoneActionKey, fileInput: HTMLInputElement): void {
        if (key === 'upload') fileInput.click();
        else this.openAiImageModal();
    }

    /**
     * @public
     * @definition Whether a validation toast is currently shown
     * @param key - Which toast to check
     * @returns boolean
     */
    public isToastVisible(key: ChannelInformationToastKey): boolean {
        return key === 'position' ? this.showPositionError() : this.showDuplicateNameError();
    }

    /**
     * @public
     * @definition Handles a validation toast closing; resets its error state
     * @param key - Which toast closed
     * @returns void
     */
    public onToastClosed(key: ChannelInformationToastKey): void {
        if (key === 'position') this.showPositionError.set(false);
        else this.showDuplicateNameError.set(false);
    }

    /**
     * @public
     * @definition Handles thumbnail file selection for deferred upload
     * Handles thumbnail file selection for deferred upload
     * Stores the file in state and creates a blob URL for preview
     * @param event - File input change event
     * @returns void
     */
    public onThumbnailFileSelected(event: Event): void {
        const input = event.target as HTMLInputElement;
        const files = input.files;

        if (!files || files.length === 0) return;

        this.applyThumbnailFile(files[0]);

        // Reset the file input so the same file can be selected again if needed
        input.value = '';
    }

    /**
     * @public
     * @definition Marks a drop target as active while an item is dragged over it
     * @param event - Drag event from the drop target
     * @param target - Which drop target the item is over
     * @returns void
     */
    public onThumbnailDragOver(event: DragEvent, target: 'dropzone' | 'preview'): void {
        event.preventDefault();
        event.stopPropagation();
        this.thumbnailDragTarget.set(target);
    }

    /**
     * @public
     * @definition Clears the drop target's active state when the drag leaves it
     * @description Moving onto a child of the target (the preview image, its caption) also
     * fires `dragleave`, so that is ignored to keep the highlight from flickering.
     * @param event - Drag event from the drop target
     * @returns void
     */
    public onThumbnailDragLeave(event: DragEvent): void {
        event.preventDefault();
        event.stopPropagation();

        const target = event.currentTarget as HTMLElement | null;
        if (target?.contains(event.relatedTarget as Node | null)) return;

        this.thumbnailDragTarget.set(null);
    }

    /**
     * @public
     * @definition Accepts a thumbnail dropped onto the upload panel or the preview card
     * @param event - Drop event carrying the dragged files
     * @returns void
     */
    public onThumbnailDropped(event: DragEvent): void {
        event.preventDefault();
        event.stopPropagation();
        this.thumbnailDragTarget.set(null);

        const file = event.dataTransfer?.files?.[0];
        if (!file) return;

        this.applyThumbnailFile(file);
    }

    /**
     * @private
     * @definition Validates a chosen thumbnail and stores it for deferred upload
     * @description Shared by the file picker and both drop targets so all apply the same
     * validation. The reported MIME type is checked first, then {@link validateStillImageFile}
     * reads the file's own bytes, so a renamed GIF, a video or an oversized image is rejected
     * with its reason shown under the upload buttons.
     * @param file - Image chosen by the user
     * @returns void
     */
    private applyThumbnailFile(file: File): void {
        const validationId = ++this.thumbnailValidationId;

        if (!ACCEPTED_THUMBNAIL_TYPES.includes(file.type)) {
            this.rejectThumbnail('not-an-image');
            return;
        }

        validateStillImageFile(file)
            .then(({ isValid, rejection }) => {
                if (validationId !== this.thumbnailValidationId) return;

                if (!isValid) {
                    this.rejectThumbnail(rejection ?? 'not-an-image');
                    return;
                }

                this.thumbnailError.set(null);
                this.storeThumbnailFile(file);
            })
            .catch(() => {
                if (validationId !== this.thumbnailValidationId) return;

                this.rejectThumbnail('not-an-image');
            });
    }

    /**
     * @private
     * @definition Shows why a picked thumbnail was rejected; the current thumbnail is kept
     * @param rejection - Why the file was rejected
     * @returns void
     */
    private rejectThumbnail(rejection: ImageFileRejection): void {
        this.thumbnailError.set(THUMBNAIL_REJECTION_MESSAGES[rejection]);
    }

    /**
     * @private
     * @definition Stores a validated thumbnail for deferred upload and previews it
     * @param file - Validated image chosen by the user
     * @returns void
     */
    private storeThumbnailFile(file: File): void {
        // Revoke previous blob URL if exists
        const currentBlobUrl = this.stateService.channelInformation().pendingImageBlobUrl;
        if (currentBlobUrl && currentBlobUrl.startsWith('blob:'))
            URL.revokeObjectURL(currentBlobUrl);

        // Create blob URL for preview
        const blobUrl = URL.createObjectURL(file);

        // Get filename without extension for display
        const fileName = file.name.replace(/\.[^/.]+$/, '');

        // Update local signals for immediate preview
        this.thumbnailUrl.set(blobUrl);
        this.uploadedImageName.set(fileName);

        // Store the file and blob URL in state for deferred upload
        this.stateService.updateChannelInformation({
            pendingImageFile: file,
            pendingImageBlobUrl: blobUrl,
            thumbnailUrl: blobUrl, // Use blob URL for preview
            uploadedImageName: fileName,
        });
    }

    /**
     * @public
     * @definition Opens the AI image generation modal
     * Opens the AI image generation modal
     * @returns void
     */
    public openAiImageModal(): void {
        // Force change detection first to ensure ViewChild is current
        this.cdr.detectChanges();

        // Use setTimeout to ensure we're in the next change detection cycle
        setTimeout(() => {
            const modal = this.aiImageModalRef();
            if (!modal) return;

            modal.open();
            this.cdr.detectChanges();
        }, 0);
    }

    /**
     * @public
     * @definition Handles AI image generation complete event
     * Handles AI image generation complete event
     * @param imageData - Generated image data with URL and filename
     * @returns void
     */
    public onAiImageGenerated(imageData: { url: string; filename: string }): void {
        if (!imageData?.url) return;

        this.thumbnailError.set(null);

        const fileName = imageData.filename.replace(/\.[^/.]+$/, '');

        // Update local signals
        this.thumbnailUrl.set(imageData.url);
        this.uploadedImageName.set(fileName);

        // Save to state service for persistence across steps
        this.stateService.updateChannelInformation({
            thumbnailUrl: imageData.url,
            uploadedImageName: fileName,
            pendingImageFile: null,
            pendingImageBlobUrl: '',
        });
    }

    /**
     * @public
     * @definition Resets thumbnail selection back to default thumbnail
     * @description Resets thumbnail selection back to default thumbnail
     * @returns void
     */
    public resetThumbnailToDefault(): void {
        this.thumbnailError.set(null);

        const info = this.stateService.channelInformation();
        if (info.pendingImageBlobUrl && info.pendingImageBlobUrl.startsWith('blob:'))
            URL.revokeObjectURL(info.pendingImageBlobUrl);

        const defaultThumbnailUrl = this.stateService.getDefaultThumbnailPublicPath();
        this.thumbnailUrl.set(defaultThumbnailUrl);
        this.uploadedImageName.set(DEFAULT_THUMBNAIL_NAME);

        this.stateService.updateChannelInformation({
            thumbnailUrl: defaultThumbnailUrl,
            uploadedImageName: DEFAULT_THUMBNAIL_NAME,
            pendingImageFile: null,
            pendingImageBlobUrl: '',
        });
    }

    /**
     * @public
     * @definition Mark all form fields as touched to trigger validation messages
     * Mark all form fields as touched to trigger validation messages
     */
    public markFormTouched(): void {
        this.showValidation.set(true);
        this.channelForm.markAllAsTouched();

        // Re-trigger duplicate name toast if the error still exists
        // Briefly reset to force Angular to re-render the toast
        if (this.isNameDuplicate()) {
            this.showDuplicateNameError.set(false);
            // Use setTimeout to ensure Angular detects the change
            setTimeout(() => this.showDuplicateNameError.set(true), 0);
        }
    }

    /**
     * @public
     * @definition Get the variant for an input based on its validity
     * Get the variant for an input based on its validity
     * @param controlName - The name of the form control
     * @returns 'default' | 'danger'
     */
    public getInputVariant(controlName: string): 'default' | 'danger' {
        // Always flag invalid chars and duplicate name regardless of whether validation was triggered
        if (controlName === 'channelName') {
            const channelNameControl = this.channelForm.get('channelName');
            if (
                channelNameControl?.hasError('invalidChars') ||
                channelNameControl?.hasError('duplicate')
            )
                return 'danger';
        }

        if (!this.showValidation()) return 'default';

        // For genre field, check the selectedGenre signal
        if (controlName === 'genre') return !this.selectedGenre() ? 'danger' : 'default';

        // For position field, check if value is less than 2
        if (controlName === 'position') {
            const value = this.channelForm.get(controlName)?.value;
            if (value !== null && value !== undefined && value < 2) return 'danger';
        }

        // For other fields, check if the form control value is empty
        const control = this.channelForm.get(controlName);
        const value = control?.value?.trim?.() ?? control?.value ?? '';
        return !value ? 'danger' : 'default';
    }

    /**
     * @public
     * @definition Get the error message for an input field
     * @param controlName - The name of the form control
     * @returns Error message string, empty if none
     */
    public getFieldErrorMessage(controlName: string): string {
        if (controlName === 'position' && this.showPositionError())
            return 'Position must be 2 or greater';

        if (controlName === 'channelName') {
            const channelNameControl = this.channelForm.get('channelName');
            if (this.channelNameLength() >= 80 || channelNameControl?.hasError('maxlength'))
                return 'Maximum 80 characters reached';
            if (channelNameControl?.hasError('invalidChars'))
                return 'Only letters, numbers, spaces and basic punctuation are allowed';
            if (channelNameControl?.hasError('duplicate')) return 'Channel name already exists';
        }

        if (controlName === 'description' && this.descriptionLength() >= 80)
            return 'Maximum 80 characters reached';

        return this.getInputVariant(controlName) === 'danger' ? 'This field is required' : '';
    }

    /**
     * @public
     * @definition Validates if the channel name already exists
     * Validates if the channel name already exists
     * @returns Promise<boolean> - True if the name is unique and valid
     */
    public async validateChannelName(): Promise<boolean> {
        const channelName = this.channelForm.get('channelName')?.value?.trim();

        if (!channelName) {
            this.markFormTouched();
            return false;
        }

        this.isCheckingName.set(true);

        try {
            // Check if name exists using getChannels with equality filter
            const response = (await new Promise<unknown>((resolve, reject) => {
                this.channelService
                    .getChannels({
                        page: 1,
                        limit: 1,
                        filters: { channelName: { _eq: channelName } },
                    })
                    .subscribe({
                        next: resolve,
                        error: reject,
                    });
            })) as { data?: unknown[] } | unknown[];

            const dataArray = Array.isArray(response)
                ? response
                : Array.isArray(response.data)
                  ? (response.data ?? [])
                  : [];

            const exists = this.hasActiveDuplicate(dataArray);

            if (exists) {
                this.triggerDuplicateNameError();
                this.isCheckingName.set(false);
                return false;
            }

            this.isCheckingName.set(false);
            return true;
        } catch {
            this.isCheckingName.set(false);
            // On error, let them proceed but they might hit duplicate error on submit
            return true;
        }
    }

    /**
     * @public
     * @definition Triggers the duplicate name error display
     * Triggers the duplicate name error display
     * Used by parent component when API returns a duplicate error
     * @returns void
     */
    public triggerDuplicateNameError(): void {
        this.showDuplicateNameError.set(true);
        const channelNameControl = this.channelForm.get('channelName');
        channelNameControl?.setErrors({ duplicate: true });
        channelNameControl?.markAsTouched();
    }

    /**
     * @private
     * @definition Ensures the default thumbnail exists as a pending file so it gets uploaded on submit.
     * Ensures the default thumbnail exists as a pending file so it gets uploaded on submit.
     * @returns Promise<void>
     */
    private async ensureDefaultThumbnailPendingUpload(): Promise<void> {
        if (!isPlatformBrowser(this.platformId)) return;

        const info = this.stateService.channelInformation();
        const defaultThumbnailUrl = this.stateService.getDefaultThumbnailPublicPath();
        const isUsingDefaultThumbnail =
            !info.thumbnailUrl?.trim() ||
            this.stateService.isDefaultThumbnailUrl(info.thumbnailUrl) ||
            info.uploadedImageName === DEFAULT_THUMBNAIL_NAME;

        if (!isUsingDefaultThumbnail || info.pendingImageFile) return;

        try {
            const response = await fetch(resolveChannelDefaultThumbnailUrl());
            if (!response.ok)
                throw new Error(`Failed to fetch default thumbnail: ${response.status}`);

            const blob = await response.blob();
            const file = new File([blob], 'default_thumbnail.png', {
                type: blob.type || 'image/png',
            });

            this.stateService.updateChannelInformation({
                pendingImageFile: file,
                thumbnailUrl: defaultThumbnailUrl,
                uploadedImageName: DEFAULT_THUMBNAIL_NAME,
            });
        } catch {
            // No pending file — the submit flow fetches the default thumbnail itself instead
        }
    }

    /**
     * @private
     * @definition Ensures thumbnail preview always falls back to default when state is empty.
     * @description Ensures thumbnail preview always falls back to default when state is empty.
     * @param value - Saved thumbnail URL
     * @returns string
     */
    private normalizeThumbnailUrl(value: string | null | undefined): string {
        const trimmed = (value ?? '').trim();
        if (trimmed) return trimmed;
        return this.stateService.getDefaultThumbnailPublicPath();
    }
}
