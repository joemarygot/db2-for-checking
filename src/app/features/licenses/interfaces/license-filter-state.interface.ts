/**
 * Combined state of all filters for the licenses stream in LicensesComponent.
 */
export interface LicenseFilterState {
    dateRange: { start: Date; end: Date } | null;
    timezoneId: number | null;
    checkboxState: Record<string, boolean>;
}
