/** Core Imports */
import {
    ApiAdReading,
    ApiAdReadingProfile,
    ApiAdReadingValue,
    ApiContentOwnership,
    ReadAdsDto,
    UpdateContentOwnershipDto,
} from '@core/services/media-ownership/media-ownership.interfaces';

/** Local Imports */
import { MockRequest, MockRoute } from './mock-backend.types';
import { single } from './mock-backend.util';
import { MOCK_HOST_IDS } from './people.mock';

/** Advertisers seeded media files belong to, with their ids in the advertisers mock. */
const ADVERTISERS: [string, string][] = [
    ['00000005-0000-4000-8000-000000000001', 'Rodeo Boots & Saddlery'],
    ['00000005-0000-4000-8000-000000000002', 'Cactus Jack Realty'],
    ['00000005-0000-4000-8000-000000000003', 'Lakefront Auto Group'],
    ['00000005-0000-4000-8000-000000000007', 'Summit Outdoor Co'],
];

/** Hosts seeded media files play at, by position in the hosts mock. */
const HOSTS: string[] = [
    'Barton Springs Taqueria',
    'Republic Square Coffee',
    'Hill Country Fitness',
];

/** Longhorn Fitness Club as its profile reads now. */
const LONGHORN: ApiAdReadingProfile = {
    advertiserId: '00000005-0000-4000-8000-000000000011',
    advertiserName: 'Longhorn Fitness Club',
    phone: '+1 (555) 0116-2592',
    email: 'hello@longhornfitness.example.com',
    website: 'longhornfitnessclub.example.com',
    address: '101 Fitness Way',
    location: 'Austin, TX',
    socialLinks: ['https://instagram.com/longhornfitness'],
};

/** Desert Sky Solar as its profile reads now. */
const DESERT_SKY: ApiAdReadingProfile = {
    advertiserId: '00000005-0000-4000-8000-000000000012',
    advertiserName: 'Desert Sky Solar',
    phone: '+1 (555) 0117-2629',
    email: 'hello@desertsky.example.com',
    website: 'desertskysolar.example.com',
    address: '220 Solar Ave',
    location: 'Phoenix, AZ',
    socialLinks: ['https://facebook.com/desertskysolar'],
};

/** Ownership saved during this session, by content id. */
const saved: Map<string, ApiContentOwnership> = new Map();

/**
 * Builds a read value.
 *
 * @param value - Value on the ad; empty when it is not there.
 * @param confidence - How sure the reader is.
 * @returns The value.
 */
function read(
    value: string,
    confidence: ApiAdReadingValue['confidence'] = 'High',
): ApiAdReadingValue {
    return { value, confidence: value ? confidence : 'Not found' };
}

/** Scripted readings of the sample files, by file name. */
const SAMPLE_READINGS: Record<string, ApiAdReading> = {
    'Summer_Membership_Promo.jpg': {
        fileName: 'Summer_Membership_Promo.jpg',
        result: 'match',
        businessName: read(LONGHORN.advertiserName),
        category: read('Fitness'),
        phone: read('+1 (555) 0116-9999'),
        email: read(LONGHORN.email),
        website: read(LONGHORN.website),
        address: read(LONGHORN.address, 'Medium'),
        location: read(LONGHORN.location, 'Medium'),
        socialLinks: [read('https://instagram.com/longhornfitness')],
        matchedAdvertiser: LONGHORN,
        duplicateOf: null,
    },
    'Rooftop_Savings_15s.mp4': {
        fileName: 'Rooftop_Savings_15s.mp4',
        result: 'new',
        businessName: read('Desert Sky Energy'),
        category: read('Home Services', 'Medium'),
        phone: read(DESERT_SKY.phone),
        email: read('hello@desertskyenergy.example.com', 'Medium'),
        website: read(''),
        address: read('220 Solar Ave', 'Medium'),
        location: read('Phoenix, AZ'),
        socialLinks: [read('https://facebook.com/desertskyenergy', 'Medium')],
        matchedAdvertiser: null,
        duplicateOf: DESERT_SKY,
    },
    'Riverside_Bakery_Opening.jpg': {
        fileName: 'Riverside_Bakery_Opening.jpg',
        result: 'new',
        businessName: read('Riverside Bakery'),
        category: read('Food'),
        phone: read('+1 (555) 0132-0321'),
        email: read('hello@riversidebakery.example.com'),
        website: read('riversidebakery.example.com', 'Medium'),
        address: read('400 Riverside Dr', 'Medium'),
        location: read('Round Rock, TX', 'Medium'),
        socialLinks: [
            read('https://instagram.com/riversidebakery'),
            read('https://tiktok.com/@riversidebakery', 'Medium'),
        ],
        matchedAdvertiser: null,
        duplicateOf: null,
    },
};

