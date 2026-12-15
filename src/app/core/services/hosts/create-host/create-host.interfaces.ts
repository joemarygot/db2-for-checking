/** Local Imports */
import { ApiPagination } from '../../interfaces';
import { ApiContent } from '../../media-library/media-library.interface';
import { ApiPlaylistContent } from '../../playlists/playlists.interface';
import { ApiTemplateZone } from '../../templates/templates.interface';
import { CreateHostZoneContentDto } from '../hosts.interfaces';

/**
 * Stepper step shape consumed by the `ntv-stepper` sidebar in the create-host flow.
 */
export interface HostStepperStep {
    id: HostStepId;
    label: string;
    subtitle?: string;
    description?: string;
    completed?: boolean;
    active?: boolean;
    disabled?: boolean;
    error?: boolean;
    warning?: boolean;
}

/**
 * Identifiers for the four main steps of the host installation wizard.
 */
export type HostStepId =
    'create-host' | 'create-screen' | 'set-installation' | 'review-information';

/**
 * A single contiguous open→close window within a business day.
 *
 * @remarks
 * Times are stored as 24-hour `HH:mm` display strings (e.g. `'09:00'`), which
 * sort and compare lexicographically — the business-hours validators rely on that.
 */
export interface HourPeriod {
    /** Opening time as a 24-hour `HH:mm` string. */
    open: string;
    /** Closing time as a 24-hour `HH:mm` string. */
    close: string;
}

/**
 * Per-day business-hours configuration for the host.
 */
export interface BusinessDayHours {
    /** Full day name, e.g. `'Sunday'`. */
    day: string;
    /** Short abbreviation used by the day toggles, e.g. `'Sun'`. */
    abbr: string;
    /** Whether the host is open on this day (legacy `status`). */
    enabled: boolean;
    /** When true, the day is treated as `00:00`→`23:59` and the period editor is hidden. */
    is24Hours: boolean;
    /** Open windows for the day; ignored while {@link is24Hours} is set. */
    periods: HourPeriod[];
}

/**
 * A license slot generated from the "number of licenses" selection.
 *
 * @remarks
 * Each entry carries a client-side `licenseId` (uuid) so Step 3 can schedule an
 * installation date per slot before the backend assigns real license ids.
 */
export interface LicenseEntry {
    /** Human-readable label, e.g. `'License 1'`. */
    name: string;
    /** Client-generated uuid that links this slot across steps. */
    licenseId: string;
    /**
     * `true` for slots generated inside this wizard (removable); falsy for a dealer's
     * existing licenses, which are pre-existing and must not be deleted here.
     */
    isGenerated?: boolean;
}

/**
 * The selected Google Places business from the search sub-step.
 *
 * @remarks
 * Mirrors the legacy `searchHostPlace` draft block; only set once the user picks a
 * place. Its presence is what gates the search-derived draft keys (logo, validated
 * flags) in the logged/persisted draft content.
 */
export interface SearchHostPlace {
    /** Business name from the Places result. */
    name: string;
    /** Formatted address shown to the user. */
    value: string;
    /** Google place id. */
    id: string;
}

/**
 * A single template-zone → playlist assignment made in the Assign Playlist sub-step.
 */
export interface ScreenZoneAssignment {
    /** Zone label from the chosen template, e.g. `'Main'`. */
    zoneName: string;
    /** Assigned playlist id; empty until the user picks one. */
    playlistId: string;
    /** Assigned playlist display name (for the review step). */
    playlistName: string;
}

/**
 * A playlist created inline in the Assign Playlist sub-step but not yet persisted.
 *
 * @remarks
 * Held in wizard state (keyed by {@link CreatedPlaylist.id}) so it survives step navigation,
 * mirroring how generated licenses persist. The real playlist is created on final submit
 * (Phase 9); this is the draft's `createScreen.playlistsToCreate` entry.
 */
export interface CreatedPlaylist {
    /** Synthetic local id (prefixed) used as the zone assignment + dropdown value. */
    id: string;
    /** Playlist name entered in the modal. */
    name: string;
    /** Playlist description entered in the modal. */
    description: string;
}

/**
 * One assigned playlist's fetched contents, cached for the wizard's lifetime.
 *
 * @remarks
 * Kept as the raw API rows rather than the display shape so the cache stays a core
 * concern — the Assign Playlist sub-step owns the mapping to its grid items.
 */
export interface CachedPlaylistContents {
    /** Rows accumulated so far: the first page plus any Show More pages. */
    items: ApiPlaylistContent[];
    /** Pagination reported by the most recent page, or `null` if the API omitted it. */
    pagination: ApiPagination | null;
}

