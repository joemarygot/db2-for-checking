/** Angular Imports */
import { Injectable, signal } from '@angular/core';
import { v4 as uuidv4 } from 'uuid';

/** Local Imports */
import { ApiBlock, ApiBlockContent } from '../../blocks/blocks.interface';
import { ApiPagination } from '../../interfaces';
import { ApiContent } from '../../media-library/media-library.interface';
import { ApiPlaylistContent } from '../../playlists/playlists.interface';
import { ApiTemplateZone } from '../../templates/templates.interface';
import { createDefaultBusinessHours, LOCAL_PLAYLIST_ID_PREFIX } from './create-host.constants';
import {
    BusinessDayHours,
    CachedPlaylistContents,
    CreatedPlaylist,
    HostDetails,
    InstallationDateEntry,
    LicenseEntry,
    NewScreenSelectedContent,
    PendingUpload,
    ReviewConfirmation,
    ScreenDetails,
    ScreenSelectedContent,
    ScreenZoneAssignment,
    SearchHostPlace,
} from './create-host.interfaces';

/**
 * Builds a blank {@link HostDetails} draft with default business hours.
 *
 * @returns A fresh host-details object with every scalar empty.
 */
export function createEmptyHostDetails(): HostDetails {
    return {
        dealerId: '',
        businessName: '',
        latitude: '',
        longitude: '',
        address: '',
        city: '',
        cityFullName: '',
        state: '',
        region: '',
        postalCode: '',
        generalCategory: '',
        category: '',
        timezone: '',
        contactPerson: '',
        contactNumber: '',
        numberOfLicense: [],
        businessHours: createDefaultBusinessHours(),
    };
}

/**
 * Builds a blank {@link ReviewConfirmation} draft (nothing confirmed).
 *
 * @returns A fresh review-confirmation object with both boxes unchecked.
 */
export function createEmptyReviewConfirmation(): ReviewConfirmation {
    return {
        isConfirmationChecked: false,
        isTerritoryConfirmationChecked: { isChecked: false, confirmationDate: '' },
    };
}

/**
 * Builds a blank {@link ScreenDetails} draft.
 *
 * @returns A fresh screen-details object with every scalar empty and no zones.
 */
export function createEmptyScreenDetails(): ScreenDetails {
    return {
        screenName: '',
        description: '',
        screenType: '',
        templateId: '',
        templateName: '',
        totalZones: 0,
        templateZones: [],
        zonePlaylists: [],
    };
}

/**
 * In-memory draft store for the host-installation wizard.
 *
 * @description
 * Owns the {@link HostDetails} model as a single writable signal, which the Step 1
 * Signal Form binds to directly — so edits flow straight into the draft. Mirrors the
 * legacy `InstallationFlowStateService`, scoped to the create-host component instance
 * so each wizard visit starts clean.
 *
 * @remarks
 * Later phases extend this with the screen, installation-date and review sub-states
 * plus debounced server autosave; for Phase 6 it holds host details only.
 */
@Injectable()
export class CreateHostStateService {
    /** Backing store for the editable host-details draft. */
    private readonly _hostDetails = signal<HostDetails>(createEmptyHostDetails());

    /** Writable host-details model consumed by the Step 1 Signal Form. */
    public readonly hostDetails = this._hostDetails;

    /** The picked Google Places business, or `null` until a search selection is made. */
    private readonly _searchHostPlace = signal<SearchHostPlace | null>(null);

    /** Read-only selected place; its presence gates the search-derived draft keys. */
    public readonly searchHostPlace = this._searchHostPlace.asReadonly();

    /** Logo URL from the selected place (search-derived). */
    private readonly _logo = signal<string>('');

    /** Read-only place logo URL. */
    public readonly logo = this._logo.asReadonly();

    /**
     * Ids of the licenses checked in the Step 1 license panel. Wizard-scoped so the
     * selection survives navigating between steps.
     */
    public readonly selectedLicenseIds = signal<Set<string>>(new Set());

