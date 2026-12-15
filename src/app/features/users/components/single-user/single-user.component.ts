/** Angular Imports */
import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, OnDestroy, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, EMPTY, finalize, from, map, switchMap } from 'rxjs';

/** Third Party Imports */
import { Button, Card, Input, Modal, Skeleton, Tabs, ToggleButton } from '@ntv360/component-pantry';

/** Core Imports */
import { ApiUser, ApiUserSessions, FilestackUploadService, UsersService } from '@core';
import { UpdateUserDto } from '@core/dto';

/** Shared Imports */
import { ConfirmationModalComponent } from '@shared/components/modals/confirmation-modal/confirmation-modal.component';
import { ToastService } from '@shared/components/toast/toast.service';
import { SVG_ICONS } from '@shared/constants';
import { withLoading } from '@shared/utils';
import { MainLayoutStore } from '../../../../layout/main-layout/main-layout.store';

/** Local Imports */
import {
    USER_ROLE_BADGE_COLORS,
    USER_STATUS_BADGE_BACKGROUNDS,
    USER_STATUS_BADGE_COLORS,
} from '../../constants';
import {
    extractCreatedByUserId,
    formatCreatedByResolvedName,
    getCreatedByDisplayLabel,
} from '../../users.utils';
import {
    SINGLE_USER_AVATAR_MIME_TYPES,
    SINGLE_USER_CONTACT_MAX_LENGTH,
    SINGLE_USER_DEALER_ADMIN_TABS,
    SINGLE_USER_ICONS_SPRITE_PATH,
    SINGLE_USER_TABS,
} from './single-user.constants';
import {
    SingleUserBasicInfoForm,
    SingleUserDialog,
    SingleUserTab,
    SingleUserTabKey,
} from './single-user.interfaces';
import { ActivityComponent } from './tabs/activity/activity.component';
import { DealersComponent } from './tabs/dealers/dealers.component';

@Component({
    selector: 'app-single-user',
    imports: [
        ActivityComponent,
        DealersComponent,
        Button,
        Card,
        ConfirmationModalComponent,
        DatePipe,
        FormsModule,
        Input,
        Modal,
        Skeleton,
        Tabs,
        ToggleButton,
    ],
    templateUrl: './single-user.component.html',
    styleUrl: './single-user.component.scss',
})
export class SingleUserComponent implements OnDestroy {
    /** Activated route for reading the `id` param. */
    private readonly route = inject(ActivatedRoute);

    /** Router used to leave the page. */
    private readonly router = inject(Router);

    /** Tears down subscriptions when the component is destroyed. */
    private readonly destroyRef = inject(DestroyRef);

    /** Users API. */
    private readonly userService = inject(UsersService);

    /** Shows confirmation toasts. */
    private readonly toastService = inject(ToastService);

    /** Uploads the new profile photo. */
    private readonly filestackService = inject(FilestackUploadService);

    /** User id from the route. */
    private readonly userId = toSignal(this.route.paramMap.pipe(map((params) => params.get('id'))));

    /** SVG sprite symbol keys for the template. */
    protected readonly icons = SVG_ICONS;

    /** Sprite asset URL. */
    protected readonly spritePath = SINGLE_USER_ICONS_SPRITE_PATH;

    /** Longest contact number, in digits. */
    protected readonly contactMaxLength = SINGLE_USER_CONTACT_MAX_LENGTH;

    /** Index of the open tab. */
    protected readonly activeTab = signal<number>(0);

    /** The user being viewed. */
    protected readonly user = signal<ApiUser | null>(null);

    /** Tabs shown under the header card; a Dealer Admin also gets Dealers. */
    protected readonly tabs = computed<SingleUserTab[]>(() =>
        this.roleName() === 'Dealer Admin' ? SINGLE_USER_DEALER_ADMIN_TABS : SINGLE_USER_TABS,
    );

    /** Content of the open tab. */
    protected readonly activeTabKey = computed<SingleUserTabKey>(
        () => this.tabs()[this.activeTab()]?.key ?? 'profile',
    );

    /** Devices the user is signed in on. */
    protected readonly sessions = signal<ApiUserSessions | null>(null);

    /** Name of whoever created the account. */
    protected readonly createdByName = signal<string>('—');

