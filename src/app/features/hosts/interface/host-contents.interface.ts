/** Media-type filter of the host Contents gallery */
export type HostContentMediaFilter = 'all' | 'image' | 'video';

/** Option in the host Contents Filter by dropdown */
export interface HostContentMediaFilterOption {
    /** Option label */
    label: string;
    /** Filter value applied on select */
    value: HostContentMediaFilter;
}