    /**
     * Display name of the currently selected dealer.
     *
     * @remarks
     * Persisted so the dealer autocomplete can resolve its label locally after step
     * navigation, instead of depending on a network round-trip (which fails to display
     * dealers outside the first loaded page).
     */
    private readonly _selectedDealerName = signal<string>('');

    /** Read-only selected dealer display name. */
    public readonly selectedDealerName = this._selectedDealerName.asReadonly();

    /** Backing store for the editable Step 2 screen draft. */
    private readonly _screenDetails = signal<ScreenDetails>(createEmptyScreenDetails());

    /** Writable screen-details model consumed by the Step 2 Signal Form. */
    public readonly screenDetails = this._screenDetails;

    /** Backing store for the Step 3 license → installation-date assignments. */
    private readonly _installationDates = signal<InstallationDateEntry[]>([]);

    /** Read-only Step 3 installation-date assignments. */
    public readonly installationDates = this._installationDates.asReadonly();

    /** Backing store for the Step 4 review confirmations. */
    private readonly _reviewConfirmation = signal<ReviewConfirmation>(
        createEmptyReviewConfirmation(),
    );

    /** Read-only Step 4 review confirmations. */
    public readonly reviewConfirmation = this._reviewConfirmation.asReadonly();

    /**
     * Runtime-only pending content uploads (blobs), keyed by the playlist they were
     * added to.
     *
     * @remarks
     * Not part of the persisted draft — File blobs can't be JSON-serialized. Populated
     * by the Assign Playlist sub-step so files display in the contents grid; the actual
     * upload runs on final submit (Phase 9). Keyed by playlist rather than zone because
     * one inline-created playlist can be assigned to several zones, and its contents
     * belong to the playlist — a zone-keyed map hid them from every zone but the one
     * they were added from.
     */
    private readonly _pendingUploads = signal<Record<string, PendingUpload[]>>({});

    /** Read-only pending uploads keyed by playlist id. */
    public readonly pendingUploads = this._pendingUploads.asReadonly();

    /**
     * Existing media-library contents chosen via the Add Content modal, keyed by the
     * playlist they were added to.
     *
     * @remarks
     * Runtime-only, mirroring {@link _pendingUploads} (including its playlist keying):
     * populated by the Assign Playlist sub-step so selected contents display in the grid;
     * assignment to the playlist runs on final submit (Phase 9).
     */
    private readonly _selectedContents = signal<Record<string, ScreenSelectedContent[]>>({});

    /** Read-only selected media-library contents keyed by playlist id. */
    public readonly selectedContents = this._selectedContents.asReadonly();

    /**
     * Playlists created inline in the Assign Playlist sub-step, keyed by their synthetic
     * local id. Persisted here (not the local component) so they survive step navigation.
     *
     * @remarks
     * Keyed by id rather than zone so the map holds every playlist the user creates: which
     * zone each one belongs to already lives in `screenDetails.zonePlaylists`, and a
     * zone-keyed map silently dropped the previous draft on the next create.
     */
    private readonly _createdPlaylists = signal<Record<string, CreatedPlaylist>>({});

    /** Read-only created (not-yet-persisted) playlists keyed by local playlist id. */
    public readonly createdPlaylists = this._createdPlaylists.asReadonly();

    /**
     * Contents fetched for each assigned playlist, keyed by playlist id.
     *
     * @remarks
     * Cached here rather than in the Assign Playlist sub-step because the `create-screen`
     * sub-stepper renders that component inside a `@switch` — leaving and returning to the
     * step destroys it, so a component-local cache would refetch every zone's contents on
     * each visit. Survives for the wizard's lifetime and is dropped by {@link reset}.
     */
    private readonly _playlistContents = signal<Record<string, CachedPlaylistContents>>({});

    /** Read-only fetched playlist contents keyed by playlist id. */
    public readonly playlistContents = this._playlistContents.asReadonly();

    /**
     * Fetched Block details (name and totals), keyed by `blockId`. Cached here for the same reason
     * as {@link _playlistContents}.
     */
    private readonly _blockDetails = signal<Record<string, ApiBlock>>({});

