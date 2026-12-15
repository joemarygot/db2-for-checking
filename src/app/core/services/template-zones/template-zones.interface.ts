/**
 * A positioned content zone belonging to a screen template, as returned by
 * the `/api/template-zones` endpoints.
 *
 * @remarks
 * Coordinates are expressed in the 1920×1080 screen space the pantry
 * `ntv-template` renderer scales from.
 */
export interface ApiTemplateZone {
    templateZoneId: string;
    /** Owning template id. */
    templateId: string;
    /** Zone display name, e.g. `Main`. */
    name: string;
    /** Zone description. */
    description: string | null;
    /** Left offset within the 1920×1080 space. */
    xPos: number;
    /** Top offset within the 1920×1080 space. */
    yPos: number;
    /** Zone height. */
    height: number;
    /** Zone width. */
    width: number;
    /** Zone background colour, e.g. `#000000`. */
    background: string | null;
    /** Stacking/display order (doubles as z-index). */
    order: number;
    /** Whether this is the template's main zone. */
    isMainZone: boolean;
    createdAt: string;
    createdBy: string;
    updatedAt: string | null;
    updatedBy: string | null;
    deletedAt: string | null;
    deletedBy: string | null;
}

/** Cache value union for {@link TemplateZonesService}.*/
export type TemplateZoneCacheType = ApiTemplateZone | ApiTemplateZone[];
