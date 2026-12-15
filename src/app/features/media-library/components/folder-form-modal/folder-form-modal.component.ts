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
    WritableSignal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, debounceTime, EMPTY, map, of, switchMap } from 'rxjs';

/** Third Party Imports */
import { Button, ButtonConfig, Modal, Skeleton } from '@ntv360/component-pantry';

/** Core Imports */
import { AdvertisersService, ApiGetAllResponse, ApiHostLocation, HostsService } from '@core';
import { ApiAdvertiser } from '@core/services/advertisers/advertisers.interface';
import { ApiFolder } from '@core/services/folders/folders.interfaces';
import { FoldersService } from '@core/services/folders/folders.service';

/** Shared Imports */
import { AutocompleteComponent, AutocompleteConfig } from '@shared';
import { InputFieldComponent } from '@shared/components/input-field/input-field.component';
import { searchHandler, withLoading } from '@shared/utils';

/** Local Imports */
import {
    CONTENT_NAME_CHECK_DEBOUNCE_MS,
    FOLDER_FORM_ADVERTISER_AUTOCOMPLETE,
    FOLDER_FORM_ASSIGN_LABELS,
    FOLDER_FORM_CANCEL_BUTTON,
    FOLDER_FORM_HOST_AUTOCOMPLETE,
    FOLDER_FORM_LABELS,
    FOLDER_FORM_MODAL_WIDTH,
    FOLDER_FORM_NO_ADVERTISER_MESSAGE,
    FOLDER_FORM_OPTION_LIMIT,
    FOLDER_FORM_OPTION_PAGE,
    FOLDER_FORM_SUBMIT_BUTTON,
} from '../../constants';
import {
    FolderFormMode,
    FolderFormModeLabels,
    FolderFormOption,
    FolderFormSearchField,
    FolderFormValue,
    UiMediaFolder,
} from '../../interfaces';
import { isFolderFullyAssigned } from '../../utils/folder-menu-label.util';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/** Create, rename and assign/reassign dialog for media library folders; the parent persists */
@Component({
    selector: 'app-folder-form-modal',
    standalone: true,
    imports: [ModalCloseComponent, Modal, Button, InputFieldComponent, AutocompleteComponent, Skeleton],
    templateUrl: './folder-form-modal.component.html',
    styleUrl: './folder-form-modal.component.scss',
})
export class FolderFormModalComponent {
    /** Host service used to load hosts under the dealer's own account */
    private hostsService = inject(HostsService);

    /** Advertisers service used to load advertisers under the dealer */
    private advertisersService = inject(AdvertisersService);

    /** Folders service used to check the typed name against existing folders */
    private foldersService = inject(FoldersService);

    /** Manages auto-unsubscription on component destroy */
    private destroyRef = inject(DestroyRef);

    /** Whether the modal is visible */
    public isVisible = input.required<boolean>();

    /** Whether the form creates, renames or reassigns a folder */
    public mode = input<FolderFormMode>('create');

    /** The folder being renamed or reassigned; ignored in `create` mode */
    public folder = input<UiMediaFolder | null>(null);

    /** Dealer whose own hosts populate the host field; ignored in `rename` mode */
    public dealerId = input<string | null>(null);

    /** Whether the parent's save request is in flight; drives the submit button's spinner */
    public isSaving = input<boolean>(false);

    /** Emits the collected values when the submit action is clicked */
    public save = output<FolderFormValue>();

    /** Emits when the modal is dismissed without saving */
    public modalClose = output<void>();

    /** Width handed to the pantry modal */
    protected resolvedWidth: string = FOLDER_FORM_MODAL_WIDTH;

    /** Copy shown when the selected host has no advertisers */
    protected noAdvertiserMessage: string = FOLDER_FORM_NO_ADVERTISER_MESSAGE;

    /** Look of the cancel button */
    protected cancelButtonConfig: Partial<ButtonConfig> = FOLDER_FORM_CANCEL_BUTTON;

    /** Look of the submit button */
    protected submitButtonConfig: Partial<ButtonConfig> = FOLDER_FORM_SUBMIT_BUTTON;

    /** Current folder name value */
    protected name = signal<string>('');

    /** Currently selected host option */
    protected selectedHost = signal<FolderFormOption[]>([]);

    /** Currently selected advertiser option */
    protected selectedAdvertiser = signal<FolderFormOption[]>([]);

    /** Host autocomplete options, under the dealer's own account */
    protected hostOptions = signal<FolderFormOption[]>([]);