    /** Read-only resolved Block detail keyed by `blockId`. */
    public readonly blockDetails = this._blockDetails.asReadonly();

    /**
     * Each Block's saved entries (`GET /api/blocks/{id}/contents`), keyed by `blockId`. They carry
     * the Duration each entry is set to play for inside the Block — a channel's own record only
     * knows its full length. Cached here for the same reason as {@link _playlistContents}.
     */
    private readonly _blockEntries = signal<Record<string, ApiBlockContent[]>>({});

    /** Read-only saved Block entries keyed by `blockId`. */
    public readonly blockEntries = this._blockEntries.asReadonly();

    /** Draft creation timestamp, fixed when this wizard visit starts. */
    public readonly createdAt = new Date().toISOString();

    /**
     * Shallow-merges a partial host-details patch into the draft.
     *
     * @remarks
     * Used by the search sub-step to prefill the dealer and the fields returned by a
     * Google Places lookup (business name, address, geo, city/state/postal).
     *
     * @param patch - Fields to merge into the current draft.
     * @returns {void}
     */
    public patchHostDetails(patch: Partial<HostDetails>): void {
        this._hostDetails.update((details) => ({ ...details, ...patch }));
    }

    /**
     * Records the selected Google Places business and its logo.
     *
     * @remarks
     * Called by the search sub-step when a place is chosen; marks the draft as
     * search-sourced so the persisted/logged content includes the search block.
     *
     * @param place - The picked place summary.
     * @param logo - The place logo URL, or empty when none.
     * @returns {void}
     */
    public setSearchResult(place: SearchHostPlace, logo: string): void {
        this._searchHostPlace.set(place);
        this._logo.set(logo);
    }

    /**
     * Clears the picked place and every host-details field prefilled from it.
     *
     * @remarks
     * Used when the dealer changes: the place was searched under the previous dealer
     * (results are dealer-scoped via `excludeHostsFromDealer`), so the selection and its
     * derived business name, address, geo, city/state/region/postal, category and business
     * hours are all dropped. Manually entered contact fields and license slots are kept —
     * the latter are re-seeded by {@link setDealerLicenses}.
     *
     * @returns {void}
     */
    public clearSearchSelection(): void {
        this._searchHostPlace.set(null);
        this._logo.set('');
        this._hostDetails.update((details) => ({
            ...details,
            businessName: '',
            address: '',
            latitude: '',
            longitude: '',
            city: '',
            cityFullName: '',
            state: '',
            region: '',
            postalCode: '',
            generalCategory: '',
            category: '',
            timezone: '',
            businessHours: createDefaultBusinessHours(),
        }));
    }

    /**
     * Replaces the license slots with `count` freshly generated entries.
     *
     * @remarks
     * Preserves existing slots when shrinking so already-scheduled ids survive a
     * decrease; appends uuid-backed slots when growing.
     *
     * @param count - Desired number of license slots.
     * @returns {void}
     */
    public setLicenseCount(count: number): void {
        this._hostDetails.update((details) => {
            const current = details.numberOfLicense;
            const next: LicenseEntry[] = Array.from({ length: count }, (_, index) => {
                if (current[index]) return current[index];
                const licenseId = uuidv4();
                return { name: `license-${licenseId}`, licenseId, isGenerated: true };
            });
            return { ...details, numberOfLicense: next };
        });
    }

    /**
     * Replaces the license slots wholesale (e.g. with a dealer's existing licenses).
     *
     * @param licenses - The license entries to set as the current list.
     * @returns {void}
     */
    public setLicenses(licenses: LicenseEntry[]): void {
        this._hostDetails.update((details) => ({ ...details, numberOfLicense: licenses }));
    }

