/** Angular Imports */
import { Validators } from '@angular/forms';

/** Local Imports */
import { ChannelFormField } from '@shared/interfaces';

export const CHANNEL_FORM_FIELDS: ChannelFormField[] = [
    {
        name: 'channelName',
        label: 'Channel Name',
        placeholder: 'e.g. Trivia Facts',
        type: 'text',
        validators: [Validators.required],
        inputType: 'text',
        maxLength: 80,
    },
    {
        name: 'description',
        label: 'Description',
        placeholder: 'e.g. A channel about trivia facts',
        type: 'text',
        validators: [Validators.required, Validators.maxLength(80)],
        inputType: 'text',
        maxLength: 80,
    },
    {
        name: 'genre',
        label: 'Genre',
        placeholder: 'e.g. Documentary',
        type: 'text',
        validators: [Validators.required],
        inputType: 'text',
    },
];
