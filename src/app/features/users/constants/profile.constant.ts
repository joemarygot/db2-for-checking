/**
 * Control names on the profile info form that toggle between
 * read-only and editable via the "Edit Profile" action.
 */
export const PROFILE_INFO_FIELD_NAMES = [
    'userType',
    'emailAddress',
    'firstName',
    'lastName',
    'contactNumber',
] as const;

/** Field configuration rendered in the profile info grid. */
export const PROFILE_FIELDS = [
    { label: 'User Type', controlName: 'userType', placeholder: 'User Type' },
    { label: 'Email Address', controlName: 'emailAddress', placeholder: 'Email Address' },
    { label: 'First Name', controlName: 'firstName', placeholder: 'First Name' },
    { label: 'Last Name', controlName: 'lastName', placeholder: 'Last Name' },
    { label: 'Contact Number', controlName: 'contactNumber', placeholder: 'Contact Number' },
] as const;

/**
 * Field configuration rendered in the change-password grid.
 *
 * @remarks
 * `nativeAutocomplete` uses the standard WHATWG tokens so password
 * managers can still assist: `'current-password'` for the existing
 * password, `'new-password'` for the new one and its retype (there is
 * no separate "confirm" token in the spec).
 */
export const PROFILE_PASSWORD_FIELDS = [
    {
        label: 'Current Password',
        controlName: 'currentPassword',
        placeholder: 'Current Password',
        nativeAutocomplete: 'current-password',
    },
    {
        label: 'New Password',
        controlName: 'newPassword',
        placeholder: 'New Password',
        nativeAutocomplete: 'new-password',
    },
    {
        label: 'Re-type Password',
        controlName: 'passwordConfirmation',
        placeholder: 'Re-type Password',
        nativeAutocomplete: 'new-password',
    },
] as const;