    /**
     * Swaps in a dealer's license slots while preserving wizard-generated slots,
     * and clears the current selection.
     *
     * @remarks
     * Used when the dealer changes: generated licenses persist across dealers, but
     * any previously checked licenses are unselected since they may no longer exist.
     *
     * @param licenses - The selected dealer's license entries (empty when unset).
     * @returns {void}
     */
    public setDealerLicenses(licenses: LicenseEntry[]): void {
        this._hostDetails.update((details) => {
            const generated = details.numberOfLicense.filter((license) => license.isGenerated);
            return { ...details, numberOfLicense: [...generated, ...licenses] };
        });
        this.selectedLicenseIds.set(new Set());
    }

    /**
     * Appends a further page of the dealer's licenses to the existing slots.
     *
     * @remarks
     * Companion to {@link setDealerLicenses} for the picker's infinite scroll: nothing is
     * replaced, so the checked selection survives, and ids already present are skipped so a
     * re-delivered page can't duplicate a row.
     *
     * @param licenses - The next page of the dealer's license entries.
     * @returns {void}
     */
    public appendDealerLicenses(licenses: LicenseEntry[]): void {
        if (licenses.length === 0) return;
        this._hostDetails.update((details) => {
            const existing = new Set(details.numberOfLicense.map((license) => license.licenseId));
            const additions = licenses.filter((license) => !existing.has(license.licenseId));
            if (additions.length === 0) return details;
            return { ...details, numberOfLicense: [...details.numberOfLicense, ...additions] };
        });
    }

    /** Records the selected dealer's display name (for the autocomplete label). */
    public setSelectedDealerName(name: string): void {
        this._selectedDealerName.set(name);
    }

    /**
     * Clears the dealer-scoped selections that a dealer change invalidates.
     *
     * @remarks
     * The checked licenses, the license→installation-date assignments and the review
     * confirmations all hang off the dealer's licenses, which no longer exist after a
     * switch, so they are wiped; the license slots themselves are re-seeded by
     * {@link setDealerLicenses}. Zone assignments pointing at the old dealer's playlists go
     * with them (see {@link clearDealerZonePlaylists}); the inline-created playlists, their
     * assignments and their added/pending contents are the user's own work and stay.
     *
     * @returns {void}
     */
    public resetDealerScopedSelections(): void {
        this.selectedLicenseIds.set(new Set());
        this._installationDates.set([]);
        this._reviewConfirmation.set(createEmptyReviewConfirmation());
        this.clearDealerZonePlaylists();
    }

    /**
     * Unassigns every zone holding a dealer-owned playlist, leaving inline-created ones.
     *
     * @remarks
     * A playlist belongs to the dealer that owns it, so it is unreachable — and unpickable —
     * once the wizard switches dealers. Locally-created playlists carry
     * {@link LOCAL_PLAYLIST_ID_PREFIX} and exist only in this draft, so they survive.
     *
     * @returns {void}
     */
    private clearDealerZonePlaylists(): void {
        this._screenDetails.update((details) => ({
            ...details,
            zonePlaylists: details.zonePlaylists.map((zone) =>
                zone.playlistId.startsWith(LOCAL_PLAYLIST_ID_PREFIX)
                    ? zone
                    : { ...zone, playlistId: '', playlistName: '' },
            ),
        }));
    }

    /**
     * Prepends `count` freshly generated license slots to the existing list.
     *
     * @param count - Number of new uuid-backed slots to add.
     * @returns {void}
     */
    public addLicenses(count: number): void {
        this._hostDetails.update((details) => {
            const added: LicenseEntry[] = Array.from({ length: count }, () => {
                const licenseId = uuidv4();
                return { name: `license-${licenseId}`, licenseId, isGenerated: true };
            });
            return { ...details, numberOfLicense: [...added, ...details.numberOfLicense] };
        });
    }

    /**
     * Removes a single generated license slot by id.
     *
     * @param licenseId - The id of the license to remove.
     * @returns {void}
     */
    public removeLicense(licenseId: string): void {
        this._hostDetails.update((details) => ({
            ...details,
            numberOfLicense: details.numberOfLicense.filter(
                (license) => license.licenseId !== licenseId,
            ),
        }));
    }

