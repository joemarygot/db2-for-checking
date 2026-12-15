/** Core Imports */
import { ApiAdvertiser } from '@core/services/advertisers/advertisers.interface';
import { ApiHostLocation } from '@core/services/hosts/hosts.interfaces';
import {
    ApiContentScan,
    ScanContentDto,
} from '@core/services/media-ownership/media-ownership.interfaces';

/** Local Imports */
import { MockRoute } from './mock-backend.types';
import { single } from './mock-backend.util';
import { mockAdvertisersOfDealer, mockHostsOfDealer } from './people.mock';

/** Time the dummy AI Content Scan takes per file. */
const SCAN_LATENCY_MS = 1200;

/** A business the dummy content reader "finds" in a file. */
interface ScanSample {
    /** Business name. */
    name: string;
    /** Category. */
    category: string;
    /** Phone number. */
    phone: string;
    /** Address. */
    location: string;
    /** Website. */
    website: string;
    /** Primary colour. */
    primary: string;
    /** Secondary colour. */
    secondary: string;
}

/**
 * Readings given in turn to files with no name code: three made-up businesses, then a file
 * with no business details.
 */
const SAMPLES: Array<ScanSample | null> = [
    {
        name: 'Maple Street Burgers',
        category: 'Food',
        phone: '(555) 010-0142',
        location: '1520 Maple St, Springfield, TX 75001',
        website: 'maplestreetburgers.example.com',
        primary: '#D62828',
        secondary: '#FCBF49',
    },
    {
        name: 'Lakeside Yoga Studio',
        category: 'Fitness',
        phone: '(555) 010-0171',
        location: '88 Lakeshore Dr, Springfield, TX 75002',
        website: 'lakesideyoga.example.com',
        primary: '#00695C',
        secondary: '#FFD54F',
    },
    {
        name: 'Summit Roofing Co',
        category: 'Home',
        phone: '(555) 010-0126',
        location: '412 Main Ave, Springfield, TX 75003',
        website: 'summitroofing.example.com',
        primary: '#283593',
        secondary: '#FF7043',
    },
    null,
];

/** Colour pairs given to businesses found from a file name. */
const PALETTE: [string, string][] = [
    ['#0B5394', '#F1C232'],
    ['#6A1B9A', '#FFB300'],
    ['#00695C', '#FF7043'],
    ['#C62828', '#FDD835'],
    ['#283593', '#26C6DA'],
];

/** File name code: `<prefix>_<number><A|H><BusinessName>`, A for an advertiser, H for a host. */
const NAME_CODE: RegExp = /(?:^|_)\d+([AH])([A-Z][A-Za-z0-9&]*)/;

/** Files scanned so far, so the samples rotate across uploads. */
let scanCount = 0;

/**
 * Reduces a name or web address to letters and digits for matching.
 *
 * @param value - Name or address.
 * @returns The comparable form.
 */
