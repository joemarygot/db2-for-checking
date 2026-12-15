/** Core Imports */
import {
    ApiAdReading,
    ApiAdReadingProfile,
} from '@core/services/media-ownership/media-ownership.interfaces';

/** Which dealer upload design is in use. */
export type DealerUploadMode = 'step-by-step' | 'background';

/** Owner chips above the dealer's media contents. */
export type DealerOwnerFilter = 'all' | 'advertiser' | 'host' | 'unassigned';

/** Who a file is for in the upload form. */
export type DealerUploadOwner = 'advertiser' | 'host' | 'both' | 'unassigned';

/** Details of a business created from an ad, editable before upload. */
export interface DealerNewAdvertiserValues {
    /** Business name. */
    businessName: string;
    /** Category. */
    category: string;
    /** Phone. */
    phone: string;
    /** Email. */
    email: string;
    /** Website. */
    website: string;
    /** Street address. */
    address: string;
    /** City and state. */
    location: string;
    /** Social links explicitly read from the ad. */
    socialLinks: string[];
}

/** One file waiting to be uploaded. */
export interface DealerUploadFile {
    /** Key of the row. */
    key: string;
    /** File name. */
    name: string;
    /** Media kind. */
    kind: 'image' | 'video';
    /** MIME type. */
    mimeType: string;
    /** Size in bytes. */
    sizeBytes: number;
    /** Preview address. */
    previewUrl: string;
    /** What was read from the ad; null while reading or before it is read. */
    reading: ApiAdReading | null;
    /** Chosen owner kind. */
    owner: DealerUploadOwner;
    /** Chosen advertiser id, `new` to create one from the ad, or empty. */
    advertiserId: string;
    /** Chosen host id, or empty. */
    hostLocationId: string;
    /** Values of the advertiser to create. */
    newAdvertiser: DealerNewAdvertiserValues;
    /** Whether the possible duplicate was answered. */
    isDuplicateAnswered: boolean;
}

/** Progress of a file uploaded in the background. */
export interface DealerUploadJob {
    /** Stage. */
    stage: 'uploading' | 'processing' | 'review';
    /** Upload percentage. */
    percent: number;
    /** File name. */
    name: string;
    /** Preview address. */
    previewUrl: string;
    /** Reading, once the file has been read. */
    reading: ApiAdReading | null;
}

/** A message about an upload, with an optional button. */
export interface DealerUploadMessage {
    /** Message id. */
    id: number;
    /** Colour. */
    kind: 'success' | 'info' | 'warning';
    /** Title. */
    title: string;
    /** Supporting line. */
    text: string;
    /** Button; null when there is none. */
    action: { label: string; run: () => void } | null;
}

/** Notice shown after an ad changed an advertiser's profile. */
export interface DealerProfileNotice {
    /** The advertiser as it was before. */
    previous: ApiAdReadingProfile;
    /** New phone number. */
    phone: string;
}