    /** True while the user is loading. */
    protected readonly isLoadingUser = signal<boolean>(false);

    /** Local preview of a photo that is being uploaded. */
    protected readonly avatarPreview = signal<string | null>(null);

    /** True while a new profile photo uploads and saves. */
    protected readonly isUploadingAvatar = signal<boolean>(false);

    /** True when no user matches the id in the URL. */
    protected readonly isNotFound = signal<boolean>(false);

    /** True while a save, disable, email or sign-out request is running. */
    protected readonly isBusy = signal<boolean>(false);

    /** True while the Basic Information card is being edited. */
    protected readonly isEditing = signal<boolean>(false);

    /** Values typed into the Basic Information card. */
    protected readonly draft = signal<SingleUserBasicInfoForm>({
        firstName: '',
        middleName: '',
        lastName: '',
        contactNumber: '',
    });

    /** Address typed into the Change Email dialog. */
    protected readonly newEmail = signal<string>('');

    /** Dialog currently open. */
    protected readonly dialog = signal<SingleUserDialog>(null);

    /** Full name of the user. */
    protected readonly fullName = computed(() => {
        const user = this.user();
        return user ? `${user.firstName} ${user.lastName}`.trim() : '';
    });

    /** Role of the user, such as `Dealer Admin`. */
    protected readonly roleName = computed(
        () => this.user()?.userClientAssignments?.[0]?.roleName ?? '—',
    );

    /** Fill colour of the role tag. */
    protected readonly roleColor = computed(() => USER_ROLE_BADGE_COLORS[this.roleName()] ?? '');

    /** Business name for dealers, otherwise null. */
    protected readonly businessName = computed(() => {
        const user = this.user();
        return this.roleName() === 'Dealer' ? (user?.clientInformation?.businessName ?? '—') : null;
    });

    /** True when sign in is blocked. */
    protected readonly isDisabled = computed(() => this.user()?.disabled === true);

    /** True when the email address is confirmed. */
    protected readonly isVerified = computed(() => this.user()?.emailVerified === true);

    /** Verified or Unverified label. */
    protected readonly verifiedLabel = computed(() =>
        this.isVerified() ? 'Verified' : 'Unverified',
    );

    /** Text colour of the verified chip. */
    protected readonly verifiedColor = computed(
        () => USER_STATUS_BADGE_COLORS[this.verifiedLabel()],
    );

    /** Background colour of the verified chip. */
    protected readonly verifiedBackground = computed(
        () => USER_STATUS_BADGE_BACKGROUNDS[this.verifiedLabel()],
    );

    /** How long ago the user last signed in, such as `5 minutes ago`. */
    protected readonly lastActive = computed(() => this.formatRelative(this.user()?.lastLoginAt));

    /** Line under Active Session. */
    protected readonly sessionSummary = computed(() => {
        const sessions = this.sessions();
        if (!sessions || sessions.deviceCount === 0) return 'Not signed in on any device';
        const devices = `${sessions.deviceCount} ${sessions.deviceCount === 1 ? 'device' : 'devices'}`;
        return sessions.lastLocation
            ? `${devices} signed in · last from ${sessions.lastLocation}`
            : `${devices} signed in`;
    });

    /** True when at least one device is signed in. */
    protected readonly hasSessions = computed(() => (this.sessions()?.deviceCount ?? 0) > 0);

    /** True when Basic Information can be saved. */
    protected readonly canSave = computed(
        () => !!this.draft().firstName.trim() && !!this.draft().lastName.trim() && !this.isBusy(),
    );