    /** Advertiser autocomplete options, under the dealer */
    protected advertiserOptions = signal<FolderFormOption[]>([]);

    /** Whether hosts are loading */
    protected isLoadingHosts = signal<boolean>(false);

    /** Whether advertisers are loading */
    protected isLoadingAdvertisers = signal<boolean>(false);

    /** Whether the assigned host's name is being looked up for display */
    protected isResolvingHost = signal<boolean>(false);

    /** Whether the assigned advertiser's name is being looked up for display */
    protected isResolvingAdvertiser = signal<boolean>(false);

    /** Whether the selected host's advertiser list came back empty */
    protected hasNoAdvertisers = signal<boolean>(false);

    /** Whether the typed folder name is being checked for availability */
    protected isCheckingName = signal<boolean>(false);

    /** Whether the typed folder name already belongs to another folder */
    protected isDuplicateName = signal<boolean>(false);

    /** Debounced search key, dispatched to whichever field is focused */
    private searchKey = signal<string>('');

    /** Which field triggered the current search */
    private focusedField = signal<FolderFormSearchField | null>(null);

    /** Whether the form is renaming rather than creating */
    protected isRename = computed<boolean>(() => this.mode() === 'rename');

    /** Whether the form reassigns the folder's host and advertiser (no name field) */
    protected isReassign = computed<boolean>(() => this.mode() === 'reassign');

    /** Whether the form edits an existing folder (rename or reassign) */
    private isEditingExisting = computed<boolean>(() => this.mode() !== 'create');

    /** Whether the picked host and advertiser still match the folder's current assignment */
    private isAssignmentUnchanged = computed<boolean>(() => {
        const folder = this.folder();
        return (
            (this.selectedHost()[0]?.value ?? '') === (folder?.hostLocationId ?? '') &&
            (this.selectedAdvertiser()[0]?.value ?? '') === (folder?.advertiserId ?? '')
        );
    });

    /** Whether a host has been selected, unlocking the advertiser field */
    protected hasSelectedHost = computed<boolean>(() => this.selectedHost().length > 0);

    /** Copy for the current mode; reassign reads as "Assign" until the folder is fully assigned */
    private labels = computed<FolderFormModeLabels>(() =>
        this.isReassign() && !isFolderFullyAssigned(this.folder())
            ? FOLDER_FORM_ASSIGN_LABELS
            : FOLDER_FORM_LABELS[this.mode()],
    );

    /** Heading shown at the top of the modal */
    protected title = computed<string>(() => this.labels().title);

    /** Supporting copy shown beneath the heading */
    protected subtitle = computed<string>(() => this.labels().subtitle);

    /** Label of the submit button */
    protected submitText = computed<string>(() => this.labels().submitText);

    /** Label of the host field, "Assign Host" or "Reassign Host" */
    protected hostLabel = computed<string>(() => this.labels().hostLabel);

    /** Label of the advertiser field, "Assign Advertiser" or "Reassign Advertiser" */
    protected advertiserLabel = computed<string>(() => this.labels().advertiserLabel);

    /** Hint shown in place of the advertiser field until a host is picked */
    protected advertiserHint = computed<string>(() => this.labels().advertiserHint);

    /** Whether submit is blocked: invalid name, or on reassign a lookup, no host or no change */
    protected isSubmitDisabled = computed<boolean>(() => {
        if (this.isReassign()) {
            return (
                this.isResolvingHost() ||
                this.isResolvingAdvertiser() ||
                !this.hasSelectedHost() ||
                this.isAssignmentUnchanged()
            );
        }
        return this.name().trim().length === 0 || this.isCheckingName() || this.isDuplicateName();
    });

    /** Host autocomplete config */
    protected hostConfig: AutocompleteConfig = FOLDER_FORM_HOST_AUTOCOMPLETE;

    /** Advertiser autocomplete config */
    protected advertiserConfig: AutocompleteConfig = FOLDER_FORM_ADVERTISER_AUTOCOMPLETE;

    constructor() {
        effect(() => {
            // Untracked: resetForm reads the selections it seeds, which must not re-trigger it
            if (this.isVisible()) untracked(() => this.resetForm());
        });

        this.initNameCheck();
        this.initSearch();
    }

    /**
     * Tracks the name input and blocks submit from the keystroke until the name is checked.
     *
     * @param value - The raw text typed into the name field.
     */
    protected onNameChange(value: string): void {
        this.name.set(value);
        this.isDuplicateName.set(false);
        this.isCheckingName.set(!!value.trim() && !this.isOriginalName(value));
    }

