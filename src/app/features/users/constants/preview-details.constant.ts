import { PreviewDetailsSection, PreviewFormField, UserRoles } from '../interfaces';

/**
 * Ready to submit list of notes constant
 */
export const SUBMIT_NOTES: { heading: string; notes: string[] } = {
    heading:
        'Please confirm that all the information is accurate and up-to-date. If you need to make changes click the “Edit” button in each section to update the information.',
    notes: [
        'You can update account details anytime after creation',
        'The account will be activated immediately upon submission',
        'They will receive an email to verify their account',
    ],
};

/**
 * Form field constants. Default - used by other user roles that requires the same data structure
 */
export const PREVIEW_FORM_FIELDS: PreviewFormField[] = [
    {
        label: 'First Name',
        placeholder: 'Placeholder',
        fieldName: 'firstName',
    },
    {
        label: 'Last Name',
        placeholder: 'Placeholder',
        fieldName: 'lastName',
    },
    {
        label: 'Email Address',
        placeholder: 'Placeholder',
        fieldName: 'emailAddress',
    },
    {
        label: 'Contact Number',
        placeholder: 'Placeholder',
        fieldName: 'contactNumber',
    },
];

/** Dealer preview fields, in the order the design lists them. */
export const DEALER_PREVIEW_FIELDS: PreviewFormField[] = [
    { label: 'First Name', placeholder: 'Placeholder', fieldName: 'firstName' },
    { label: 'Last Name', placeholder: 'Placeholder', fieldName: 'lastName' },
    { label: 'Email Address', placeholder: 'Placeholder', fieldName: 'emailAddress' },
    { label: 'Contact Number', placeholder: 'Placeholder', fieldName: 'contactPersonPhone' },
    { label: 'Dealer ID', placeholder: 'Placeholder', fieldName: 'dealerId' },
    { label: 'Dealer Alias', placeholder: 'Placeholder', fieldName: 'dealerAlias' },
    { label: 'Business Name', placeholder: 'Placeholder', fieldName: 'businessName' },
    { label: 'City', placeholder: 'Placeholder', fieldName: 'city' },
    { label: 'State', placeholder: 'Placeholder', fieldName: 'state' },
    { label: 'Region', placeholder: 'Placeholder', fieldName: 'region' },
];

/**
 * Layout constant for the preview details page based on selected user role
 */
export const PREVIEW_DETAILS_LAYOUT: Partial<
    Record<Exclude<UserRoles, 'none'>, PreviewDetailsSection>
> = {
    subDealer: {
        fields: PREVIEW_FORM_FIELDS,
        extra: [
            {
                label: 'Dealer(s) associated with this account',
                placeholder: 'Selected Dealers',
                extraClasses: 'flex items-center gap-2 flex-wrap',
                fieldName: 'selectedDealers',
            },
        ],
    },
    dealer: {
        fields: DEALER_PREVIEW_FIELDS,
    },
    guest: {
        fields: PREVIEW_FORM_FIELDS,
    },
    advertiser: {
        fields: PREVIEW_FORM_FIELDS,
    },
    dealerAdmin: {
        fields: PREVIEW_FORM_FIELDS,
        extra: [
            {
                label: 'Dealer(s) associated with this account',
                placeholder: 'Selected Dealers',
                extraClasses: 'flex items-center gap-2 flex-wrap',
                fieldName: 'selectedDealers',
            },
        ],
    },
    techOfficer: {
        fields: PREVIEW_FORM_FIELDS,
    },
    superAdmin: {
        fields: PREVIEW_FORM_FIELDS,
    },
};
