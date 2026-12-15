/** Angular imports */
import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';

/** Component imports */
import { Button, Card, Input as NtvInput, ToggleButton } from '@ntv360/component-pantry';

/** Local imports */
import {
    PROFILE_FIELDS,
    PROFILE_INFO_FIELD_NAMES,
    PROFILE_PASSWORD_FIELDS,
} from '@features/users/constants';
import { SVG_ICONS } from '@shared/constants';
import { ICONS_SPRITE_PATH } from '@shared/interfaces/global.enum';

interface ProfileUser {
    emailAddress: string;
    firstName: string;
    lastName: string;
    contactNumber: string;
    roleCode: string;
}

@Component({
    selector: 'app-profile-tab',
    standalone: true,
    imports: [CommonModule, ReactiveFormsModule, Card, NtvInput, Button, ToggleButton],
    templateUrl: './profile-tab.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './profile-tab.component.scss',
})
export class ProfileTabComponent {
    /** Form builder used for profile tab reactive form */
    private readonly fb = inject(FormBuilder);

    /** Current user data for profile form patching */
    public readonly user = input<ProfileUser | null>(null);

    /** Icon registry used in profile tab template */
    protected readonly icons = SVG_ICONS;
    /** Sprite file path for profile tab icons */
    protected readonly spritePath = ICONS_SPRITE_PATH;
    /** Whether profile info form controls are editable */
    protected readonly isEditProfileEnabled = signal(false);
    /** Field configuration rendered in the profile info grid */
    protected readonly profileFields = PROFILE_FIELDS;
    /** Field configuration rendered in the change-password grid */
    protected readonly passwordFields = PROFILE_PASSWORD_FIELDS;
    /** Profile info fields that are editable via Edit Profile action */
    private readonly profileInfoFields = PROFILE_INFO_FIELD_NAMES;

    /** Reactive profile tab form */
    protected readonly profileForm = this.fb.group({
        userType: [''],
        emailAddress: [''],
        firstName: [''],
        lastName: [''],
        contactNumber: [''],
        currentPassword: [''],
        newPassword: [''],
        passwordConfirmation: [''],
    });

    constructor() {
        // Patches incoming user data and resets profile controls to read-only.
        effect(() => {
            const user = this.user();
            if (!user) return;

            this.profileForm.patchValue({
                userType: user.roleCode,
                emailAddress: user.emailAddress,
                firstName: user.firstName,
                lastName: user.lastName,
                contactNumber: user.contactNumber,
            });

            this.setProfileFieldsEditable(false);
        });
    }

    /**
     * @protected
     * @description Enables profile editing mode and form controls
     * @returns void
     */
    protected onEditProfileClick(): void {
        this.setProfileFieldsEditable(true);
        this.isEditProfileEnabled.set(true);
    }

    /**
     * @private
     * @description Enables or disables profile info controls based on edit mode
     * @param isEditable - Whether profile controls are editable
     * @returns void
     */
    private setProfileFieldsEditable(isEditable: boolean): void {
        this.profileInfoFields.forEach((fieldName) => {
            const control = this.profileForm.get(fieldName);
            if (!control) return;

            if (isEditable) {
                control.enable({ emitEvent: false });
                return;
            }

            control.disable({ emitEvent: false });
        });
    }
}
