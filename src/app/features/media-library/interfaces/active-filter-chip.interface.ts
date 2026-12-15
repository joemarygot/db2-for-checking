/** An active filter shown as a removable chip under the sort controls. */
export interface ActiveFilterChip {
    /** Stable identity of the chip, used to track it in the list */
    key: string;

    /** Filter group the chip belongs to, e.g. `Media Type` */
    groupLabel: string;

    /** Value of the filter, e.g. `Videos` */
    label: string;

    /** Clears this filter */
    onRemove: () => void;
}
