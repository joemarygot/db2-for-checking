/** Angular imports */
import { isPlatformBrowser } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    input,
    output,
    PLATFORM_ID,
    signal,
    untracked,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { CityService, DealerService, UsersService } from '@core';
import { catchError, map, of } from 'rxjs';

/** Pantry imports */
import {
    AutocompleteChangeEvent,
    AutocompleteConfig,
    AutocompleteOption,
    Button,
    Input,
    Modal,
    ToggleButton,
} from '@ntv360/component-pantry';

/** Local Imports */
import {
    DEALER_CHANGE_PASSWORD_MIN_COOLDOWN_SECONDS,
    DEALER_PASSWORD_CHANGE_LIMIT,
    DealerEditHydration,
    DealerEditSubmitPayload,
    formatCooldownTime,
    formatLastPasswordChange,
    isDealerPasswordChangeLimitError,
} from '@features/dealers/components/single-dealer';
import { DEALER_EDIT_INFORMATION_FORM_FIELDS } from '@features/users/constants';
import {
    ApiCity,
    AsyncAutocompleteComponent,
    AsyncAutocompleteFetcher,
    AsyncAutocompleteResolver,
    ConfirmationModalComponent,
} from '@shared';
import { SVG_ICONS } from '@shared/constants';
import { createDealerEditEmailAsyncValidator, formBuilder, Logger } from '@shared/utils';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/**
 * A city option carrying what State and Region take when it is picked. The option `value` is the
 * composite `city|state|region` key the form stores, which only round-trips the dataset's `state`
 * — {@link CityAutocompleteOption.stateLabel} is the name the State input shows.
 */
interface CityAutocompleteOption extends AutocompleteOption {
    /** Display state — the dataset's `stateName` where it has one, else its `state`. */
    stateLabel: string;
    /** Region code applied alongside the state. */
    region: string;
}

/**
 * Plain text inputs at the top of the form, in render order. The labels are the modal's own and
 * each placeholder is derived from one — {@link DEALER_EDIT_INFORMATION_FORM_FIELDS} still owns
 * validation and error copy.
 */
const DEALER_TEXT_FIELDS: { label: string; fieldName: string; maxLength: number | null }[] = [
    { label: 'Business Name', fieldName: 'businessName', maxLength: null },
    { label: 'Dealer Alias', fieldName: 'dealerAlias', maxLength: null },
    { label: 'Owner First Name', fieldName: 'firstName', maxLength: null },
    { label: 'Owner Last Name', fieldName: 'lastName', maxLength: null },
    { label: 'Contact Number', fieldName: 'contactPersonPhone', maxLength: 10 },
    { label: 'Contact Person', fieldName: 'contactPerson', maxLength: null },
];

/**
 * Still-image types accepted for the dealer avatar. GIF and video are deliberately absent — the
 * avatar renders as a static circle, so nothing animated or playable has anywhere to run. SVG is
 * out too: it is markup rather than a raster image, and nothing here needs vector art.
 */
const ALLOWED_PROFILE_IMAGE_TYPES: readonly string[] = ['image/png', 'image/jpeg', 'image/webp'];

/** Extensions matching {@link ALLOWED_PROFILE_IMAGE_TYPES}, for files handed over with no MIME type. */
const ALLOWED_PROFILE_IMAGE_EXTENSIONS = /\.(png|jpe?g|webp)$/i;

/** Shown when a picked file is not one of {@link ALLOWED_PROFILE_IMAGE_TYPES}. */
const PROFILE_IMAGE_TYPE_ERROR =
    'Choose a PNG, JPG or WebP image. Animated GIFs and videos are not supported.';

/** Default hydration when no dealer is bound yet */
const EMPTY_HYDRATION: DealerEditHydration = {
    userId: '',
    clientInformationId: '',
    initialEmail: '',
    userMetadata: null,
    firstName: '',
    lastName: '',
    contactPersonPhone: '',
    contactPerson: '',
    clientMetadata: null,
    businessName: '',
    dealerAlias: '',
    dealerId: '',
    city: '',
    state: '',
    region: '',
    isActive: true,
};

/**
 * @public
 * @description Modal form for editing dealer profile, client information, and triggering change-password.
 */
