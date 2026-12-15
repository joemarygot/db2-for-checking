/**
 * Filter tree structure for the "Filter by" dropdown.
 */
export interface FilterNode {
    id: string;
    label: string;
    children?: FilterNode[];
    filterKey?: string;
    filterValue?: unknown;
    sortKey?: string;
    sortOrder?: 'asc' | 'desc';
    isRadio?: boolean;
}
