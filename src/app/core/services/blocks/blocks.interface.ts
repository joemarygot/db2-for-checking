/** Shared imports */
import { BaseQueryParams } from '@shared';

/** Local imports */
import { ApiPlaylistContent } from '../playlists/playlists.interface';

/** A playlist a block is assigned to, as nested in `GET /api/blocks` */
export interface ApiBlockPlaylist {
    playlistId: string;
    playlistName: string;
    isMain?: boolean;
    description?: string | null;
    totalContent?: number;
    /** The block's entries in this playlist — only sent by `GET /api/blocks/{id}` */
    playlistContents?: ApiPlaylistContent[];
    /** Licenses the playlist plays on — only sent by `GET /api/blocks/{id}` */
    assignedLicenses?: string[];
}

/** The dealer's business record, nested in {@link ApiBlockDealer} */
export interface ApiBlockDealerClientInformation {
    clientInformationId?: string;
    businessName?: string | null;
    alias?: string | null;
}

/**
 * The dealer (user) that owns a block, as nested in `GET /api/blocks`.
 *
 * @remarks
 * The API returns the full user record; only the fields the dashboard reads are typed here.
 */
export interface ApiBlockDealer {
    userId: string;
    username?: string;
    firstName?: string | null;
    lastName?: string | null;
    emailAddress?: string | null;
    clientInformation?: ApiBlockDealerClientInformation | null;
}

/** A block record as returned by `GET /api/blocks` and `GET /api/blocks/{id}` */
export interface ApiBlock {
    blockId: string;
    blockName: string;
    /** Name of the user who created the block. */
    createdByName?: string | null;
    dealerId: string;
    metadata: Record<string, unknown> | null;
    createdAt: string;
    createdBy: string;
    updatedAt: string;
    updatedBy: string;
    deletedAt: string | null;
    deletedBy: string | null;
    dealer?: ApiBlockDealer | null;
    /** Playlists this block is assigned to */
    playlists?: ApiBlockPlaylist[];
    /** Number of active content entries in the block */
    totalContent: number;
    /** Playback duration, in seconds, of the block's active content entries */
    totalDuration: number;
}

/**
 * One saved entry of a block, as returned by `GET /api/blocks/{id}/contents`.
 *
 * @remarks
 * The API also nests the full media or channel record; only the fields the dashboard reads are
 * typed here.
 */
export interface ApiBlockContent {
    blockContentId: string;
    blockId: string;
    /** `media` or `channel` */
    contentType: string;
    /** The media's id; null for a channel entry */
    contentId: string | null;
    /** The channel's id; null for a media entry */
    channelId: string | null;
    sequence: number;
    /** Seconds the entry plays for in the block — for a channel, the block's own duration */
    duration: number | null;
}

/** Query for `GET /api/blocks/export`: the Blocks list query plus the columns to write */
export interface BlockExportQueryParams extends BaseQueryParams {
    /** Comma-separated visible column keys in display order (`actions` is not exportable) */
    columns: string;
    /** Name for the XLSX download and worksheet; the API defaults to `Block Data` */
    fileName?: string;
}
