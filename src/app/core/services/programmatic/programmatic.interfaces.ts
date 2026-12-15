/** Release stage of a programmatic vendor. */
export type VendorStatus = 'Staging' | 'Development' | 'Production';

/** One custom key and value sent with a vendor. */
export interface VendorKeyValue {
    /** Key, unique within the vendor. */
    key: string;
    /** Value. */
    value: string;
}

/** Body of `POST /api/programmatic/vendors` and `PUT /api/programmatic/vendors/:id`. */
export interface SaveVendorDto {
    /** Vendor name. */
    name: string;
    /** Unique vendor key. */
    vendorKey: string;
    /** What the vendor is used for. */
    description: string;
    /** API address. */
    apiUrl: string;
    /** Custom key and value pairs; not for secrets. */
    keyValues: VendorKeyValue[];
}

/** An ad source from `/api/programmatic/vendors`. */
export interface ApiVendor extends SaveVendorDto {
    /** Vendor id. */
    vendorId: string;
    /** Release stage. */
    status: VendorStatus;
    /** Whether players may request ads from the vendor. */
    isActive: boolean;
    /** ISO-8601 creation time. */
    createdAt: string;
}

/** Body of `PATCH /api/programmatic/vendors/:vendorId`. */
export interface SetVendorActiveDto {
    /** New state. */
    isActive: boolean;
}

/** Body of `POST /api/programmatic/vendors/delete`. */
export interface DeleteVendorsDto {
    /** Vendors to delete. */
    vendorIds: string[];
}

/** Reply of `POST /api/programmatic/vendors/delete`. */
export interface DeleteVendorsResult {
    /** Number of vendors deleted. */
    deleted: number;
}
