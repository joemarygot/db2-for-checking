export interface ExternalFilterChip {
    label: string;
    groupLabel?: string;
    onRemove: () => void;
}

/**
 * Interface for table toolbar buttons.
 */
export interface TableToolbarButton {
    buttonName: string;
    icon: string;
    iconSize?: { width: number; height: number };
    variant?:
        | 'primary'
        | 'secondary'
        | 'success'
        | 'warning'
        | 'danger'
        | 'outline'
        | 'accent'
        | 'description'
        | 'info'
        | 'ghost'
        | 'outline-to-fill';
    color?: 'blue' | 'green' | 'red' | 'yellow' | 'purple' | 'gray' | 'indigo' | 'pink' | 'custom';
    customColor?: string;
    textColor?: string;
    disabled?: boolean;
    disabledTooltip?: string;
}
