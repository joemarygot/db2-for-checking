import { ValidatorFn } from '@angular/forms';

export interface FormField {
    name: string;
    label: string;
    placeholder: string;
    type:
        | 'text'
        | 'number'
        | 'email'
        | 'password'
        | 'tel'
        | 'url'
        | 'date'
        | 'datetime-local'
        | 'month'
        | 'week'
        | 'time'
        | 'color'
        | 'file'
        | 'range'
        | 'search'
        | 'autocomplete';
    validators?: ValidatorFn[];
    errors?: Record<string, string>;
    gridSpan?: 'half' | 'quarter';
    /** Starts disabled on the reactive control (display-only fields). */
    disabled?: boolean;
}
