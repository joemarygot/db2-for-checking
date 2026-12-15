/** Proposed. Body of the request that scrapes an advertiser's details from uploaded ads. */
export interface ScrapeAdvertiserDto {
    /** Advertiser the ads belong to. */
    advertiserId: string;
    /** Uploaded files to read. */
    contentIds: string[];
}

/** Advertiser detail the scrape can change. */
export type ScrapeChangeField = 'phone' | 'email' | 'website' | 'address' | 'city' | 'state';

/** Proposed. One detail whose scraped value differs from the saved one. */
export interface ApiAdvertiserScrapeChange {
    /** Advertiser field to update. */
    field: ScrapeChangeField;
    /** Label shown to the user, e.g. `Phone`. */
    label: string;
    /** Saved value. */
    before: string;
    /** Scraped value. */
    after: string;
}

/** Proposed. Result of scraping the ads of one advertiser. */
export interface ApiAdvertiserScrape {
    /** Whether any detail differs from what is saved. */
    status: 'no-changes' | 'changes';
    /** Advertiser the scrape ran for. */
    advertiserId: string;
    /** Advertiser name. */
    advertiserName: string;
    /** Details that differ; empty when `status` is `no-changes`. */
    changes: ApiAdvertiserScrapeChange[];
}

/** Proposed. Body of the request that reads the details of a new advertiser from its website. */
export interface ScrapeWebsiteDto {
    /** Website address the user entered. */
    website: string;
}

/** Proposed. Details of a new advertiser read from its website. */
export interface ApiWebsiteScrape {
    /** Business name found on the website. */
    businessName: string;
    /** Category found on the website. */
    category: string;
    /** Street address. */
    address: string;
    /** City. */
    city: string;
    /** Two-letter state code. */
    state: string;
    /** Five-digit ZIP code. */
    zip: string;
    /** Contact email. */
    email: string;
    /** Phone number. */
    phone: string;
    /** Website. */
    website: string;
    /** Social media links. */
    socialLinks: string[];
}