    /**
     * Replaces the business-hours configuration.
     *
     * @param businessHours - The updated seven-day hours array.
     * @returns {void}
     */
    public setBusinessHours(businessHours: BusinessDayHours[]): void {
        this._hostDetails.update((details) => ({ ...details, businessHours }));
    }

    /**
     * Shallow-merges a partial screen-details patch into the draft.
     *
     * @param patch - Fields to merge into the current screen draft.
     * @returns {void}
     */
    public patchScreenDetails(patch: Partial<ScreenDetails>): void {
        this._screenDetails.update((details) => ({ ...details, ...patch }));
    }

    /**
     * Applies a template choice: stores its id/name/zones and reseeds the
     * per-zone playlist assignments (one blank entry per zone, in zone order).
     *
     * @remarks
     * Re-picking the already-selected template keeps existing assignments.
     *
     * @param templateId - Chosen template id.
     * @param templateName - Chosen template display name.
     * @param zones - Positioned zones defined by the template.
     * @returns {void}
     */
    public selectTemplate(
        templateId: string,
        templateName: string,
        zones: ApiTemplateZone[],
    ): void {
        this._screenDetails.update((details) => {
            if (details.templateId === templateId) return details;
            const templateZones = [...zones].sort((a, b) => a.order - b.order);
            const zonePlaylists: ScreenZoneAssignment[] = templateZones.map((zone) => ({
                zoneName: zone.name,
                playlistId: '',
                playlistName: '',
            }));
            return {
                ...details,
                templateId,
                templateName,
                totalZones: templateZones.length,
                templateZones,
                zonePlaylists,
            };
        });
    }

    /**
     * Assigns a playlist to a single template zone.
     *
     * @param zoneName - The zone to assign.
     * @param playlistId - The chosen playlist id (empty clears the assignment).
     * @param playlistName - The chosen playlist display name.
     * @returns {void}
     */
    public assignZonePlaylist(zoneName: string, playlistId: string, playlistName: string): void {
        this._screenDetails.update((details) => ({
            ...details,
            zonePlaylists: details.zonePlaylists.map((zone) =>
                zone.zoneName === zoneName ? { ...zone, playlistId, playlistName } : zone,
            ),
        }));
    }

    /**
     * Appends pending content uploads (blobs) to a playlist's pending list.
     *
     * @param playlistId - The playlist the files were added to.
     * @param uploads - The pending uploads to append.
     * @returns {void}
     */
    public addPendingUploads(playlistId: string, uploads: PendingUpload[]): void {
        if (!playlistId || uploads.length === 0) return;
        this._pendingUploads.update((current) => ({
            ...current,
            [playlistId]: [...(current[playlistId] ?? []), ...uploads],
        }));
    }

    /**
     * Attaches a captured poster frame to a pending upload already held for a playlist.
     *
     * @remarks
     * Applied after the fact because the capture is async — the upload lands in the grid
     * immediately and gains its still preview a moment later. A no-op once the upload has
     * been removed.
     *
     * @param playlistId - The playlist the upload belongs to.
     * @param id - The pending upload id to patch.
     * @param thumbnailUrl - Data URL of the captured frame.
     * @returns {void}
     */
    public setPendingUploadThumbnail(playlistId: string, id: string, thumbnailUrl: string): void {
        this._pendingUploads.update((current) => {
            const list = current[playlistId];
            if (!list?.some((upload) => upload.id === id)) return current;
            return {
                ...current,
                [playlistId]: list.map((upload) =>
                    upload.id === id ? { ...upload, thumbnailUrl } : upload,
                ),
            };
        });
    }

    /**
     * Records the media-library row a pending upload was persisted as.
     *
     * @remarks
     * Marks the blob as already pushed so a retried submission skips it — the file is no
     * longer a pending blob, only a content id waiting to be assigned. A no-op once the
     * upload has been removed.
     *
     * @param playlistId - The playlist the upload belongs to.
     * @param id - The pending upload id to patch.
     * @param uploadedContent - The content row returned by the media-library write.
     * @returns {void}
     */
    public markPendingUploadUploaded(
        playlistId: string,
        id: string,
        uploadedContent: ApiContent,
    ): void {
        this._pendingUploads.update((current) => {
            const list = current[playlistId];
            if (!list?.some((upload) => upload.id === id)) return current;
            return {
                ...current,
                [playlistId]: list.map((upload) =>
                    upload.id === id ? { ...upload, uploadedContent } : upload,
                ),
            };
        });
    }

