/** Angular imports */
import { Component, computed, inject } from '@angular/core';

/** Core imports */
import { CreateUserStepsService } from '@core';

/** Local imports */
import {
    PREVIEW_DETAILS_LAYOUT,
    SUBMIT_NOTES,
    USER_ROLE_BADGE_COLORS,
} from '@features/users/constants';
import {
    AllKeys,
    CreateUserFlowDraft,
    PreviewFormField,
    SelectDealerStepSchema,
    UserRoles,
} from '@features/users/interfaces';

/** Component pantry imports */
import { Checkbox } from '@ntv360/component-pantry';

/** Local components */
import { AvatarUploaderComponent } from '@shared';
import { ToastService } from '@shared/components/toast/toast.service';
import { citySelectionKeyToApiCityName } from '@shared/utils';
import { TerritorySummaryComponent } from './components';

@Component({
    selector: 'app-preview-details',
    imports: [Checkbox, AvatarUploaderComponent, TerritorySummaryComponent],
    templateUrl: './preview-details.component.html',
    styleUrl: './preview-details.component.scss',
})
export class PreviewDetailsComponent {
    /**
     * Inject create user service to access the draft data
     */
    private createUserStepsService = inject(CreateUserStepsService);

    /** Image types the profile picture accepts, same as the Input Information step. */
    private static readonly ALLOWED_IMAGE_MIME_TYPES = new Set([
        'image/jpeg',
        'image/jpg',
        'image/png',
    ]);

    /** Shows feedback when an unsupported image is picked. */
    private toastService = inject(ToastService);

    /**
     * Layout constants
     */
    protected submitNotes = SUBMIT_NOTES;

    /**
     * Selected user role to be created
     */
    protected selectedUserType = this.createUserStepsService.selectedUserType;

    /**
     * Confirmation checkbox state
     */
    protected isConfirmationChecked = this.createUserStepsService.isConfirmationChecked;

    /**
     * Form fields layout based on selected user role
     */
    protected FORM_FIELDS =
        PREVIEW_DETAILS_LAYOUT[this.selectedUserType()?.id as keyof typeof PREVIEW_DETAILS_LAYOUT];

    /** Render model for preview rows to keep template logic concise. */
    public readonly previewFieldRows = computed(() => {
        const fields = this.FORM_FIELDS?.fields ?? [];
        const rows: { fields: PreviewFormField[]; fullWidth?: boolean }[] = [];

        for (const field of fields) {
            rows.push({ fields: [field], fullWidth: field.fullWidth });
        }

        return rows;
    });

    /** Background colour of the role tag, matching the role colours on the Users list. */
    protected roleTagColor = computed(
        () => USER_ROLE_BADGE_COLORS[this.selectedUserType()?.label ?? ''] ?? '',
    );

    /** Full name typed in Input Information. */
    protected profileName = computed(() => {
        const info = this.draftData()['input-information'] as
            { firstName?: string; lastName?: string } | undefined;
        return `${info?.firstName ?? ''} ${info?.lastName ?? ''}`.trim() || '—';
    });

    /** Email address typed in Input Information. */
    protected profileEmail = computed(() => {
        const info = this.draftData()['input-information'] as { emailAddress?: string } | undefined;
        return info?.emailAddress ?? '—';
    });

    /**
     * Access draft data from the service.
     */
    protected draftData = this.createUserStepsService.draft;

    /**
     * Local profile picture preview for cross-step display before final submit.
     */
    protected profilePicturePreview = this.createUserStepsService.profilePicturePreview;

    /** Picture shown on the profile card, or an empty string when none was chosen. */
    protected profilePictureUrl = computed<string>(
        () =>
            this.profilePicturePreview() ||
            ((this.draftData() as { profilePicture?: string } | null)?.profilePicture ?? ''),
    );

    /**
     * Access the selected dealers array IF present
     */
    protected selectedDealers = computed(() => {
        const draft = this.createUserStepsService.draft();
        return (
            (draft as Partial<SelectDealerStepSchema>)?.['select-dealer']?.['selectedDealers'] ?? []
        );
    });

    /**
     * @protected
     * @description Retrieves the field value from the draft data based on a given fieldname.
     * @param fieldName - Field name to get the value from
     * @param step - Step key where the field value is stored
     * @returns The value of the field
     */
    protected getFieldValue(
        fieldName: string,
        step: AllKeys<CreateUserFlowDraft[Exclude<UserRoles, 'none'>]>,
    ) {
        const draft = this.createUserStepsService.getDraft(
            this.selectedUserType()?.id as Exclude<UserRoles, 'none'>,
        );
        return (draft as any)[step][fieldName];
    }

    /**
     * @protected
     * @description Retrieves the display-safe value for a field. City keys are converted to their display name.
     * @param fieldName - Field name to get the value from
     * @param step - Step key where the field value is stored
     * @returns Display value for preview
     */
    protected getDisplayFieldValue(
        fieldName: string,
        step: AllKeys<CreateUserFlowDraft[Exclude<UserRoles, 'none'>]>,
    ): string {
        const fieldValue = this.getFieldValue(fieldName, step);
        const value = fieldValue === undefined || fieldValue === null ? '' : String(fieldValue);

        if (fieldName === 'city') {
            return citySelectionKeyToApiCityName(value);
        }

        return value;
    }

    /**
     * Stores a new profile picture picked from the preview card.
     *
     * @param file - The selected image file.
     */
    protected onImageChange(file: File): void {
        if (!PreviewDetailsComponent.ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
            this.onInvalidFileSelected();
            return;
        }

        this.createUserStepsService.setProfilePictureFile(file);
        const reader = new FileReader();
        reader.onload = (event) => {
            this.createUserStepsService.setProfilePicturePreview(event.target?.result as string);
        };
        reader.readAsDataURL(file);
    }

    /** Tells the user the picked file is not a supported image. */
    protected onInvalidFileSelected(): void {
        this.toastService.error('Please choose a JPG or PNG image.', 'Unsupported file');
    }

    /**
     * @protected
     * @description Navigates back to the input-information step.
     * @returns {void}
     */
    protected onGoToInputInformation(): void {
        this.createUserStepsService.goToStep('input-information');
    }
}
