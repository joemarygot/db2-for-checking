/** Core Imports */
import { ApiAdvertiser } from '@core/services/advertisers/advertisers.interface';

/** Local Imports */
import {
    advertiserSuggestions,
    externalLinkHref,
    socialPlatformInitials,
    socialPlatformName,
    toAdvertiserRow,
} from './dealer-advertisers.util';

/** Complete online-presence sample. */
const COMPLETE_ADVERTISER: ApiAdvertiser = {
    advertiserId: 'advertiser-1',
    clientInformationId: 'client-1',
    businessName: 'Sample Bakery',
    ownerId: 'dealer-1',
    address: '100 Sample Street',
    contentCount: 2,
    activeContentCount: 2,
    lastContentUpdatedAt: '2026-11-20T00:00:00.000Z',
    website: 'sample.example.com',
    socialLinks: ['social.example.com/sample'],
};

describe('dealer advertiser suggestions', () => {
    it('lists each missing online-presence detail separately', () => {
        const advertiser: ApiAdvertiser = {
            ...COMPLETE_ADVERTISER,
            website: '',
            socialLinks: [],
        };

        expect(advertiserSuggestions(advertiser)).toEqual([
            { key: 'website', label: 'Missing website' },
            { key: 'social', label: 'Missing social media' },
        ]);
        expect(toAdvertiserRow(advertiser).suggestionLabels).toBe(
            'Missing website, Missing social media',
        );
    });

    it('does not treat an ending deal as an ad-derived suggestion', () => {
        const advertiser: ApiAdvertiser = {
            ...COMPLETE_ADVERTISER,
            dealEndDate: new Date(Date.now() + 3 * 86_400_000).toISOString(),
        };

        expect(advertiserSuggestions(advertiser)).toEqual([]);
        expect(toAdvertiserRow(advertiser).suggestionLabels).toBe('—');
    });

    it('lists missing address and no active content separately', () => {
        const advertiser: ApiAdvertiser = {
            ...COMPLETE_ADVERTISER,
            address: '',
            activeContentCount: 0,
        };

        expect(advertiserSuggestions(advertiser)).toEqual([
            { key: 'address', label: 'Missing address' },
            { key: 'content', label: 'No active content' },
        ]);
    });

    it('suggests refreshing active content after 90 days', () => {
        const advertiser: ApiAdvertiser = {
            ...COMPLETE_ADVERTISER,
            lastContentUpdatedAt: '2026-08-01T00:00:00.000Z',
        };

        expect(advertiserSuggestions(advertiser)).toContainEqual({
            key: 'stale',
            label: 'Content may be stale',
        });
    });
});

describe('advertiser social links', () => {
    it('recognizes common platforms and adds a missing protocol', () => {
        expect(socialPlatformName('instagram.com/sample')).toBe('Instagram');
        expect(socialPlatformInitials('https://linkedin.com/company/sample')).toBe('in');
        expect(externalLinkHref('instagram.com/sample')).toBe('https://instagram.com/sample');
        expect(externalLinkHref('https://facebook.com/sample')).toBe('https://facebook.com/sample');
    });
});
