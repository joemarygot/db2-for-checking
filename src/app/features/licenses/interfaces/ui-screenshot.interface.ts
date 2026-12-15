/** One screenshot thumbnail in the Details tab's screenshot row. */
export interface UIScreenshot {
    /** Unique id, used to track the thumbnail in the row. */
    id: string;
    /** Image the thumbnail shows. */
    url: string;
    /** Capture time as shown under the thumbnail, or the empty-cell dash when it is unknown. */
    capturedAt: string;
}