    /**
     * Removes a single pending upload from a playlist, revoking its preview object URL.
     *
     * @param playlistId - The playlist the upload belongs to.
     * @param id - The pending upload id to remove.
     * @returns {void}
     */
    public removePendingUpload(playlistId: string, id: string): void {
        this._pendingUploads.update((current) => {
            const list = current[playlistId];
            if (!list) return current;
            const removed = list.find((upload) => upload.id === id);
            if (removed) URL.revokeObjectURL(removed.previewUrl);
            return { ...current, [playlistId]: list.filter((upload) => upload.id !== id) };
        });
    }

    /**
     * Appends selected media-library contents to a playlist's selected-contents list,
     * stamping each with its own {@link ScreenSelectedContent.instanceId}.
     *
     * @remarks
     * Deliberately not de-duplicated by content id — a playlist may show the same content
     * more than once, which is what the single-playlist add-content flow already allows.
     * De-duplicating here silently swallowed any pick that was already in the grid.
     *
     * @param playlistId - The playlist the contents were added to.
     * @param contents - The selected contents to append.
     * @returns {void}
     */
    public addSelectedContents(playlistId: string, contents: NewScreenSelectedContent[]): void {
        if (!playlistId || contents.length === 0) return;
        const additions: ScreenSelectedContent[] = contents.map((content) => ({
            ...content,
            instanceId: uuidv4(),
        }));
        this._selectedContents.update((current) => ({
            ...current,
            [playlistId]: [...(current[playlistId] ?? []), ...additions],
        }));
    }

    /**
     * Removes a single selected content entry from a playlist.
     *
     * @param playlistId - The playlist the content belongs to.
     * @param instanceId - The entry to remove; the content id would drop every copy.
     * @returns {void}
     */
    public removeSelectedContent(playlistId: string, instanceId: string): void {
        this._selectedContents.update((current) => {
            const list = current[playlistId];
            if (!list) return current;
            return {
                ...current,
                [playlistId]: list.filter((content) => content.instanceId !== instanceId),
            };
        });
    }

    /**
     * Adds an inline-created playlist to the draft.
     *
     * @remarks
     * Additive — earlier drafts are kept, so every playlist created during the wizard stays
     * pickable for any zone. Assigning one is a separate call ({@link assignZonePlaylist}).
     *
     * @param playlist - The created playlist's local id, name and description.
     * @returns {void}
     */
    public setCreatedPlaylist(playlist: CreatedPlaylist): void {
        this._createdPlaylists.update((current) => ({ ...current, [playlist.id]: playlist }));
    }

    /**
     * Caches a fetched page of a playlist's contents.
     *
     * @param playlistId - The playlist the rows belong to.
     * @param items - The rows returned for this page.
     * @param pagination - The pagination block reported alongside them, if any.
     * @param append - True for a Show More page, appended to what is already cached.
     * @returns {void}
     */
    public setPlaylistContents(
        playlistId: string,
        items: ApiPlaylistContent[],
        pagination: ApiPagination | null,
        append = false,
    ): void {
        this._playlistContents.update((current) => {
            const existing = current[playlistId];
            return {
                ...current,
                [playlistId]: {
                    items: append && existing ? [...existing.items, ...items] : items,
                    pagination: pagination ?? existing?.pagination ?? null,
                },
            };
        });
    }

    /**
     * Merges newly-resolved Block detail into the cache.
     *
     * @param blocks - Resolved blocks keyed by `blockId`, merged into what is already cached.
     * @returns {void}
     */
    public setBlockDetails(blocks: Record<string, ApiBlock>): void {
        this._blockDetails.update((current) => ({ ...current, ...blocks }));
    }

