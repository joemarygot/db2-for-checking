/**
 * Interface for the preview form field
 */
export interface PreviewFormField {
    /**
     * Field name used to access the value from the draft data
     */
    fieldName: string;

    /** Display label for the field */
    label: string;

    /** Placeholder text shown inside the input */
    placeholder: string;

    /** Whether the field spans the full width of the container */
    fullWidth?: boolean;

    /**
     * Additional Tailwind CSS classes applied to the field.
     * @remarks Only applicable to `extra` fields in `PreviewDetailsSection`.
     */
    extraClasses?: string;
}

/**
 * Interface for the preview details section
 *
 * @property {PreviewFormField[]} fields - Array of preview form fields
 * @property {PreviewFormField[]} extra - Array of extra preview form fields
 */
export interface PreviewDetailsSection {
    fields?: PreviewFormField[];
    extra?: PreviewFormField[];
}
