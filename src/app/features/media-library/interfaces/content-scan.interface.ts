/** Core Imports */
import { ApiContentScan } from '@core/services/media-ownership/media-ownership.interfaces';

/** One uploaded file handed to the AI Content Scan. */
export interface ContentScanFile {
    /** Uploader file id. */
    key: string;
    /** File name with its extension. */
    fileName: string;
    /** Address of the uploaded file. */
    url: string;
    /** Preview image address; empty when there is none. */
    thumbnailUrl: string;
    /** Whether the file is a video. */
    isVideo: boolean;
}

/** Where a file is in the scan queue. */
export type ContentScanState = 'waiting' | 'running' | 'done';

/**
 * What the scan pop-up shows for a finished file: a business that is not an advertiser yet, an
 * existing advertiser, an existing host, host content with no matching host, or nothing found.
 */
export type ContentScanStatus = 'new' | 'advertiser' | 'host' | 'unmatchedHost' | 'none';

/** One file row of the scan pop-up. */
export interface UiContentScanRow {
    /** Uploader file id. */
    key: string;
    /** File name. */
    fileName: string;
    /** Preview image address. */
    thumbnailUrl: string;
    /** Whether the file is a video. */
    isVideo: boolean;
    /** Queue state. */
    state: ContentScanState;
    /** Scan result once done; null while waiting, running, or when the scan failed. */
    result: ApiContentScan | null;
    /** What the row shows once done. */
    status: ContentScanStatus;
    /** Whether the row's box is ticked: create the business, or assign the match. */
    ticked: boolean;
}

/** Owner a file is saved with after the scan. */
export interface ContentScanAssignment {
    /** Advertiser id, or null. */
    advertiserId: string | null;
    /** Host location id, or null. */
    hostLocationId: string | null;
}

/** What the scan pop-up hands back when it closes. */
export interface ContentScanOutcome {
    /** Owner of each file, by uploader file id. */
    assignments: Record<string, ContentScanAssignment>;
    /** Names of the advertisers created from the scan. */
    createdNames: string[];
}
