/** Core Imports */
import {
    ApiVendor,
    DeleteVendorsDto,
    DeleteVendorsResult,
    SaveVendorDto,
    SetVendorActiveDto,
    VendorStatus,
} from '@core/services/programmatic/programmatic.interfaces';

/** Local Imports */
import { MockRoute } from './mock-backend.types';
import { list, makeId, single } from './mock-backend.util';

/** Made-up vendor names. */
const NAMES: string[] = [
    'Retail Reach',
    'Skyline Ad Network',
    'Place Market',
    'Hive Signage',
    'Broadway Reach',
    'Vector Media',
    'Talon Street',
    'Quick Ads Market',
    'Ocean DOOH',
    'Transit Spot',
    'Venue Exchange',
    'Metro Impressions',
    'Corner Screen Co',
    'Summit Ad Source',
];

/** Release stages, applied in order. */
const STATUSES: VendorStatus[] = ['Staging', 'Production', 'Development'];

/** In-memory vendors; changes reset on reload. */
let vendors: ApiVendor[] = NAMES.map((name, index) => {
    const slug = name.toLowerCase().replace(/\s+/g, '-');
    return {
        vendorId: `vendor-${index + 1}`,
        name,
        vendorKey: name.charAt(0).toLowerCase() + name.slice(1).replace(/\s+/g, ''),
        description: `Programmatic ads from ${name}`,
        apiUrl: `https://api.${slug}.example.com/v1`,
        keyValues: [],
        status: STATUSES[index % STATUSES.length],
        isActive: index !== 6 && index !== 9,
        createdAt: new Date(Date.now() - index * 5 * 86_400_000).toISOString(),
    };
});

/** Mock routes of the programmatic endpoints. */
export const PROGRAMMATIC_MOCK_ROUTES: MockRoute[] = [
    {
        method: 'GET',
        path: '/api/programmatic/vendors',
        handler: () => list(vendors.map((vendor) => ({ ...vendor }))),
    },
    {
        method: 'POST',
        path: '/api/programmatic/vendors/delete',
        handler: ({ body }) => {
            const ids = (body as DeleteVendorsDto).vendorIds;
            vendors = vendors.filter((vendor) => !ids.includes(vendor.vendorId));
            return single<DeleteVendorsResult>({ deleted: ids.length });
        },
    },
    {
        method: 'POST',
        path: '/api/programmatic/vendors',
        handler: ({ body }) => {
            const vendor: ApiVendor = {
                ...(body as SaveVendorDto),
                vendorId: makeId(),
                status: 'Development',
                isActive: true,
                createdAt: new Date().toISOString(),
            };
            vendors = [vendor, ...vendors];
            return single(vendor);
        },
    },
    {
        method: 'PUT',
        path: '/api/programmatic/vendors/:id',
        handler: ({ params, body }) => {
            vendors = vendors.map((vendor) =>
                vendor.vendorId === params['id']
                    ? { ...vendor, ...(body as SaveVendorDto) }
                    : vendor,
            );
            return single(vendors.find((vendor) => vendor.vendorId === params['id']));
        },
    },
    {
        method: 'PATCH',
        path: '/api/programmatic/vendors/:id',
        handler: ({ params, body }) => {
            vendors = vendors.map((vendor) =>
                vendor.vendorId === params['id']
                    ? { ...vendor, isActive: (body as SetVendorActiveDto).isActive }
                    : vendor,
            );
            return single(vendors.find((vendor) => vendor.vendorId === params['id']));
        },
    },
];
