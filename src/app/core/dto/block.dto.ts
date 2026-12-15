/** Body of `PATCH /api/blocks/{id}`. Every field is optional; an omitted one is left as it is. */
export interface UpdateBlockDto {
    /** New name of the block */
    blockName?: string;
    /** Dealer the block belongs to */
    dealerId?: string;
    /** Freeform data stored on the block, eg. its `description` */
    metadata?: Record<string, unknown>;
}
