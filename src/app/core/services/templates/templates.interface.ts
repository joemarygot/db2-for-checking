/**
 * Free-form metadata bag attached to a screen template.
 */
export interface ApiTemplateMetadata {
    /** Layout descriptor, e.g. `2x2`. */
    layout?: string;
    /** Visual theme name, e.g. `dark`. */
    theme?: string;
    /** Forward-compatible escape hatch for unmodeled keys. */
    [key: string]: unknown;
}

/**
 * A positioned content zone belonging to a screen template.
 *
 * @remarks
 * Coordinates are expressed in the 1920×1080 screen space the pantry
 * `ntv-template` renderer scales from.
 */
export interface ApiTemplateZone {
    /** Unique zone identifier (uuid). */
    templateZoneId: string;
    /** Owning template id. */
    templateId: string;
    /** Zone display name, e.g. `Main`. */
    name: string;
    /** Zone description. */
    description: string | null;
    /** Whether this is the template's main zone. */
    isMainZone: boolean;
    /** Left offset within the 1920×1080 space. */
    xPos: number;
    /** Top offset within the 1920×1080 space. */
    yPos: number;
    /** Zone width. */
    width: number;
    /** Zone height. */
    height: number;
    /** Zone background colour, e.g. `#4a6fa5`. */
    background: string | null;
    /** Stacking/display order (doubles as z-index). */
    order: number;
}

/** Zone fields sent when creating a template */
export interface CreateTemplateZoneDto {
    /** Zone display name */
    name: string;
    /** Whether this is the template's main zone */
    isMainZone: boolean;
    /** Left offset within the canvas */
    xPos: number;
    /** Top offset within the canvas */
    yPos: number;
    /** Zone width */
    width: number;
    /** Zone height */
    height: number;
    /** Zone background colour */
    background: string;
}

/** Payload for creating a template; zone order is the array position */
export interface CreateTemplateDto {
    /** Template name */
    name: string;
    /** Template description */
    description: string;
    /** JSON-encoded metadata bag (canvas size, background colour, background-zone flag) */
    metadata: string;
    /** Zones the template defines */
    zones: CreateTemplateZoneDto[];
}

/**
 * Cache value union for {@link TemplatesService}.
 */
export type TemplateCacheType = ApiTemplate | ApiTemplate[];

/**
 * Raw screen-template record as returned by the `/api/templates` endpoints.
 */
export interface ApiTemplate {
    /** Unique template identifier (uuid). */
    templateId: string;
    /** Human-readable template name, e.g. `NCT Standard Template`. */
    name: string;
    /** Short summary of the layout shown on template cards, or null when none was written. */
    description: string | null;
    /** Free-form metadata bag (layout, theme, etc.), as an object or a JSON string. */
    metadata: ApiTemplateMetadata | string | null;
    /** Positioned zones the template defines. */
    zones: ApiTemplateZone[];
    /** ISO timestamp the record was created. */
    createdAt: string;
    /** User id that created the record. */
    createdBy: string;
    /** ISO timestamp the record was last updated. */
    updatedAt: string | null;
    /** User id that last updated the record. */
    updatedBy: string | null;
    /** ISO timestamp the record was soft-deleted, or null. */
    deletedAt: string | null;
    /** User id that deleted the record, or null. */
    deletedBy: string | null;
    /** Number of screens using the template; sent by the list endpoint. */
    screenCount?: number;
}
