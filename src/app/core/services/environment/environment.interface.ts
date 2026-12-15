/**
 * Runtime environment configuration shape.
 *
 * Served by the SSR server at `/api/config` and fetched once on app startup
 * via `APP_INITIALIZER`. This replaces the old build-time `environment.ts`.
 */
export interface EnvironmentConfig {
    filestack: {
        apiKey: string;
    };
    s3: {
        region: string;
        bucketName: string;
    };
    wsUrl: string;
    googleMapsApiKey: string;
    /** API key for the TimezoneDB third-party service (position → timezone lookups). */
    timezoneKey: string;
    /** Public Channel 360 showcase site, opened from the channels page header. */
    showcaseUrl: string;
}
