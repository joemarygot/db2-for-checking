/** Core Imports */
import {
    ApiAdvertiserScrape,
    ApiAdvertiserScrapeChange,
    ApiWebsiteScrape,
    ScrapeAdvertiserDto,
    ScrapeWebsiteDto,
} from '@core/services/advertiser-scrape/advertiser-scrape.interfaces';

/** Local Imports */
import { MockRoute } from './mock-backend.types';
import { single } from './mock-backend.util';
import { findMockAdvertiser } from './people.mock';

/** How long the simulated scrape takes. */
const SCRAPE_LATENCY_MS = 3500;

/** Advertisers whose saved details already match their ads, so the scrape finds nothing. */
const ADVERTISERS_WITHOUT_CHANGES: ReadonlySet<string> = new Set([
    '00000005-0000-4000-8000-000000000011',
]);

/**
 * Tells whether the simulated scrape finds changes. Every advertiser has some except Longhorn
 * Fitness Club, so both outcomes can be tried with a dealer's two advertisers.
 *
 * @param advertiserId - Advertiser id.
 * @returns True when changes are found.
 */
function hasChanges(advertiserId: string): boolean {
    return !ADVERTISERS_WITHOUT_CHANGES.has(advertiserId);
}

/**
 * Builds the details the simulated scrape reads from the ads.
 *
 * @param advertiserId - Advertiser id.
 * @returns The scrape result.
 */
function scrape(advertiserId: string): ApiAdvertiserScrape {
    const advertiser = findMockAdvertiser(advertiserId);
    const advertiserName = advertiser?.businessName ?? 'this advertiser';
    const slug = advertiserName.toLowerCase().replace(/[^a-z0-9]+/g, '');
    const changes: ApiAdvertiserScrapeChange[] = hasChanges(advertiserId)
        ? [
              {
                  field: 'phone',
                  label: 'Phone',
                  before: advertiser?.phone || 'Not set',
                  after: '+1 (555) 0100-4821',
              },
              {
                  field: 'website',
                  label: 'Website',
                  before: advertiser?.website || 'Not set',
                  after: `${slug}.example.com`,
              },
          ]
        : [];

    return {
        status: changes.length ? 'changes' : 'no-changes',
        advertiserId,
        advertiserName,
        changes,
    };
}

/**
 * Builds the details the simulated scrape reads from the website of a new advertiser.
 *
 * @param website - Website address the user entered.
 * @returns The details found.
 */
function scrapeWebsite(website: string): ApiWebsiteScrape {
    const host = website
        .trim()
        .replace(/^https?:\/\//i, '')
        .replace(/^www\./i, '')
        .split(/[/?#]/)[0];
    const words = host.split('.')[0].replace(/[-_]+/g, ' ').trim();
    const businessName = (words || 'Sample Business').replace(/\b\w/g, (c) => c.toUpperCase());
    const slug = businessName.toLowerCase().replace(/[^a-z0-9]+/g, '');
    return {
        businessName,
        category: 'Cafe',
        address: '2010 2nd Ave N',
        city: 'Birmingham',
        state: 'AL',
        zip: '35203',
        email: `hello@${slug}.example.com`,
        phone: '(205) 555-0142',
        website: host,
        socialLinks: [`facebook.com/${slug}`, `instagram.com/${slug}`],
    };
}

/** Mock routes of the advertiser scrape. */
export const ADVERTISER_SCRAPE_MOCK_ROUTES: MockRoute[] = [
    {
        method: 'POST',
        path: '/api/content-ownership/scrape',
        latencyMs: SCRAPE_LATENCY_MS,
        handler: (req) => single(scrape(((req.body ?? {}) as ScrapeAdvertiserDto).advertiserId)),
    },
    {
        method: 'POST',
        path: '/api/content-ownership/scrape-website',
        latencyMs: SCRAPE_LATENCY_MS,
        handler: (req) =>
            single(scrapeWebsite(((req.body ?? {}) as ScrapeWebsiteDto).website ?? '')),
    },
];
