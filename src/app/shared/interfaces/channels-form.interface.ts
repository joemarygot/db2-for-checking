/** Angular Imports */
import { ValidatorFn } from '@angular/forms';

/** Third-Party Imports */
import { InputType } from '@ntv360/component-pantry';

export interface ChannelFormField {
    name: string;
    label: string;
    type: string;
    placeholder: string;
    validators: ValidatorFn[];
    inputType: InputType;
    maxLength?: number;
}
