/** Third Party Imports */
import { ButtonConfig } from '@ntv360/component-pantry';

/** Shared Imports */
import { AutocompleteConfig } from '@shared';

/** Local Imports */
import { FolderFormLabelsByMode, FolderFormModeLabels } from '../interfaces';

/** Assign Host field — single-select, searchable, under the dealer's own hosts. */
export const FOLDER_FORM_HOST_AUTOCOMPLETE: AutocompleteConfig = {
    placeholder: 'Ex. SM Mall',
    searchable: true,
    multiple: false,
};

/** Assign Advertiser field — single-select, searchable, under the dealer. */
export const FOLDER_FORM_ADVERTISER_AUTOCOMPLETE: AutocompleteConfig = {
    placeholder: 'Ex. Jollibee',
    searchable: true,
    multiple: false,
};

/** Shown in place of Assign Advertiser when the selected host has no advertisers. */
export const FOLDER_FORM_NO_ADVERTISER_MESSAGE: string = 'No Advertiser found for this dealer';

/** Options requested per host or advertiser autocomplete lookup */
export const FOLDER_FORM_OPTION_LIMIT: number = 25;

/** Page requested by the host autocomplete search */
export const FOLDER_FORM_OPTION_PAGE: number = 1;

/** Width the design gives both folder modals. */
export const FOLDER_FORM_MODAL_WIDTH: string = '500px';

/** Neutral fill for the cancel action, matching the confirmation modal's cancel. */
export const FOLDER_FORM_CANCEL_BUTTON: Partial<ButtonConfig> = {
    variant: 'primary',
    color: 'custom',
    customColor: '#e5e7eb',
    gradient: false,
};

/** Brand-gradient fill for the submit action. */
export const FOLDER_FORM_SUBMIT_BUTTON: Partial<ButtonConfig> = { variant: 'primary' };

/** Field labels and hint for the create and assign flows */
const ASSIGN_FIELD_LABELS: Pick<
    FolderFormModeLabels,
    'hostLabel' | 'advertiserLabel' | 'advertiserHint'
> = {
    hostLabel: 'Assign Host',
    advertiserLabel: 'Assign Advertiser',
    advertiserHint: 'Select a host to assign an advertiser',
};

/** Per-mode heading, supporting copy, submit label and field labels for the folder form modal. */
export const FOLDER_FORM_LABELS: FolderFormLabelsByMode = {
    create: {
        title: 'New Folder',
        subtitle: 'Create a folder to organize media assets.',
        submitText: 'Create',
        ...ASSIGN_FIELD_LABELS,
    },
    rename: {
        title: 'Rename Folder',
        subtitle: 'Enter a new name for this folder',
        submitText: 'Save Changes',
        ...ASSIGN_FIELD_LABELS,
    },
    reassign: {
        title: 'Reassign Folder',
        subtitle: 'Assign the folder to a different host or advertiser',
        submitText: 'Update',
        hostLabel: 'Reassign Host',
        advertiserLabel: 'Reassign Advertiser',
        advertiserHint: 'Select a host to reassign an advertiser',
    },
};

/** Copy for the reassign form when the folder has no full host + advertiser assignment yet. */
export const FOLDER_FORM_ASSIGN_LABELS: FolderFormModeLabels = {
    title: 'Assign Folder',
    subtitle: 'Assign the folder to a host and advertiser',
    submitText: 'Assign',
    ...ASSIGN_FIELD_LABELS,
};