    /**
     * Marks the focused autocomplete field so the shared search knows which service to query.
     *
     * @param field - The field the user focused.
     */
    protected onFocus(field: FolderFormSearchField): void {
        this.focusedField.set(field);
    }

    /**
     * Updates the debounced search key shared by the host and advertiser autocompletes.
     *
     * @param value - Raw text typed into the focused field.
     */
    protected onSearch(value: string): void {
        this.searchKey.set(value);
    }

    /**
     * Applies a host selection, or its clearing, and resets the advertiser field.
     *
     * @param option - The selected host, or null when cleared.
     */
    protected onHostSelect(option: FolderFormOption | null): void {
        this.selectedHost.set(option ? [option] : []);
        this.selectedAdvertiser.set([]);
        this.advertiserOptions.set([]);
        this.hasNoAdvertisers.set(false);

        if (option) this.loadAdvertisers();
    }

    /**
     * Applies an advertiser selection, or its clearing.
     *
     * @param option - The selected advertiser, or null when cleared.
     */
    protected onAdvertiserSelect(option: FolderFormOption | null): void {
        this.selectedAdvertiser.set(option ? [option] : []);
    }

    /** Emits the collected values, unless the form is incomplete */
    protected onSubmit(): void {
        if (this.isSubmitDisabled()) return;

        this.save.emit({
            name: this.name().trim(),
            assignedHost: this.selectedHost()[0]?.label ?? '',
            assignedAdvertiser: this.selectedAdvertiser()[0]?.label ?? '',
            assignedHostId: this.selectedHost()[0]?.value ?? '',
            assignedAdvertiserId: this.selectedAdvertiser()[0]?.value ?? '',
        });
    }

    /** Dismisses the modal without emitting the values */
    protected onCancel(): void {
        this.modalClose.emit();
    }

    /** Seeds the fields from the folder when editing, or clears them when creating */
    private resetForm(): void {
        const folder = this.folder();
        const isReassign = this.isReassign();

        this.name.set(this.isEditingExisting() ? (folder?.name ?? '') : '');
        this.isCheckingName.set(false);
        this.isDuplicateName.set(false);
        this.selectedHost.set(
            isReassign && folder?.hostLocationId
                ? [{ label: '', value: folder.hostLocationId }]
                : [],
        );
        this.selectedAdvertiser.set(
            isReassign && folder?.advertiserId ? [{ label: '', value: folder.advertiserId }] : [],
        );
        this.advertiserOptions.set([]);
        this.hasNoAdvertisers.set(false);

        if (this.isRename()) return;
        this.loadHosts();
        if (this.hasSelectedHost()) this.loadAdvertisers();
        if (isReassign && folder) this.resolveAssignmentNames(folder);
    }

    /**
     * Swaps the seeded host and advertiser ids for their names, leaving any newer pick alone.
     *
     * @param folder - The folder being reassigned.
     */
    private resolveAssignmentNames(folder: UiMediaFolder): void {
        const { hostLocationId, advertiserId } = folder;

        if (hostLocationId) {
            this.hostsService
                .getHostById(hostLocationId)
                .pipe(
                    withLoading(this.isResolvingHost),
                    catchError(() => EMPTY),
                    takeUntilDestroyed(this.destroyRef),
                )
                .subscribe((host) =>
                    this.relabelSelection(this.selectedHost, hostLocationId, host.hostLocationName),
                );
        }

        if (advertiserId) {
            this.advertisersService
                .getById(advertiserId)
                .pipe(
                    withLoading(this.isResolvingAdvertiser),
                    catchError(() => EMPTY),
                    takeUntilDestroyed(this.destroyRef),
                )
                .subscribe((advertiser) =>
                    this.relabelSelection(
                        this.selectedAdvertiser,
                        advertiserId,
                        advertiser?.clientInformation?.businessName,
                    ),
                );
        }
    }

    /**
     * Sets the display label of a selection, if it still holds the given id.
     *
     * @param selection - The host or advertiser selection signal.
     * @param id - The id the label belongs to.
     * @param label - The resolved name; ignored when empty.
     */
    private relabelSelection(
        selection: WritableSignal<FolderFormOption[]>,
        id: string,
        label: string | undefined,
    ): void {
        if (!label) return;
        selection.update((current) =>
            current[0]?.value === id ? [{ label, value: id }] : current,
        );
    }