    /**
     * Merges newly-fetched saved Block entries into the cache.
     *
     * @param entries - Saved entries keyed by `blockId`, merged into what is already cached.
     * @returns {void}
     */
    public setBlockEntries(entries: Record<string, ApiBlockContent[]>): void {
        this._blockEntries.update((current) => ({ ...current, ...entries }));
    }

    /**
     * Drops cached playlist contents so the next visit refetches them.
     *
     * @param playlistId - The playlist to drop; omit to clear every cached playlist.
     * @returns {void}
     */
    public clearPlaylistContents(playlistId?: string): void {
        if (!playlistId) {
            this._playlistContents.set({});
            return;
        }
        this._playlistContents.update((current) => {
            if (!(playlistId in current)) return current;
            const next = { ...current };
            delete next[playlistId];
            return next;
        });
    }

    /**
     * Revokes every pending upload's preview URL and clears the pending map.
     *
     * @returns {void}
     */
    private clearPendingUploads(): void {
        for (const uploads of Object.values(this._pendingUploads())) {
            for (const upload of uploads) URL.revokeObjectURL(upload.previewUrl);
        }
        this._pendingUploads.set({});
    }

    /**
     * Upserts a license's installation-date assignment.
     *
     * @param entry - The assignment to write; replaces any existing entry for the license.
     * @returns {void}
     */
    public assignInstallationDate(entry: InstallationDateEntry): void {
        this._installationDates.update((entries) => [
            ...entries.filter((existing) => existing.licenseId !== entry.licenseId),
            entry,
        ]);
    }

    /**
     * Clears a single license's installation-date assignment.
     *
     * @param licenseId - The license to unschedule.
     * @returns {void}
     */
    public removeInstallationDate(licenseId: string): void {
        this._installationDates.update((entries) =>
            entries.filter((entry) => entry.licenseId !== licenseId),
        );
    }

    /**
     * Replaces the installation-date assignments wholesale (e.g. past-date cleanup).
     *
     * @param entries - The assignments to keep.
     * @returns {void}
     */
    public setInstallationDates(entries: InstallationDateEntry[]): void {
        this._installationDates.set(entries);
    }

    /**
     * Sets the general "information is accurate" confirmation.
     *
     * @param checked - Whether the box is ticked.
     * @returns {void}
     */
    public setConfirmationChecked(checked: boolean): void {
        this._reviewConfirmation.update((review) => ({
            ...review,
            isConfirmationChecked: checked,
        }));
    }

    /**
     * Sets the territory confirmation, stamping the confirmation date when ticked.
     *
     * @param checked - Whether the box is ticked.
     * @returns {void}
     */
    public setTerritoryConfirmationChecked(checked: boolean): void {
        this._reviewConfirmation.update((review) => ({
            ...review,
            isTerritoryConfirmationChecked: {
                isChecked: checked,
                confirmationDate: checked ? new Date().toISOString() : '',
            },
        }));
    }

    /**
     * Clears both Step 4 confirmations, dropping the stamped confirmation date.
     *
     * @remarks
     * Called when draft data the review step attests to changes, so the user has to
     * re-confirm the new details rather than submitting under a stale tick.
     *
     * @returns {void}
     */
    public clearReviewConfirmation(): void {
        this._reviewConfirmation.set(createEmptyReviewConfirmation());
    }

    /**
     * Resets the host-details draft to its initial blank state.
     *
     * @returns {void}
     */
    public reset(): void {
        this._hostDetails.set(createEmptyHostDetails());
        this._screenDetails.set(createEmptyScreenDetails());
        this._installationDates.set([]);
        this._reviewConfirmation.set(createEmptyReviewConfirmation());
        this._searchHostPlace.set(null);
        this._logo.set('');
        this.selectedLicenseIds.set(new Set());
        this._selectedDealerName.set('');
        this.clearPendingUploads();
        this._selectedContents.set({});
        this._createdPlaylists.set({});
        this._playlistContents.set({});
        this._blockDetails.set({});
        this._blockEntries.set({});
    }
}