function comparable(value: string | undefined): string {
    return String(value ?? '')
        .toLowerCase()
        .replace(/^https?:\/\//, '')
        .replace(/^www\./, '')
        .replace(/[^a-z0-9]/g, '');
}

/**
 * Builds a square logo with the business initials.
 *
 * @param name - Business name.
 * @param primary - Background colour.
 * @param secondary - Ring and text colour.
 * @returns An SVG data address.
 */
function logoOf(name: string, primary: string, secondary: string): string {
    const initials = name
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => word[0])
        .join('')
        .toUpperCase();
    const svg =
        `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">` +
        `<rect width="96" height="96" rx="20" fill="${primary}"/>` +
        `<circle cx="48" cy="48" r="30" fill="none" stroke="${secondary}" stroke-width="5"/>` +
        `<text x="48" y="58" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" ` +
        `font-size="28" font-weight="700" fill="${secondary}">${initials}</text></svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Splits a joined name such as `HinesInsuranceGroupLLC` into words.
 *
 * @param joined - Name from the file name code.
 * @returns The spaced name.
 */
function spaced(joined: string): string {
    return joined.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2');
}

/**
 * Builds an empty result for a file.
 *
 * @param fileName - File name.
 * @param source - Where the result came from.
 * @returns A result with nothing found.
 */
function emptyScan(fileName: string, source: ApiContentScan['source']): ApiContentScan {
    return {
        fileName,
        source,
        kind: 'none',
        businessName: '',
        category: '',
        phone: '',
        location: '',
        website: '',
        logoUrl: '',
        primaryColor: '',
        secondaryColor: '',
        matchedAdvertiserId: null,
        matchedAdvertiserName: null,
        matchedHostLocationId: null,
        matchedHostName: null,
    };
}

/**
 * Finds the dealer's advertiser with the same name or website.
 *
 * @param dealerId - Dealer.
 * @param name - Business name found.
 * @param website - Website found.
 * @returns The advertiser, or undefined.
 */
function matchAdvertiser(
    dealerId: string,
    name: string,
    website: string,
): ApiAdvertiser | undefined {
    return mockAdvertisersOfDealer(dealerId).find(
        (advertiser) =>
            comparable(advertiser.businessName) === comparable(name) ||
            (!!advertiser.website && comparable(advertiser.website) === comparable(website)),
    );
}

/**
 * Scans one file: the file name code first, then a sample reading of the content.
 *
 * @param body - Dealer, file name and address.
 * @returns What was found.
 */
function scanContent(body: ScanContentDto): ApiContentScan {
    const fileName = body.fileName ?? '';
    const base = fileName.replace(/\.[^.]+$/, '');
    const code = NAME_CODE.exec(base);

    if (code) {
        const name = spaced(code[2]);
        if (code[1] === 'H') {
            const host: ApiHostLocation | undefined = mockHostsOfDealer(body.dealerId).find(
                (item) => comparable(item.hostLocationName) === comparable(name),
            );
            return {
                ...emptyScan(fileName, 'fileName'),
                kind: 'host',
                businessName: name,
                matchedHostLocationId: host?.hostLocationId ?? null,
                matchedHostName: host?.hostLocationName ?? null,
            };
        }
        const hash = name.split('').reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 997, 0);
        const [primary, secondary] = PALETTE[hash % PALETTE.length];
        const website = `${comparable(name)}.example.com`;
        const advertiser = matchAdvertiser(body.dealerId, name, website);
        return {
            ...emptyScan(fileName, 'fileName'),
            kind: 'advertiser',
            businessName: name,
            phone: `(555) 010-${String(1000 + (hash % 9000)).slice(-4)}`,
            location: 'Springfield, TX',
            website,
            logoUrl: logoOf(name, primary, secondary),
            primaryColor: primary,
            secondaryColor: secondary,
            matchedAdvertiserId: advertiser?.advertiserId ?? null,
            matchedAdvertiserName: advertiser?.businessName ?? null,
        };
    }

    const sample = SAMPLES[scanCount++ % SAMPLES.length];
    if (!sample) return emptyScan(fileName, 'content');
    const advertiser = matchAdvertiser(body.dealerId, sample.name, sample.website);
    return {
        ...emptyScan(fileName, 'content'),
        kind: 'advertiser',
        businessName: sample.name,
        category: sample.category,
        phone: sample.phone,
        location: sample.location,
        website: sample.website,
        logoUrl: logoOf(sample.name, sample.primary, sample.secondary),
        primaryColor: sample.primary,
        secondaryColor: sample.secondary,
        matchedAdvertiserId: advertiser?.advertiserId ?? null,
        matchedAdvertiserName: advertiser?.businessName ?? null,
    };
}

/** AI Content Scan dummy route. */
export const CONTENT_SCAN_MOCK_ROUTES: MockRoute[] = [
    {
        method: 'POST',
        path: '/api/content-ownership/scan',
        latencyMs: SCAN_LATENCY_MS,
        handler: (req) => single(scanContent((req.body ?? {}) as ScanContentDto)),
    },
];
