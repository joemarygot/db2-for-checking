/** Proposed. Who a media file is for, as `GET /api/content-ownership` returns it. */
export interface ApiContentOwnership {
    /** Content id. */
    contentId: string;
    /** Advertiser id; null when it is not for an advertiser. */
    advertiserId: string | null;
    /** Advertiser name. */
    advertiserName: string | null;
    /** Host location id; null when it is not for a host. */
    hostLocationId: string | null;
    /** Host name. */
    hostName: string | null;
    /** Whether the file plays on a screen now. */
    isPlaying: boolean;
}

/** Proposed. Body of `PUT /api/content-ownership/:contentId`. */
export interface UpdateContentOwnershipDto {
    /** Advertiser id, or null to remove it. */
    advertiserId: string | null;
    /** Advertiser name, or null to remove it. */
    advertiserName: string | null;
    /** Host location id, or null to remove it. */
    hostLocationId: string | null;
    /** Host name, or null to remove it. */
    hostName: string | null;
    /** Playlists to add the file to. */
    playlistIds?: string[];
}

/** How sure the reader is about a value. */
export type AdReadingConfidence = 'High' | 'Medium' | 'Low' | 'Not found';

/** Proposed. A value read from an ad. */
export interface ApiAdReadingValue {
    /** The value; empty when it is not on the ad. */
    value: string;
    /** How sure the reader is. */
    confidence: AdReadingConfidence;
}

/** Proposed. Body of `POST /api/content-ownership/read`. */
export interface ReadAdsDto {
    /** File names to read. */
    fileNames: string[];
}

/** Proposed. What was read from one ad. */
export interface ApiAdReading {
    /** File name that was read. */
    fileName: string;
    /** An existing advertiser, a new business, or no business found. */
    result: 'match' | 'new' | 'none';
    /** Business name read from the ad. */
    businessName: ApiAdReadingValue;
    /** Business category. */
    category: ApiAdReadingValue;
    /** Phone number. */
    phone: ApiAdReadingValue;
    /** Contact email. */
    email: ApiAdReadingValue;
    /** Website. */
    website: ApiAdReadingValue;
    /** Street address, when printed on the ad. */
    address: ApiAdReadingValue;
    /** City and state. */
    location: ApiAdReadingValue;
    /** Social profile links or handles explicitly shown on the ad. */
    socialLinks: ApiAdReadingValue[];
    /** Matched advertiser for `match`; null otherwise. */
    matchedAdvertiser: ApiAdReadingProfile | null;
    /** Existing advertiser that may be the same business as a `new` one. */
    duplicateOf: ApiAdReadingProfile | null;
}

/** Proposed. Details an existing advertiser has now. */
export interface ApiAdReadingProfile {
    /** Advertiser id. */
    advertiserId: string;
    /** Business name. */
    advertiserName: string;
    /** Phone on the profile. */
    phone: string;
    /** Email on the profile. */
    email: string;
    /** Website on the profile. */
    website: string;
    /** Street address on the profile. */
    address: string;
    /** City and state on the profile. */
    location: string;
    /** Social links on the profile. */
    socialLinks: string[];
}

/** Where a scan result came from: the file name code, or a reading of the content itself. */
export type ContentScanSource = 'fileName' | 'content';

/** What a scanned file is for. */
export type ContentScanKind = 'advertiser' | 'host' | 'none';

/** Proposed. Body of `POST /api/content-ownership/scan`: one uploaded file to scan. */
export interface ScanContentDto {
    /** Dealer the file is uploaded for; matches are looked up among this dealer's records. */
    dealerId: string;
    /** File name, read first for the `<prefix>_<number><A|H><BusinessName>` code. */
    fileName: string;
    /** Address of the uploaded file, read when the file name has no code. */
    url: string;
}

/** Proposed. What the AI Content Scan found in one file. */
export interface ApiContentScan {
    /** File name that was scanned. */
    fileName: string;
    /** Whether the file name code or the content gave the result. */
    source: ContentScanSource;
    /** An advertiser's ad, host content, or nothing found. */
    kind: ContentScanKind;
    /** Business or host name; empty when nothing was found. */
    businessName: string;
    /** Business category; empty when not found. */
    category: string;
    /** Phone number; empty when not found. */
    phone: string;
    /** Address or city and state; empty when not found. */
    location: string;
    /** Website; empty when not found. */
    website: string;
    /** Logo image address; empty when not found. */
    logoUrl: string;
    /** Primary brand colour as a hex code; empty when not found. */
    primaryColor: string;
    /** Secondary brand colour as a hex code; empty when not found. */
    secondaryColor: string;
    /** The dealer's advertiser with the same name or website; null when none. */
    matchedAdvertiserId: string | null;
    /** Name of the matched advertiser. */
    matchedAdvertiserName: string | null;
    /** The dealer's host with the same name; null when none. */
    matchedHostLocationId: string | null;
    /** Name of the matched host. */
    matchedHostName: string | null;
}