@Component({
    selector: 'app-edit-dealer-modal',
    standalone: true,
    imports: [ModalCloseComponent, 
        Modal,
        Button,
        Input,
        ToggleButton,
        ReactiveFormsModule,
        AsyncAutocompleteComponent,
        ConfirmationModalComponent,
    ],
    templateUrl: './edit-dealer-modal.component.html',
    styleUrls: ['./edit-dealer-modal.component.scss', './edit-dealer-modal-labels.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EditDealerModalComponent {
    /** Injected form builder for the dealer edit reactive form */
    private readonly fb = inject(FormBuilder);

    /** City search and list endpoints for the location autocomplete */
    private readonly cityService = inject(CityService);

    /** Users endpoints — used for the email uniqueness check */
    private readonly usersService = inject(UsersService);

    /** Dealer endpoints — used to email this dealer a change-password link */
    private readonly dealerService = inject(DealerService);

    /** Teardown hook for the cooldown countdown */
    private readonly destroyRef = inject(DestroyRef);

    /** False during SSR, where `sessionStorage` is unavailable */
    private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

    /** User id excluded from email uniqueness checks while the modal is open */
    private readonly excludeEmailUserId = signal<string | undefined>(undefined);

    /**
     * Dealer user id hydrated for the current modal open session.
     * Prevents the hydration effect from re-patching the form (and wiping edits) when
     * `dealer()` receives a new object reference or unrelated signals update.
     */
    private readonly hydratedDealerUserId = signal<string | null>(null);

    /** Bumps when the reactive form mutates so OnPush can refresh submit visibility */
    private readonly formInteractionTick = signal(0);

    /**
     * Form values as hydrated, used as the baseline for {@link hasFormChanges}. Null until a
     * dealer is bound, and cleared on close so the next dealer starts from its own baseline.
     */
    private readonly hydratedSnapshot = signal<Record<string, string> | null>(null);

    /**
     * Active toggle state as hydrated, used as the baseline for {@link hasFormChanges}. Null until a
     * dealer is bound, and cleared on close so the next dealer starts from its own baseline.
     */
    private readonly hydratedIsActive = signal<boolean | null>(null);

    /** Reactive form for all editable dealer fields */
    public readonly dealerForm: FormGroup = formBuilder(
        this.fb,
        DEALER_EDIT_INFORMATION_FORM_FIELDS,
        undefined,
        [
            {
                field: 'emailAddress',
                asyncValidator: createDealerEditEmailAsyncValidator(
                    this.usersService,
                    () => this.excludeEmailUserId(),
                    () => this.dealer().initialEmail,
                ),
            },
        ],
    );

    /**
     * True when at least one field differs from the hydrated values, the Active toggle was flipped,
     * or a new avatar is waiting to be uploaded. Fields are compared by value rather than by
     * `dirty`, which latches on first keystroke and so would keep Update enabled after an edit is
     * typed back to what it was.
     */
    protected readonly hasFormChanges = computed(() => {
        void this.formInteractionTick();
        if (this.pendingProfileImage() !== null) {
            return true;
        }
        const baseline = this.hydratedSnapshot();
        if (!baseline) {
            return false;
        }
        const activeBaseline = this.hydratedIsActive();
        if (activeBaseline !== null && this.isActive() !== activeBaseline) {
            return true;
        }
        const current = this.formSnapshot();
        return Object.keys(baseline).some((field) => baseline[field] !== current[field]);
    });

    /** True when the form differs from its hydrated values, is valid, and has no pending validator. */
    protected readonly canSubmitUpdate = computed(() => {
        void this.formInteractionTick();
        return this.dealerForm.valid && !this.dealerForm.pending && this.hasFormChanges();
    });

    /**
     * First validation message for the email field, or empty when there is nothing to show.
     * Rendered by the template rather than by `ntv-input`, which only emits its `error` text
     * inside the header it builds for a `label` — and this field supplies its own label.
     */
    protected readonly emailError = computed(() => {
        void this.formInteractionTick();
        return this.getFieldErrorMessage('emailAddress')[0] ?? '';
    });

    /**
     * True while the modal is open but the bound dealer has not reached the form yet, i.e. the
     * parent's fetch is still in flight. Suppressed once {@link saveError} is set so a failed
     * fetch surfaces the message instead of spinning forever.
     */
    protected readonly isHydrating = computed(
        () => this.isVisible() && !this.saveError() && this.hydratedDealerUserId() === null,
    );

    /** Whether the modal shell is visible */
    public isVisible = input.required<boolean>();

    /** Dealer row data used to hydrate and diff the form */
    public dealer = input<DealerEditHydration>(EMPTY_HYDRATION);

    /** Parent-provided save error message shown above the form */
    public saveError = input<string | null>(null);

    /**
     * Overrides the caption under the email field (e.g. `Verified`). Left empty, the caption is
     * derived from the bound dealer's `emailVerified`.
     */
    public emailStatusLabel = input<string>('');

    /**
     * Overrides the caption under the password field (e.g. `Last changed 94 days ago`). Left empty,
     * the caption is derived from the bound dealer's `lastPasswordReset`.
     */
    public passwordStatusLabel = input<string>('');

    /** Emitted when the modal requests to close */
    public modalClose = output<void>();

    /** Emitted with normalized form values when Update is submitted */
    public update = output<DealerEditSubmitPayload>();

    /** Emitted when Cancel is clicked */
    public cancel = output<void>();

    /** Emitted after a reset-password email is sent successfully */
    public resetPassword = output<void>();

    /** Emitted with the picked file when the profile image is replaced (parent runs the upload) */
    public profileImageSelected = output<File>();

    /** Config for the City autocomplete — one reference, so it does not churn per change detection */
    protected readonly cityConfig: Partial<AutocompleteConfig> = {
        placeholder: 'Select city...',
        searchable: true,
        clearable: true,
        // Default caps at 10; lift it so every paged (and infinite-scrolled) city renders.
        maxDisplayItems: 10000,
    };

    /** Pulls one page of city options, filtered by name while the user is searching */
    protected readonly fetchCities: AsyncAutocompleteFetcher = ({ page, limit, search }) =>
        this.cityService.getCitiesPage(page, limit, search).pipe(
            map(({ cities, hasNextPage }) => ({
                options: cities.map((city) => this.toCityOption(city)),
                hasNextPage,
            })),
            catchError((error: unknown) => {
                Logger.error('EditDealerModalComponent', 'Failed to load cities', error);
                return of({ options: [], hasNextPage: false });
            }),
        );

    /**
     * Recovers the selected city's option from its composite key, so the hydrated dealer's city
     * reads as `City, State` straight away rather than waiting for the page that carries that row
     * — which, for a city far down the dataset, may never be loaded at all.
     */
    protected readonly resolveCity: AsyncAutocompleteResolver = (selectionKey) =>
        of(this.toCityOptionFromKey(selectionKey));

    /** Path to the global SVG sprite. */
    protected readonly spritePath = 'assets/icons/icons-sprite.svg';

    /** Icon key map for `<use href>` references. */
    protected readonly icons = SVG_ICONS;

    /** Hidden file input used by the "Click to replace" affordance */
    private readonly profileImageInput =
        viewChild<ElementRef<HTMLInputElement>>('profileImageInput');

    /** Object URL for a locally picked image, shown until the parent persists it */
    private readonly localAvatarUrl = signal<string | null>(null);

    /** Newly picked avatar awaiting upload, or null when the image was not touched */
    private readonly pendingProfileImage = signal<File | null>(null);

    /** Whether the avatar's Upload photo / Close menu is open */
    protected readonly isProfileMenuOpen = signal(false);

    /** `accept` filter for the hidden file input, narrowing the OS dialog to still images. */
    protected readonly profileImageAccept = ALLOWED_PROFILE_IMAGE_TYPES.join(',');

    /** Rejection message for the last picked avatar, or empty when the pick was accepted. */
    protected readonly profileImageError = signal('');

    /** Avatar source: local pick first, then the hydrated `profilePicture` */
    protected readonly avatarUrl = computed(
        () => this.localAvatarUrl() ?? this.dealer().profilePicture ?? null,
    );

    /** Outcome of the last Reset Password attempt in this modal session */
    private readonly passwordResetState = signal<'idle' | 'sending' | 'sent' | 'limited' | 'error'>(
        'idle',
    );

    /** Seconds left before Reset Password can be used again */
    private readonly passwordCooldownSeconds = signal(0);

    /**
     * True while the dealer's cooldown is being read from the API. Keeps Reset Password disabled
     * until the answer lands, so a dealer already under throttle cannot be sent a second email in
     * the gap between opening the modal and the lookup resolving.
     */
    private readonly isCheckingPasswordCooldown = signal(false);

    /** Whether the "reset email sent" confirmation modal is visible */
    protected readonly showPasswordResetModal = signal(false);

    /** Body copy for the "reset email sent" confirmation modal */
    protected readonly passwordResetModalMessage = signal('');

    /** Whether the unsaved-changes warning is visible */
    protected readonly showUnsavedChangesModal = signal(false);

    /** Whether the deactivation warning raised by the Active toggle is visible */
    protected readonly showDeactivateWarningModal = signal(false);

    /**
     * Which exit the unsaved-changes guard interrupted, so discarding can finish it. Both parents
     * bind `(cancel)` and `(modalClose)` to the same handler today, but the outputs stay distinct
     * so a caller can tell the two apart.
     */
    private readonly pendingExit = signal<'cancel' | 'close' | null>(null);

    /** Handle for the running cooldown countdown */
    private cooldownTimer: ReturnType<typeof setInterval> | null = null;

    /** True while the cooldown is being looked up, a send is in flight, or the cooldown has not elapsed */
    protected readonly isResetPasswordDisabled = computed(
        () =>
            this.isCheckingPasswordCooldown() ||
            this.passwordResetState() === 'sending' ||
            this.passwordCooldownSeconds() > 0,
    );

    /**
     * Verification caption under the email field. {@link emailStatusLabel} wins when the parent
     * supplies one; otherwise it reads the bound dealer's Auth0 state.
     *
     * @remarks `null` counts as unverified — the API sends it for an address that was never
     * verified. Only an absent field renders nothing, since that is the record declining to answer
     * rather than answering "no".
     */
    protected readonly emailHint = computed<{
        text: string;
        tone: 'muted' | 'verified' | 'unverified';
    }>(() => {
        const override = this.emailStatusLabel().trim();
        if (override) {
            return { text: override, tone: 'muted' };
        }

        const verified = this.dealer().emailVerified;
        if (verified === undefined) {
            return { text: '', tone: 'muted' };
        }
        return verified
            ? { text: 'Verified', tone: 'verified' }
            : { text: 'Not Verified', tone: 'unverified' };
    });

    /**
     * Resting caption under Reset Password — {@link passwordStatusLabel} when the parent supplies
     * one, otherwise the dealer's last reset aged into words. Empty for an account never reset.
     */
    private readonly passwordStatusText = computed(
        () =>
            this.passwordStatusLabel().trim() ||
            formatLastPasswordChange(this.dealer().lastPasswordReset),
    );

    /**
     * Inline feedback rendered under the Reset Password button. Falls back to
     * {@link passwordStatusText} when no attempt has been made yet.
     */
    protected readonly passwordHint = computed<{ text: string; tone: 'muted' | 'ok' | 'bad' }>(
        () => {
            const cooldown = this.passwordCooldownSeconds();
            switch (this.passwordResetState()) {
                case 'sending':
                    return { text: 'Sending…', tone: 'muted' };
                case 'sent':
                    return {
                        text: cooldown
                            ? `Sent — check the inbox. Resend in ${formatCooldownTime(cooldown)}.`
                            : 'Sent — check the inbox.',
                        tone: 'ok',
                    };
                case 'limited':
                    return { text: DEALER_PASSWORD_CHANGE_LIMIT.MESSAGE, tone: 'bad' };
                case 'error':
                    return {
                        text: 'Could not send the reset email. Please try again.',
                        tone: 'bad',
                    };
                default:
                    return cooldown
                        ? { text: `Resend in ${formatCooldownTime(cooldown)}.`, tone: 'muted' }
                        : { text: this.passwordStatusText(), tone: 'muted' };
            }
        },
    );

    /** Plain text inputs rendered by the template's `@for`, in render order */
    protected readonly textFields = DEALER_TEXT_FIELDS;

    /**
     * Active toggle state (footer-level — not part of the reactive form). Hydrated from
     * `dealer().isActive`, diffed against {@link hydratedIsActive} so flipping it enables Update,
     * and emitted as `isActive` on the update payload.
     */
    public isActive = signal<boolean>(true);

    constructor() {
        this.destroyRef.onDestroy(() => this.stopCooldownTimer());

        const bumpFormInteractionTick = (): void => {
            this.formInteractionTick.update((n) => n + 1);
        };

        this.dealerForm.valueChanges.pipe(takeUntilDestroyed()).subscribe(bumpFormInteractionTick);
        this.dealerForm.statusChanges.pipe(takeUntilDestroyed()).subscribe(bumpFormInteractionTick);

        effect(
            () => {
                if (!this.isVisible()) {
                    this.hydratedDealerUserId.set(null);
                    this.hydratedSnapshot.set(null);
                    this.hydratedIsActive.set(null);
                    this.isProfileMenuOpen.set(false);
                    this.profileImageError.set('');
                    this.clearLocalAvatar();
                    this.passwordResetState.set('idle');
                    this.showPasswordResetModal.set(false);
                    this.passwordResetModalMessage.set('');
                    this.showUnsavedChangesModal.set(false);
                    this.showDeactivateWarningModal.set(false);
                    this.pendingExit.set(null);
                    this.stopCooldownTimer();
                    this.passwordCooldownSeconds.set(0);
                    this.isCheckingPasswordCooldown.set(false);
                    return;
                }

                const userId = this.dealer().userId;
                if (!userId || this.hydratedDealerUserId() === userId) {
                    return;
                }

                untracked(() => {
                    const d = this.dealer();
                    this.excludeEmailUserId.set(d.userId);

                    if (this.isBrowser) {
                        this.loadPasswordCooldown(d.userId);
                    }

                    this.isActive.set(d.isActive);
                    this.hydratedIsActive.set(d.isActive);

                    const parts = [d.city, d.state, d.region].map((x) => String(x ?? '').trim());
                    const cityKey = parts.every((p) => !p) ? '' : parts.join('|');

                    const dealerIdCtrl = this.dealerForm.get('dealerId');
                    dealerIdCtrl?.enable({ emitEvent: false });
                    this.dealerForm.patchValue(
                        {
                            firstName: d.firstName,
                            lastName: d.lastName,
                            dealerId: d.dealerId,
                            dealerAlias: d.dealerAlias,
                            businessName: d.businessName,
                            contactPerson: d.contactPerson,
                            contactPersonPhone: d.contactPersonPhone,
                            emailAddress: d.initialEmail,
                            city: cityKey,
                            state: d.state ?? '',
                            region: d.region ?? '',
                        },
                        { emitEvent: false },
                    );
                    dealerIdCtrl?.disable({ emitEvent: false });

                    this.hydratedDealerUserId.set(userId);

                    void queueMicrotask(() => {
                        this.dealerForm.markAsPristine();
                        this.dealerForm.updateValueAndValidity();
                        Object.values(this.dealerForm.controls).forEach((control) => {
                            if (control.invalid) control.markAsTouched();
                        });
                        this.hydratedSnapshot.set(this.formSnapshot());
                        bumpFormInteractionTick();
                    });
                });
            },
            { allowSignalWrites: true },
        );

        effect((onCleanup) => {
            const control = this.dealerForm.get('contactPersonPhone');
            if (!control) {
                return;
            }
            const sub = control.valueChanges.subscribe((value) => {
                const rawValue = String(value ?? '');
                const digitsOnly = rawValue.replace(/\D/g, '');
                const limitedDigits = digitsOnly.slice(0, 10);
                if (rawValue !== limitedDigits) {
                    control.setValue(limitedDigits);
                }
            });
            onCleanup(() => sub.unsubscribe());
        });

        effect((onCleanup) => {
            const cityControl = this.dealerForm.get('city');
            if (!cityControl) {
                return;
            }
            const sub = cityControl.valueChanges.subscribe((val) => {
                if (val != null && val !== '') {
                    return;
                }
                const stateControl = this.dealerForm.get('state');
                const regionControl = this.dealerForm.get('region');
                stateControl?.enable({ emitEvent: false });
                regionControl?.enable({ emitEvent: false });
                this.dealerForm.patchValue({ state: '', region: '' }, { emitEvent: false });
                stateControl?.disable({ emitEvent: false });
                regionControl?.disable({ emitEvent: false });
            });
            onCleanup(() => sub.unsubscribe());
        });
    }

    /**
     * @protected
     * @description Closes the modal via {@link modalClose}, or raises the unsaved-changes warning
     * first when the form has edits that would be lost
     * @returns void
     */
    protected onClose(): void {
        if (this.hasFormChanges()) {
            this.pendingExit.set('close');
            this.showUnsavedChangesModal.set(true);
            return;
        }
        this.modalClose.emit();
    }

    /**
     * @protected
     * @description Validates the form and emits {@link update} with a {@link DealerEditSubmitPayload}
     * @returns void
     */
    protected onUpdate(): void {
        if (this.dealerForm.pending) {
            return;
        }

        if (this.dealerForm.invalid) {
            this.dealerForm.markAllAsTouched();
            this.dealerForm.updateValueAndValidity();
            this.formInteractionTick.update((n) => n + 1);
            return;
        }

        if (!this.hasFormChanges()) {
            return;
        }

        const raw = this.dealerForm.getRawValue() as Record<string, string>;
        const d = this.dealer();
        this.update.emit({
            userId: d.userId,
            clientInformationId: d.clientInformationId,
            initialEmail: d.initialEmail,
            userMetadata: d.userMetadata,
            firstName: raw['firstName'] ?? '',
            lastName: raw['lastName'] ?? '',
            dealerId: raw['dealerId'] ?? '',
            dealerAlias: raw['dealerAlias'] ?? '',
            businessName: raw['businessName'] ?? '',
            contactPerson: raw['contactPerson'] ?? '',
            contactPersonPhone: raw['contactPersonPhone'] ?? '',
            emailAddress: raw['emailAddress'] ?? '',
            city: raw['city'] ?? '',
            state: raw['state'] ?? '',
            region: raw['region'] ?? '',
            isActive: this.isActive(),
            username: d.username,
            auth0UserId: d.auth0UserId,
            statusId: d.statusId,
            organizationIdSignin: d.organizationIdSignin,
            profilePicture: d.profilePicture,
            profileImageFile: this.pendingProfileImage(),
        });
    }

    /**
     * @protected
     * @description Emits {@link cancel} without persisting changes, or raises the unsaved-changes
     * warning first when the form has edits that would be lost
     * @returns void
     */
    protected onCancel(): void {
        if (this.hasFormChanges()) {
            this.pendingExit.set('cancel');
            this.showUnsavedChangesModal.set(true);
            return;
        }
        this.cancel.emit();
    }

    /**
     * @protected
     * @description Abandons the edits and completes the exit the unsaved-changes warning
     * interrupted. The form itself is not reset here — closing clears the hydration baseline, so the
     * next open re-patches from the dealer record.
     * @returns void
     */
    protected onDiscardChanges(): void {
        const exit = this.pendingExit();
        this.showUnsavedChangesModal.set(false);
        this.pendingExit.set(null);

        if (exit === 'close') {
            this.modalClose.emit();
            return;
        }
        this.cancel.emit();
    }

    /**
     * @protected
     * @description Dismisses the unsaved-changes warning and returns to the form with edits intact
     * @returns void
     */
    protected onKeepEditing(): void {
        this.showUnsavedChangesModal.set(false);
        this.pendingExit.set(null);
    }

    /**
     * @protected
     * @description Applies an Active toggle change, gating deactivation behind a warning so the
     * admin is told the dealer will lose access before the switch moves
     * @remarks
     * `ntv-toggle-button` is fully controlled — it renders from `checked` and only proposes the next
     * value — so declining the warning needs no correction: {@link isActive} was never written and
     * the switch never moved. Reactivating restores access, so it applies straight away.
     * @param next - Toggle state the click proposes
     * @returns void
     */
    protected onActiveToggle(next: boolean): void {
        if (next) {
            this.isActive.set(true);
            return;
        }
        this.showDeactivateWarningModal.set(true);
    }

    /**
     * @protected
     * @description Accepts the deactivation warning and switches the dealer to inactive
     * @remarks
     * Only stages the change — it reaches the account when Update is submitted, alongside the rest
     * of the form.
     * @returns void
     */
    protected onConfirmDeactivate(): void {
        this.showDeactivateWarningModal.set(false);
        this.isActive.set(false);
    }

    /**
     * @protected
     * @description Dismisses the deactivation warning, leaving the dealer active
     * @returns void
     */
    protected onCancelDeactivate(): void {
        this.showDeactivateWarningModal.set(false);
    }

    /**
     * @protected
     * @description Triggers the change-password email via `POST /api/dealers/:userId/change-password`,
     * which carries the bound dealer's id in the path so the link is mailed to that dealer rather
     * than to the authenticated admin. A success confirmation modal reports the send, while failures
     * and the resend countdown stay inline under the button. The countdown comes from
     * `GET /api/dealers/:userId/change-password-expiry`, read straight after the send; the local
     * minimum only applies when that lookup reports no usable TTL, so the button cannot be hammered.
     * @returns void
     */
    protected onResetPassword(): void {
        const userId = this.dealer().userId;
        if (!userId || this.isResetPasswordDisabled()) {
            return;
        }

        this.passwordResetState.set('sending');

        this.dealerService
            .changeDealerPasswordWithCooldown(userId)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: ({ ttl }) => {
                    const email = this.dealer().initialEmail;
                    const cooldownSeconds =
                        ttl > 0 ? ttl : DEALER_CHANGE_PASSWORD_MIN_COOLDOWN_SECONDS;
                    this.passwordResetState.set('sent');
                    this.passwordResetModalMessage.set(
                        email
                            ? `We sent an email to ${email} to reset the password. Please check the inbox to continue.`
                            : 'We sent a password reset email. Please check the inbox to continue.',
                    );
                    this.showPasswordResetModal.set(true);
                    this.startCooldown(cooldownSeconds);
                    this.resetPassword.emit();
                },
                error: (err: unknown) => {
                    if (isDealerPasswordChangeLimitError(err)) {
                        this.passwordResetState.set('limited');
                        return;
                    }
                    Logger.error('EditDealerModalComponent', 'change-password failed:', err);
                    this.passwordResetState.set('error');
                },
            });
    }

    /**
     * @protected
     * @description Dismisses the "reset email sent" confirmation modal, leaving the edit form open
     * @returns void
     */
    protected onClosePasswordResetModal(): void {
        this.showPasswordResetModal.set(false);
    }

    /**
     * @protected
     * @description Toggles the avatar action menu
     * @returns void
     */
    protected toggleProfileMenu(): void {
        this.isProfileMenuOpen.update((isOpen) => !isOpen);
    }

    /**
     * @protected
     * @description Closes the avatar action menu
     * @returns void
     */
    protected closeProfileMenu(): void {
        this.isProfileMenuOpen.set(false);
    }

    /**
     * @protected
     * @description Opens the hidden file picker and dismisses the avatar menu behind it
     * @returns void
     */
    protected onPickProfileImage(): void {
        this.closeProfileMenu();
        this.profileImageInput()?.nativeElement.click();
    }

    /**
     * @protected
     * @description Previews the picked image locally and emits {@link profileImageSelected};
     * the parent owns the actual upload.
     * @remarks
     * The type is re-checked here rather than trusted to the input's `accept`, which only filters
     * the OS dialog — picking "All files" walks straight past it. A rejected file leaves the
     * current avatar and the pending upload untouched.
     * @param event - Change event from the hidden file input
     * @returns void
     */
    protected onProfileImageSelected(event: Event): void {
        const input = event.target as HTMLInputElement;
        const file = input.files?.[0];

        // Cleared up front so re-picking the same file still raises a `change` event.
        input.value = '';

        if (!file) {
            return;
        }

        if (!this.isAllowedProfileImage(file)) {
            this.profileImageError.set(PROFILE_IMAGE_TYPE_ERROR);
            return;
        }

        this.profileImageError.set('');

        const previous = this.localAvatarUrl();
        if (previous) {
            URL.revokeObjectURL(previous);
        }
        this.localAvatarUrl.set(URL.createObjectURL(file));
        this.pendingProfileImage.set(file);
        this.formInteractionTick.update((n) => n + 1);
        this.profileImageSelected.emit(file);
    }

    /**
     * @private
     * @description Whether a picked file is one of the still-image types the avatar accepts
     * @remarks
     * Falls back to the file extension when the browser reports an empty `type`, which happens for
     * some files on Windows when no handler is registered for the extension.
     * @param file - File chosen in the picker
     * @returns True when the file may be used as an avatar
     */
    private isAllowedProfileImage(file: File): boolean {
        const type = file.type.toLowerCase();
        if (type) {
            return ALLOWED_PROFILE_IMAGE_TYPES.includes(type);
        }
        return ALLOWED_PROFILE_IMAGE_EXTENSIONS.test(file.name);
    }

    /**
     * @protected
     * @description Placeholder copy for a text field, derived from its label so the two cannot
     * drift apart as fields are added or renamed
     * @param label - The field's visible label
     * @returns Placeholder text, e.g. `Input your business name` for `Business Name`
     */
    protected getFieldPlaceholder(label: string): string {
        return `Input your ${label.toLowerCase()}`;
    }

    /**
     * @protected
     * @description Whether state/region inputs are read-only (filled from city selection)
     * @param fieldName - Form control name
     * @returns True for `state` and `region`
     */
    protected isReadOnlyProfileLocationField(fieldName: string): boolean {
        return fieldName === 'state' || fieldName === 'region';
    }

    /**
     * @protected
     * @description Fills State and Region from the picked city. The `city` control itself is
     * written by the autocomplete's value accessor.
     * @remarks
     * Clearing the field is not handled here — a cleared selection carries no state or region, and
     * the `city` control's own subscription empties both.
     * @param event - Selection change from the city autocomplete
     * @returns void
     */
    protected onCitySelected(event: AutocompleteChangeEvent): void {
        const selectionKey = event.value ? String(event.value) : '';
        if (!selectionKey) {
            return;
        }

        const picked = (
            Array.isArray(event.option) ? event.option[0] : event.option
        ) as CityAutocompleteOption | null;
        const [, keyState, keyRegion] = selectionKey.split('|').map((part) => part.trim());

        this.dealerForm.patchValue(
            {
                state: picked?.stateLabel || keyState || '',
                region: picked?.region || keyRegion || '',
            },
            { emitEvent: true },
        );
        this.dealerForm.markAsDirty();
    }

    /**
     * @protected
     * @description Restricts contact-number fields to digits and a maximum of 10 characters
     * @param event - Keydown from the input
     * @param fieldName - Form control name
     * @returns void
     */
    protected onNumericKeydown(event: KeyboardEvent, fieldName: string): void {
        if (!this.isContactNumberField(fieldName)) {
            return;
        }
        const allowedControlKeys = [
            'Backspace',
            'Delete',
            'Tab',
            'ArrowLeft',
            'ArrowRight',
            'Home',
            'End',
        ];
        if (allowedControlKeys.includes(event.key)) {
            return;
        }
        if (event.ctrlKey || event.metaKey) {
            return;
        }
        if (!/^\d$/.test(event.key)) {
            event.preventDefault();
            return;
        }
        const currentValue = String(this.dealerForm.get(fieldName)?.value ?? '');
        if (currentValue.replace(/\D/g, '').length >= 10) {
            event.preventDefault();
        }
    }

    /**
     * @protected
     * @description Returns true when field should show validation errors while typing (dirty)
     * @param fieldName - The name of the form field
     * @returns boolean
     */
    protected isFieldWithLiveValidation(fieldName: string): boolean {
        return ['contactPersonPhone', 'emailAddress'].includes(fieldName);
    }

    /**
     * @protected
     * @description Whether the field is the dealer contact phone control
     * @param fieldName - Form control name
     * @returns True when `fieldName` is `contactPersonPhone`
     */
    protected isContactNumberField(fieldName: string): boolean {
        return fieldName === 'contactPersonPhone';
    }

    /**
     * @protected
     * @description Resolves user-facing validation messages for a control
     * @param fieldName - Form control name
     * @returns Array of error strings (empty when nothing to show)
     */
    protected getFieldErrorMessage(fieldName: string): string[] {
        const control = this.dealerForm.get(fieldName);
        if (!control) {
            return [];
        }
        const shouldShowWhileTyping =
            this.isFieldWithLiveValidation(fieldName) && (control.dirty || control.touched);
        if (!shouldShowWhileTyping && !control.touched) {
            return [];
        }
        const field = DEALER_EDIT_INFORMATION_FORM_FIELDS.find((f) => f.name === fieldName);
        if (!field?.errors) {
            return [];
        }
        return Object.keys(control.errors ?? {})
            .map((errorKey) => field.errors![errorKey])
            .filter(Boolean);
    }

    /**
     * @private
     * @description Reads every control, disabled ones included, as normalized strings so the
     * hydrated baseline and the current values compare cleanly — `null`, `undefined` and `''`
     * all mean "empty" across the pantry inputs and the autocomplete.
     * @remarks
     * `dealerForm` is untyped, so `getRawValue()` hands back `any`. Landing it in a
     * `Record<string, unknown>` is what forces the `String(… ?? '')` coercion below: typing the
     * values as `string` instead would let a cleared control's `null` through as `'null'` and
     * read as an edit against an `''` baseline.
     * @returns Field name to normalized value
     */
    private formSnapshot(): Record<string, string> {
        const raw: Record<string, unknown> = this.dealerForm.getRawValue();
        return Object.keys(raw).reduce<Record<string, string>>((acc, field) => {
            acc[field] = String(raw[field] ?? '');
            return acc;
        }, {});
    }

    /**
     * @private
     * @description Reads the dealer's remaining cooldown from
     * `GET /api/dealers/:userId/change-password-expiry` and resumes the countdown from it, so a
     * throttle survives closing the modal, a reload, or a different browser session.
     * @remarks The service normalizes failures and non-positive TTLs to `0`, so this only ever
     * receives a count it can render.
     * @param userId - Dealer Auth user id being hydrated
     * @returns void
     */
    private loadPasswordCooldown(userId: string): void {
        this.isCheckingPasswordCooldown.set(true);
        this.dealerService
            .getDealerChangePasswordCooldownTtl(userId)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(({ ttl }) => {
                this.isCheckingPasswordCooldown.set(false);
                this.startCooldown(ttl);
            });
    }

    /**
     * @private
     * @description Runs the Reset Password countdown down to zero
     * @param seconds - Seconds to count down from
     * @returns void
     */
    private startCooldown(seconds: number): void {
        this.stopCooldownTimer();
        this.passwordCooldownSeconds.set(Math.max(0, seconds));
        if (this.passwordCooldownSeconds() === 0) {
            return;
        }

        this.cooldownTimer = setInterval(() => {
            const next = this.passwordCooldownSeconds() - 1;
            if (next > 0) {
                this.passwordCooldownSeconds.set(next);
                return;
            }
            this.passwordCooldownSeconds.set(0);
            this.stopCooldownTimer();
        }, 1000);
    }

    /**
     * @private
     * @description Stops the cooldown countdown, if one is running
     * @returns void
     */
    private stopCooldownTimer(): void {
        if (this.cooldownTimer === null) {
            return;
        }
        clearInterval(this.cooldownTimer);
        this.cooldownTimer = null;
    }

    /**
     * @private
     * @description Releases the locally previewed avatar object URL and drops the file awaiting
     * upload, so the next dealer opens with its own image
     * @returns void
     */
    private clearLocalAvatar(): void {
        this.pendingProfileImage.set(null);

        const url = this.localAvatarUrl();
        if (!url) {
            return;
        }
        URL.revokeObjectURL(url);
        this.localAvatarUrl.set(null);
    }

    /**
     * @private
     * @description Maps a city row to its autocomplete option, keyed by the composite
     * `city|state|region` the `city` control stores
     * @param city - City row from the cities dataset
     * @returns The option rendered by the autocomplete
     */
    private toCityOption(city: ApiCity): CityAutocompleteOption {
        const stateLabel = (city.stateName ?? city.state)?.trim() ?? '';
        return {
            label: stateLabel ? `${city.city}, ${stateLabel}` : city.city,
            value: [city.city, city.state, city.region].join('|'),
            stateLabel,
            region: city.region,
        };
    }

    /**
     * @private
     * @description Rebuilds an option from a composite `city|state|region` key, for a selection the
     * loaded pages do not carry — i.e. the hydrated dealer's own city
     * @param selectionKey - Composite key held by the `city` control
     * @returns The option, or null when the key names no city
     */
    private toCityOptionFromKey(selectionKey: string): AutocompleteOption | null {
        const [city, state] = selectionKey.split('|').map((part) => part.trim());
        if (!city) {
            return null;
        }
        return { label: state ? `${city}, ${state}` : city, value: selectionKey };
    }
}
