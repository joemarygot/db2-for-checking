/**
 * Raw business category record as returned by the `/api/business-categories` endpoints.
 */
export interface ApiBusinessCategory {
    /** Unique category identifier (uuid). */
    categoryId: string;
    /** Machine-readable code, e.g. `dimsum_place`. */
    categoryCode: string;
    /** Human-readable display name. */
    categoryName: string;
    /** Parent category id for hierarchical categories; empty string (or null) for root. */
    parentCategoryId: string | null;
    /** Parent category display name; present only on child categories. */
    parentCategoryName?: string;
    /** Optional long-form description. */
    description: string | null;
    /** Free-form metadata bag (icon, tags, boost, etc.). */
    metadata: ApiBusinessCategoryMetadata | null;
    /** ISO timestamp the record was created. */
    createdAt: string;
    /** User id that created the record. */
    createdBy: string;
    /** ISO timestamp the record was last updated. */
    updatedAt: string | null;
    /** User id that last updated the record. */
    updatedBy: string | null;
}

/**
 * Free-form metadata bag attached to a business category.
 */
export interface ApiBusinessCategoryMetadata {
    /** Display icon filename, e.g. `dimsum.png`. */
    icon?: string;
    /** Arbitrary tag list. */
    tags?: string[];
    /** Ranking boost weight. */
    boost?: number;
    /** Forward-compatible escape hatch for unmodeled keys. */
    [key: string]: unknown;
}

/**
 * Cache value union for {@link BusinessCategoriesService}.
 */
export type BusinessCategoryCacheType = ApiBusinessCategory | ApiBusinessCategory[];