/**
 * A content file selected in the Assign Playlist sub-step but not yet uploaded.
 *
 * @remarks
 * Runtime-only: holds the raw {@link file} blob plus an object-URL {@link previewUrl}
 * for the contents grid. Deliberately kept out of the serialized draft (blobs can't be
 * JSON-encoded); the physical upload happens on final submit (Phase 9).
 */
export interface PendingUpload {
    /** Client-generated id, stable for the grid `track` and removal. */
    id: string;
    /** Display title (the selected file name). */
    title: string;
    /**
     * Sanitized upload file name (stem + extension), used both as the Filestack object
     * name and the media-library row's `fileName`.
     *
     * @remarks
     * The raw `File.name` is not usable here — spaces and parens survive into the S3 key,
     * and the media-library API rejects the resulting unencoded URL with a 400.
     */
    fileName: string;
    /**
     * MIME type to register the content under, normalized for the API.
     *
     * @remarks
     * Not `File.type` — the API expects the MIME type to track the extension
     * (`image/jpg` for a `.jpg`), which the browser does not do.
     */
    fileType: string;
    /** Coarse media kind used for the type badge. */
    type: 'IMAGE' | 'VIDEO';
    /** The raw file blob, held for the deferred upload. */
    file: File;
    /** Object URL used to preview the blob in the contents grid. */
    previewUrl: string;
    /**
     * Still image shown in the contents grid — a captured poster frame for videos,
     * absent until the capture resolves (and for videos it cannot decode).
     *
     * @remarks
     * Images preview fine from {@link previewUrl}; a video object URL does not, since the
     * thumbnail slot is rendered as an `<img>`.
     */
    thumbnailUrl?: string;
    /**
     * The media-library row this blob became once it was pushed, set on the upload's
     * first successful submit.
     *
     * @remarks
     * Present means the file no longer needs uploading — the blob is already persisted
     * and owns a content id. A submission whose uploads succeeded but whose
     * `POST /api/hosts` failed leaves these behind, so retrying reuses them instead of
     * pushing the same file (and creating a duplicate media-library row) again.
     */
    uploadedContent?: ApiContent;
}

/**
 * An existing media-library content chosen via the Add Content modal in the Assign
 * Playlist sub-step, held per playlist until final submit.
 *
 * @remarks
 * Unlike {@link PendingUpload}, these already live in the media library (no blob to
 * upload) — only their id/preview is held so they render in the contents grid and can
 * be assigned to the playlist on final submit.
 */
export interface ScreenSelectedContent {
    /**
     * Per-entry id stamped when the pick is held, stable for the grid `track` and removal.
     *
     * @remarks
     * Distinct from {@link id} because the same media-library content may be added to a
     * playlist more than once — the playlists flow allows it (the server mints a fresh
     * `playlistContentId` per assignment), so the wizard has to tell the copies apart.
     */
    instanceId: string;
    /** Content id (media-library `contentId`), carried into the submit payload. */
    id: string;
    /** Display title. */
    title: string;
    /** Coarse media kind used for the type badge. */
    type: string;
    /** Full-size media URL. */
    src: string;
    /** Thumbnail URL used in the contents grid. */
    thumbnail: string;
    /** Owner/publisher name (for the media-details modal). */
    ownerName?: string;
    /** Uploader client-type / role (for the media-details modal). */
    createdByClientType?: string;
    /** Formatted file size string, e.g. `852.57 KB` (for the media-details modal). */
    size?: string;
    /** Duration string for video/audio (for the media-details modal). */
    duration?: string;
    /** Upload date ISO string (for the media-details modal). */
    createdAt?: string;
    /** Stored file name, e.g. `vrde1YcaQL6XUED1QBLI_IMG_9466.jpg` (for the submit payload). */
    fileName?: string;
    /** Duration in seconds (for the submit payload; {@link duration} is display-only). */
    durationSeconds?: number;
    /** Uploader of the content (for the submit payload). */
    createdBy?: string;
    /** Original capture date from the file's metadata (for the submit payload). */
    originalDateCreated?: string;
}

/**
 * A pick straight out of the Add Content modal, before the draft stamps its instance id.
 *
 * @remarks
 * The modal knows the media-library content, not which entry of the playlist it becomes;
 * {@link CreateHostStateService.addSelectedContents} mints the `instanceId` as it holds it.
 */
export type NewScreenSelectedContent = Omit<ScreenSelectedContent, 'instanceId'>;

/**
 * The full Step 2 screen payload backing the create-screen Signal Form.
 *
 * @remarks
 * Scalars are non-null strings so the Signal Form schema binds directly, mirroring
 * {@link HostDetails}. Template choice seeds {@link zonePlaylists} — one entry per
 * template zone — which the Assign Playlist sub-step then fills in.
 */