/**
 * Reads one file: sample files have scripted results, anything else has no business on it.
 *
 * @param fileName - File name.
 * @returns The reading.
 */
function readAd(fileName: string): ApiAdReading {
    return (
        SAMPLE_READINGS[fileName] ?? {
            fileName,
            result: 'none',
            businessName: read(''),
            category: read(''),
            phone: read(''),
            email: read(''),
            website: read(''),
            address: read(''),
            location: read(''),
            socialLinks: [],
            matchedAdvertiser: null,
            duplicateOf: null,
        }
    );
}

/**
 * Returns a file's owner: what was saved, else a fixed share for seeded files, else unassigned.
 *
 * @param contentId - Content id.
 * @returns The ownership record.
 */
function ownershipOf(contentId: string): ApiContentOwnership {
    const record = saved.get(contentId);
    if (record) return record;

    const seed = /^00000005-.*-0*([0-9a-f]+)$/.exec(contentId);
    const index = seed ? parseInt(seed[1], 16) - 1 : -1;
    const advertiser = index >= 0 && index % 3 === 0 ? ADVERTISERS[(index / 3) % 4] : null;
    const host = index >= 0 && index % 3 === 1 ? ((index - 1) / 3) % HOSTS.length : -1;

    return {
        contentId,
        advertiserId: advertiser?.[0] ?? null,
        advertiserName: advertiser?.[1] ?? null,
        hostLocationId: host >= 0 ? MOCK_HOST_IDS[host] : null,
        hostName: host >= 0 ? HOSTS[host] : null,
        isPlaying: index >= 0 && index % 4 !== 3,
    };
}

/**
 * Saves a new owner for a file.
 *
 * @param req - Request with the content id and the new owner.
 * @returns The saved record.
 */
function saveOwnership(req: MockRequest): ApiContentOwnership {
    const contentId = String(req.params['id']);
    const body = (req.body ?? {}) as UpdateContentOwnershipDto;
    const record: ApiContentOwnership = {
        contentId,
        advertiserId: body.advertiserId,
        advertiserName: body.advertiserName,
        hostLocationId: body.hostLocationId,
        hostName: body.hostName,
        isPlaying: body.playlistIds?.length ? true : ownershipOf(contentId).isPlaying,
    };
    saved.set(contentId, record);
    return record;
}

/** Mock routes of content ownership. */
export const MEDIA_OWNERSHIP_MOCK_ROUTES: MockRoute[] = [
    {
        method: 'GET',
        path: '/api/content-ownership',
        handler: (req) =>
            single((req.query.get('contentIds') ?? '').split(',').filter(Boolean).map(ownershipOf)),
    },
    {
        method: 'POST',
        path: '/api/content-ownership/read',
        handler: (req) => single(((req.body ?? {}) as ReadAdsDto).fileNames.map(readAd)),
    },
    {
        method: 'PUT',
        path: '/api/content-ownership/:id',
        handler: (req) => single(saveOwnership(req)),
    },
];
