/** A single day's opening/closing time (24-hour `HH:mm`) from the Places result. */
export interface ApiSerpDayHours {
    /** Opening time as `HH:mm` (24-hour). */
    open: string;
    /** Closing time as `HH:mm` (24-hour); `00:00` means midnight. */
    close: string;
}

/** Raw business result returned by `/api/serpapi/searchbusiness`. */
export interface ApiSerpBusiness {
    placeId: string;
    title: string;
    /** Google place categories, e.g. `['Chicken restaurant', 'Fast food restaurant']`. */
    types: string[];
    address: string;
    thumbnail: string;
    latitude: number;
    longitude: number;
    reviews: number;
    rating: number;
    /** Per-day operating hours, keyed by lowercase day name (`monday`, …). */
    operatingHours?: Record<string, ApiSerpDayHours>;
    /** Human-readable weekly hours, e.g. `'Monday: 9:00 AM – 9:00 PM'`. */
    weekdayText?: string[];
}

/** `data` payload of `/api/serpapi/searchbusiness` (wrapped in `ApiSingleResponse`). */
export interface ApiSearchBusinessResponse {
    google_search: ApiSerpBusiness[];
}