    /**
     * Whether the name matches the folder being edited, so re-saving it is not flagged.
     *
     * @param value - The typed name.
     * @returns True when the name equals the folder's current name, ignoring case.
     */
    private isOriginalName(value: string): boolean {
        const original = this.isEditingExisting() ? (this.folder()?.name ?? '') : '';
        return !!original && value.trim().toLowerCase() === original.trim().toLowerCase();
    }

    /**
     * Maps a page of hosts into autocomplete options.
     *
     * @param hosts - The hosts to list.
     */
    private setHostOptions(hosts: ApiHostLocation[]): void {
        this.hostOptions.set(
            hosts.map((host) => ({ label: host.hostLocationName, value: host.hostLocationId })),
        );
    }

    /**
     * Maps a page of advertisers into options valued by `clientInformationId`, the folder's id.
     *
     * @param advertisers - The advertisers to list.
     */
    private setAdvertiserOptions(advertisers: ApiAdvertiser[]): void {
        this.advertiserOptions.set(
            advertisers.map((advertiser) => ({
                label: advertiser.businessName,
                value: advertiser.clientInformationId,
            })),
        );
    }

    /** Wires the search shared by the host and advertiser autocompletes */
    private initSearch(): void {
        searchHandler<ApiGetAllResponse<ApiHostLocation> | ApiGetAllResponse<ApiAdvertiser>>(
            this.searchKey,
            (searchKey) => {
                const field = this.focusedField();
                if (field === 'host') {
                    return this.hostsService
                        .getHostsByDealer(
                            this.dealerId() ?? '',
                            FOLDER_FORM_OPTION_LIMIT,
                            FOLDER_FORM_OPTION_PAGE,
                            searchKey,
                        )
                        .pipe(withLoading(this.isLoadingHosts));
                }
                const dealerId = this.dealerId();
                if (field === 'advertiser' && dealerId) {
                    return this.advertisersService
                        .getDealerAdvertisers(dealerId, {
                            limit: FOLDER_FORM_OPTION_LIMIT,
                            search: searchKey,
                        })
                        .pipe(withLoading(this.isLoadingAdvertisers));
                }
                return EMPTY;
            },
            this.destroyRef,
            {
                next: (res) => {
                    const field = this.focusedField();
                    if (field === 'host') {
                        this.setHostOptions(res.data as ApiHostLocation[]);
                    } else if (field === 'advertiser') {
                        this.setAdvertiserOptions(res.data as ApiAdvertiser[]);
                    }
                },
                onEmpty: () => {
                    const field = this.focusedField();
                    if (field === 'host') this.loadHosts();
                    else if (field === 'advertiser') this.loadAdvertisers();
                },
            },
        );
    }

    /** Checks the typed name against existing folders, excluding the folder being edited */
    private initNameCheck(): void {
        toObservable(this.name)
            .pipe(
                debounceTime(CONTENT_NAME_CHECK_DEBOUNCE_MS),
                switchMap((name) => {
                    const trimmed = name.trim();
                    if (!this.isVisible() || !trimmed || this.isOriginalName(trimmed)) {
                        this.isCheckingName.set(false);
                        return EMPTY;
                    }

                    return this.foldersService
                        .getAll({ filters: { folderName: { _ilike: trimmed } }, limit: 100 })
                        .pipe(
                            map((res) => res?.data ?? []),
                            catchError(() => of<ApiFolder[]>([])),
                        );
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((matches) => {
                const typed = this.name().trim().toLowerCase();
                const currentId = this.isEditingExisting() ? this.folder()?.folderId : undefined;

                this.isCheckingName.set(false);
                this.isDuplicateName.set(
                    matches.some(
                        (folder) =>
                            folder.folderId !== currentId &&
                            folder.folderName?.trim().toLowerCase() === typed,
                    ),
                );
            });
    }

    /** Loads the initial list of hosts under the dealer's own account */
    private loadHosts(): void {
        const dealerId = this.dealerId();
        if (!dealerId) return;

        this.hostsService
            .getHostsByDealer(dealerId)
            .pipe(
                withLoading(this.isLoadingHosts),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((res) => this.setHostOptions(res.data));
    }

    /** Loads the advertisers under the dealer, the same id the parent saves as `createdBy` */
    private loadAdvertisers(): void {
        const dealerId = this.dealerId();
        if (!dealerId) return;

        this.advertisersService
            .getDealerAdvertisers(dealerId, { limit: FOLDER_FORM_OPTION_LIMIT })
            .pipe(
                withLoading(this.isLoadingAdvertisers),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((res) => {
                this.setAdvertiserOptions(res.data);
                this.hasNoAdvertisers.set(res.data.length === 0);
            });
    }
}