export interface ScreenDetails {
    /** Screen display name. */
    screenName: string;
    /** Short description of the screen. */
    description: string;
    /** Selected screen type display name. */
    screenType: string;
    /** Selected layout template id; empty until a template card is picked. */
    templateId: string;
    /** Selected template display name (for the review step). */
    templateName: string;
    /** Zone count of the selected template. */
    totalZones: number;
    /** Positioned zones of the selected template (drives the assign-playlist preview). */
    templateZones: ApiTemplateZone[];
    /** Per-zone playlist assignments, seeded when a template is chosen. */
    zonePlaylists: ScreenZoneAssignment[];
}

/**
 * A single license → installation-date assignment made in Step 3.
 *
 * @remarks
 * `installDate` is a local-date `YYYY-MM-DD` string (never a UTC timestamp) so
 * past-date checks compare lexicographically against today without timezone
 * shifts. `bgColor` visually links the license across the rows and the calendar.
 */
export interface InstallationDateEntry {
    /** Client-generated license uuid from Step 1 ({@link LicenseEntry.licenseId}). */
    licenseId: string;
    /** License display name, e.g. `'License 1'`. */
    licenseName: string;
    /** Scheduled installation date as a local `YYYY-MM-DD` string. */
    installDate: string;
    /** Colour associated with this license in the calendar. */
    bgColor?: string;
}

/**
 * The Step 4 review confirmations persisted into the draft.
 *
 * @remarks
 * Mirrors the legacy `reviewInformation` draft block: a general accuracy
 * confirmation plus the territory confirmation, which also records when it
 * was ticked. Both must be checked before Submit is enabled.
 */
export interface ReviewConfirmation {
    /** General "all information is accurate" confirmation. */
    isConfirmationChecked: boolean;
    /** Territory confirmation with its check timestamp. */
    isTerritoryConfirmationChecked: {
        /** Whether the territory confirmation is ticked. */
        isChecked: boolean;
        /** ISO timestamp recorded when the box was ticked, or empty. */
        confirmationDate: string;
    };
}

/**
 * The full Step 1 host-details payload backing the create-host Signal Form.
 *
 * @remarks
 * Every scalar field is a non-null string so the Signal Form schema can bind it
 * directly; emptiness (`''`) is what the `required` validators key off.
 */
export interface HostDetails {
    /** Owning dealer id (set in the search sub-step; required to leave sub-step 0). */
    dealerId: string;
    /** Business / host name. */
    businessName: string;
    /** Latitude as a string (kept as text to match the geo inputs). */
    latitude: string;
    /** Longitude as a string. */
    longitude: string;
    /** Street address. */
    address: string;
    /** City name. */
    city: string;
    /** Display form of the selected city, `City, State` (from the cities-state dataset). */
    cityFullName: string;
    /** State or province code/name; drives US vs Canada postal validation. */
    state: string;
    /** Region grouping. */
    region: string;
    /** Postal / ZIP code; validated against {@link state}. */
    postalCode: string;
    /** Broad category bucket. */
    generalCategory: string;
    /** Specific business category. */
    category: string;
    /** IANA timezone id. */
    timezone: string;
    /** Optional contact person name. */
    contactPerson: string;
    /** Optional contact number; when present must be 10 digits. */
    contactNumber: string;
    /** License slots generated from the license-count selection. */
    numberOfLicense: LicenseEntry[];
    /** Seven-day business-hours configuration. */
    businessHours: BusinessDayHours[];
}

/**
 * Every wizard slice the create-host payload is assembled from.
 *
 * @remarks
 * Mirrors the {@link CreateHostStateService} signals one-for-one, except
 * {@link zoneContents}, which the caller resolves first — pending blob uploads must be
 * pushed to the media library before their contents can be referenced by id.
 */
export interface CreateHostPayloadInput {
    /** Step 1 host-details draft. */
    hostDetails: HostDetails;
    /** The picked Google Places business, or `null` when the host was entered manually. */
    searchHostPlace: SearchHostPlace | null;
    /** Place logo URL (search-derived). */
    logo: string;
    /** Ids of the licenses checked in the Step 1 panel. */
    selectedLicenseIds: Set<string>;
    /** Step 3 license → installation-date assignments. */
    installationDates: InstallationDateEntry[];
    /** Step 2 screen draft. */
    screenDetails: ScreenDetails;
    /** Inline-created playlists keyed by local playlist id. */
    createdPlaylists: Record<string, CreatedPlaylist>;
    /** Resolved playlist contents keyed by zone name (uploads already persisted). */
    zoneContents: Record<string, CreateHostZoneContentDto[]>;
}