    /** True when the Change Email dialog has a usable address. */
    protected readonly canSendEmail = computed(() =>
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.newEmail().trim()),
    );

    /** Title of the confirmation dialog. */
    protected readonly dialogTitle = computed(() => {
        switch (this.dialog()) {
            case 'disable':
                return 'Disable Account';
            case 'enable':
                return 'Enable Account';
            case 'sign-out':
                return 'Sign Out User';
            default:
                return '';
        }
    });

    /** Message of the confirmation dialog. */
    protected readonly dialogMessage = computed(() => {
        const name = this.fullName();
        switch (this.dialog()) {
            case 'disable':
                return `Disable “${name}”? They will no longer be able to sign in until the account is enabled again.`;
            case 'enable':
                return `Enable “${name}”? They will be able to sign in again.`;
            case 'sign-out':
                return `Sign “${name}” out of every device? They will need to sign in again.`;
            default:
                return '';
        }
    });

    /** Label of the confirmation dialog's main button. */
    protected readonly dialogConfirmText = computed(() => {
        switch (this.dialog()) {
            case 'disable':
                return 'Disable';
            case 'enable':
                return 'Enable';
            case 'sign-out':
                return 'Sign out';
            default:
                return 'Confirm';
        }
    });

    constructor() {
        effect(() => {
            const user = this.user();
            if (user) MainLayoutStore.setBreadcrumb(this.fullName());
        });

        effect(() => {
            const id = this.userId();
            if (!id) return;
            this.loadUser(id);
            this.loadSessions(id);
        });
    }

    public ngOnDestroy(): void {
        MainLayoutStore.clearBreadcrumb();
    }

    /**
     * Opens a tab.
     *
     * @param index - Index of the tab to open.
     */
    protected onTabChange(index: number): void {
        this.activeTab.set(index);
    }

    /** Starts editing Basic Information. */
    protected onEdit(): void {
        this.resetDraft();
        this.isEditing.set(true);
    }

    /** Stops editing and throws away the typed values. */
    protected onCancelEdit(): void {
        this.resetDraft();
        this.isEditing.set(false);
    }

    /**
     * Updates one field of the Basic Information draft.
     *
     * @param field - Field to change.
     * @param value - New value.
     */
    protected onDraftChange(field: keyof SingleUserBasicInfoForm, value: string | null): void {
        const next = field === 'contactNumber' ? (value ?? '').replace(/\D/g, '') : (value ?? '');
        this.draft.update((draft) => ({
            ...draft,
            [field]: next.slice(0, field === 'contactNumber' ? this.contactMaxLength : 120),
        }));
    }

    /**
     * Uploads the picked photo and saves it as the user's profile picture.
     *
     * @param event - Change event from the hidden file input.
     */
    protected onAvatarSelected(event: Event): void {
        const input = event.target as HTMLInputElement;
        const file = input.files?.[0];
        input.value = '';
        const id = this.userId();
        if (!file || !id) return;
        if (!SINGLE_USER_AVATAR_MIME_TYPES.includes(file.type)) {
            this.toastService.error('Choose a JPG or PNG image');
            return;
        }
        const previewUrl = URL.createObjectURL(file);
        this.avatarPreview.set(previewUrl);
        this.isUploadingAvatar.set(true);
        from(this.filestackService.uploadFile(file))
            .pipe(
                switchMap(({ cdnUrl }) =>
                    this.userService.update(id, { profilePicture: cdnUrl }).pipe(map(() => cdnUrl)),
                ),
                finalize(() => {
                    this.isUploadingAvatar.set(false);
                    this.avatarPreview.set(null);
                    URL.revokeObjectURL(previewUrl);
                }),
                catchError(() => {
                    this.toastService.error('Profile photo could not be updated');
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((profilePicture) => {
                this.user.update((user) => (user ? { ...user, profilePicture } : user));
                this.toastService.success('Profile photo updated');
            });
    }

    /** Saves Basic Information. */
    protected onSave(): void {
        const id = this.userId();
        if (!id || !this.canSave()) return;
        const draft = this.draft();
        const body: UpdateUserDto = {
            firstName: draft.firstName.trim(),
            middleName: draft.middleName.trim(),
            lastName: draft.lastName.trim(),
            contactNumber: draft.contactNumber.trim(),
        };
        this.userService
            .update(id, body)
            .pipe(
                withLoading(this.isBusy),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                this.isEditing.set(false);
                this.toastService.success('Basic information saved');
                this.loadUser(id);
            });
    }

    /** Opens the Change Email dialog. */
    protected onChangeEmail(): void {
        this.newEmail.set('');
        this.dialog.set('change-email');
    }

    /** Sends the verification email for the typed address. */
    protected onSendVerification(): void {
        const id = this.userId();
        const email = this.newEmail().trim();
        if (!id || !this.canSendEmail()) return;
        this.userService
            .initiateAuth0VerifiedEmailChange(id, email)
            .pipe(
                withLoading(this.isBusy),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                this.dialog.set(null);
                this.toastService.success(
                    `Verification email sent to ${email}. The address stays unverified until they confirm it.`,
                );
            });
    }

    /**
     * Asks to disable or enable the account when the switch moves.
     *
     * @param disable - True when the switch was turned on.
     */
    protected onDisableToggle(disable: boolean): void {
        this.dialog.set(disable ? 'disable' : 'enable');
    }

    /** Opens the sign out dialog. */
    protected onSignOut(): void {
        this.dialog.set('sign-out');
    }

    /** Closes whichever dialog is open. */
    protected closeDialog(): void {
        this.dialog.set(null);
    }

    /** Runs the action of the confirmation dialog that is open. */
    protected onConfirmDialog(): void {
        const id = this.userId();
        const dialog = this.dialog();
        if (!id || !dialog) return;
        const name = this.fullName();

        if (dialog === 'sign-out') {
            this.userService
                .signOutSessions(id)
                .pipe(
                    withLoading(this.isBusy),
                    catchError(() => EMPTY),
                    takeUntilDestroyed(this.destroyRef),
                )
                .subscribe((response) => {
                    this.sessions.set(response.data);
                    this.dialog.set(null);
                    this.toastService.success(`${name} was signed out of all devices`);
                });
            return;
        }

        const disabled = dialog === 'disable';
        this.userService
            .setAccountStatus(id, { disabled })
            .pipe(
                withLoading(this.isBusy),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((response) => {
                this.user.set(response.data);
                this.dialog.set(null);
                this.toastService.success(
                    disabled ? `${name} can no longer sign in` : `${name} can sign in again`,
                );
            });
    }

    /** Copies the loaded user into the Basic Information draft. */
    private resetDraft(): void {
        const user = this.user();
        this.draft.set({
            firstName: user?.firstName ?? '',
            middleName: user?.middleName ?? '',
            lastName: user?.lastName ?? '',
            contactNumber: (user?.contactNumber ?? '')
                .replace(/\D/g, '')
                .slice(0, this.contactMaxLength),
        });
    }

    /**
     * Turns a timestamp into `5 minutes ago` style text.
     *
     * @param iso - ISO timestamp.
     * @returns Relative text, or a dash when there is no timestamp.
     */
    private formatRelative(iso?: string): string {
        if (!iso) return '—';
        const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
        if (minutes < 1) return 'Just now';
        if (minutes < 60) return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`;
        const hours = Math.round(minutes / 60);
        if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
        const days = Math.round(hours / 24);
        return `${days} ${days === 1 ? 'day' : 'days'} ago`;
    }

    /**
     * Loads the user and the name of whoever created the account.
     *
     * @param id - User id.
     */
    private loadUser(id: string): void {
        this.userService
            .getUserById(id)
            .pipe(
                withLoading(this.isLoadingUser),
                catchError(() => {
                    this.markNotFound(id);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((response) => {
                const user = response.data;
                if (!user) {
                    this.markNotFound(id);
                    return;
                }
                this.isNotFound.set(false);
                this.user.set(user);
                this.createdByName.set(getCreatedByDisplayLabel(user));
                this.resolveCreatedBy(user);
            });
    }

    /** Returns to the users list. */
    protected onBackToUsers(): void {
        this.router.navigate(['/users']);
    }

    /**
     * Shows the not-found state and falls back to the id in the breadcrumb.
     *
     * @param id - User id that could not be loaded.
     */
    private markNotFound(id: string): void {
        this.user.set(null);
        this.isNotFound.set(true);
        MainLayoutStore.setBreadcrumb(id);
    }

    /**
     * Looks up the creator's name when the account stores their id.
     *
     * @param user - User whose creator is resolved.
     */
    private resolveCreatedBy(user: ApiUser): void {
        const creatorId = extractCreatedByUserId(user);
        if (!creatorId || creatorId === user.userId) return;
        this.userService
            .getUserById(creatorId)
            .pipe(
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((response) =>
                this.createdByName.set(
                    formatCreatedByResolvedName(response.data.firstName, response.data.lastName),
                ),
            );
    }

    /**
     * Loads the devices the user is signed in on.
     *
     * @param id - User id.
     */
    private loadSessions(id: string): void {
        this.userService
            .getSessions(id)
            .pipe(
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((response) => this.sessions.set(response.data));
    }
}
