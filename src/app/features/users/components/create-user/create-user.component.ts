/** Angualr imports */
import { HttpErrorResponse } from '@angular/common/http';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    HostListener,
    inject,
    signal,
    viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { isEqual } from 'lodash';
import { catchError, filter, first, firstValueFrom, Observable, of, switchMap } from 'rxjs';

/** Core imports */
import { CityService, CreateUserStepsService, UsersService } from '@core';
import { CreateUserDTO } from '@core/dto';
import { toBoundaryGeo } from '@core/services/territory/territory-geo.util';
import { TerritoryService } from '@core/services/territory/territory.service';

/** Component imports */
import { Button, Modal, StepClickEvent, Stepper, StepperConfig } from '@ntv360/component-pantry';

/** Steps Component */
import { AcountStatus, DEFAULT_USER_AVATAR } from '@shared';
import {
    CreateNewUserComponent,
    CreateTerritoryComponent,
    InputInformationComponent,
    PreviewDetailsComponent,
    SelectDealerComponent,
} from './steps';

/** Local imports */
import { DraftApiService, FilestackUploadService } from '@core';
import { CREATE_TERRITORY_SUB_STEPS } from '@features/users/constants';
import {
    DealerSteps,
    SelectDealerStepSchema,
    StepperStep,
    UserRoles,
} from '@features/users/interfaces';
import { TerritoryMapService } from '@shared/components/territory-map/services';
import { DEFAULT_STEPPER_CONFIG, STEPPER_CONFIGS } from '@shared/constants';
import { citySelectionKeyToApiCityName } from '@shared/utils';

const stepsComponent = [
    InputInformationComponent,
    CreateNewUserComponent,
    SelectDealerComponent,
    PreviewDetailsComponent,
    CreateTerritoryComponent,
];

@Component({
    selector: 'app-create-user',
    imports: [Stepper, Button, ...stepsComponent, Modal],
    templateUrl: './create-user.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './create-user.component.scss',
})
export class CreateUserComponent {
    /**
     * Private static step IDS
     */
    private static readonly INPUT_INFORMATION_STEP_ID = 'input-information';
    private static readonly SELECT_DEALER_STEP_ID = 'select-dealer';
    private static readonly CREATE_TERRITORY_STEP_ID = 'create-territory';
    private static readonly MAX_PASSWORD_LENGTH = 72;

    /**
     * Inject create user service to allow communication from all other sub-pages
     */
    private createUserStepsService = inject(CreateUserStepsService);

    /**
     * Inject create user steps API service to preload cities/state data for the autocomplete.
     */
    private cityService = inject(CityService);

    /**
     * Inject territory service to update state when user selected/drawed territory intersects with other territories
     */
    private territoryService = inject(TerritoryMapService);

    /** Saves the new dealer's territory shape once the account exists */
    private territoryApiService = inject(TerritoryService);

    /**
     * Inject draft api service. This service is responsible for saving each step data on the backend draft
     */
    private draftApiService = inject(DraftApiService);

    /**
     * Inject users service to perform the actual user creation
     */
    private usersService = inject(UsersService);

    /**
     * Inject router to navigate to users page after success
     */
    private router = inject(Router);

    /**
     * Inject filestack service to upload profile picture
     */
    private filestackService = inject(FilestackUploadService);

    /**
     * Component reference for the input-information component
     */
    protected inputInformationComponentRef = viewChild(InputInformationComponent);

    /**
     * Component reference for the select-dealer component
     */
    protected selectDealerComponentRef = viewChild(SelectDealerComponent);

    /**
     * Component reference for the create-territory component
     */
    protected createTerritoryComponentRef = viewChild(CreateTerritoryComponent);

    /** Steps sub-steps reference */
    protected stepsSubSteps = signal<Record<string, StepperStep[]>>({
        'create-territory': CREATE_TERRITORY_SUB_STEPS,
    });

    /** Whether the user is currently updated */
    protected isUserUpdated = signal<boolean>(false);

    /** Last create-user API failure (proxy often hides details; we still show the best message we have). */
    protected submitError = signal<string | null>(null);

    /**
     * Show confirmation modal when navigating back to Step 1 from Step 2+.
     */
    protected showBackToStepOneModal = signal(false);

    /**
     * Pending step index to navigate to after confirmation.
     */
    protected pendingStepNavigationIndex = signal<number | null>(null);

    /** Shows success confirmation modal after account creation. */
    public readonly showVerificationLinkModal = signal(false);

    /** Email displayed in success modal after account creation. */
    public readonly verificationEmail = signal<string>('');

    /**
     * Get all create user steps based on user type (for now dle sa trial paman)
     * @readonly
     */
    protected createUserSteps = computed(() => {
        return this.createUserStepsService.steps();
    });

    /**
     * Current step index
     * @readonly
     */
    protected currentStepIndex = this.createUserStepsService.currentStepIndex;

    /**
     * Current sub-step index
     * @readonly
     */
    protected currentSubStepIndex = this.createUserStepsService.currentSubStepIndex;

    /**
     * Last visited step index
     * @readonly
     */
    protected lastVisitedStepIndex = this.createUserStepsService.lastVisitedStepIndex;

    /**
     * Selected user type to be created
     * @readonly
     */
    protected selectedUserType = this.createUserStepsService.selectedUserType;

    /**
     * Header title for the main content area.
     *
     * @remarks
     * Falls back to `Create New User` before a type is picked — prefixing the old `New User`
     * fallback with the literal `New ` rendered as `New New User`.
     */
    protected headerTitle = computed<string>(() => {
        const label = this.selectedUserType()?.label;
        return label ? `New ${label}` : 'Create New User';
    });

    /**
     * Confirmation checkbox state
     */
    protected isConfirmationChecked = this.createUserStepsService.isConfirmationChecked;

    /** Whether the territory step has no closed shape (draw sub-step) or no name (name sub-step), which keeps Next off. */
    protected isTerritoryIncomplete = computed<boolean>(() => {
        if (this.currentStepId() !== 'create-territory') return false;
        const territory = (this.createUserStepsService.draft() as Partial<DealerSteps>)?.[
            'create-territory'
        ];
        return this.currentSubStepIndex() === 0
            ? (territory?.coordinates?.length ?? 0) < 3
            : !territory?.territoryName?.trim();
    });

    /** Whether the Assign Dealer step is showing with no dealer added, which keeps Next off. */
    protected isAssignDealerEmpty = computed<boolean>(
        () =>
            this.currentStepId() === CreateUserComponent.SELECT_DEALER_STEP_ID &&
            !(this.createUserStepsService.draft() as Partial<SelectDealerStepSchema>)?.[
                'select-dealer'
            ]?.selectedDealers?.length,
    );

    /**
     * Current step label
     * @readonly
     */
    protected currentStepLabel = this.createUserStepsService.currentStepLabel;

    /**
     * Current step ID
     * @readonly
     */
    protected currentStepId = this.createUserStepsService.currentStepId;

    /**
     * Whether a draft api async operation is underway
     */
    protected isDraftApiLoading = this.draftApiService.isLoading;

    /**
     * Whether a local async operation is underway
     */
    protected isLoading = this.createUserStepsService.isLoading;

    /** True while Next waits for the email availability check to finish. */
    protected isCheckingEmail = signal<boolean>(false);

    /**
     * Computes the stepper configuration while disabling clicks during draft save/load operations.
     * Also hides descriptions to maintain a cleaner stepper UI.
     *
     * Prevents users from clicking on other steps during a save/load operation.
     */
    public stepperConfig = computed((): StepperConfig => {
        return {
            ...DEFAULT_STEPPER_CONFIG,
            clickable: !this.isLoading() && !this.isDraftApiLoading(),
            showDescriptions: false,
        };
    });

    /**
     * Current step sub steps config
     * @see components\constants
     */
    protected currentStepSubStepConfig = STEPPER_CONFIGS.sub;

    /**
     * Helper to retrieve the current step's sub-steps for the stepper. Returns null if none
     */
    protected getCurrentStepSubSteps = computed(() => {
        // We also need to update how many sub-steps we have in the current step
        const stepSubSteps = this.stepsSubSteps()[this.currentStepId()];
        return stepSubSteps;
    });

    /**
     * Constructor to set the number of substeps based on the current step
     */
    constructor() {
        try {
            document.documentElement.classList.toggle(
                'dark',
                window.localStorage.getItem('nctv_theme') === 'dark',
            );
        } catch {
            /* storage unavailable */
        }

        // Register the sub-steps map once so the service knows sub-step counts
        // for ALL steps upfront (needed for flicker-free goPrevStep navigation)
        this.createUserStepsService.registerStepSubSteps(this.stepsSubSteps());

        /**
         * Preload the cities/state dataset as soon as the create-user flow opens so that
         * the `City` autocomplete in the input-information step has data ready on first view.
         */
        this.cityService
            .getCities()
            .pipe(first())
            .subscribe({
                next: () => {},
                error: (error) => {
                    console.error('Error preloading cities for create-user flow:', error);
                },
            });
    }

    /**
     * On previous button click
     */
    public goPrev(): void {
        const currentStepId = this.currentStepId();
        const currentStepIndex = this.currentStepIndex();

        if (currentStepIndex === 0) {
            this.backToUsers();
            return;
        }

        if (currentStepIndex === 1) {
            this.pendingStepNavigationIndex.set(0);
            this.showBackToStepOneModal.set(true);
            return;
        }

        if (currentStepId === CreateUserComponent.CREATE_TERRITORY_STEP_ID) {
            if (this.currentSubStepIndex() > 0) {
                this.createUserStepsService.goPrevSubStep();
                return;
            }
        }

        if (currentStepIndex > 0) {
            const isComplete = this.createUserStepsService.isCurrentStepComplete();
            this.createUserStepsService.setStepError(currentStepId, !isComplete);
            this.createUserStepsService.goPrevStep();
        }
    }

    /**
     * On next button click
     */
    public async goNext(): Promise<void> {
        const currentStepIndex = this.currentStepIndex(); // Zero-based indexing, 0 for create-new-user (select user to create) and so on
        const currentStepId = this.currentStepId(); // Eg. input-information | select-dealer

        if (currentStepIndex < this.createUserSteps().length - 1) {
            // If we're in the input-information step, validate form fields and proceed to the next step if valid
            if (currentStepId === CreateUserComponent.INPUT_INFORMATION_STEP_ID) {
                const inputInformationComponent = this.inputInformationComponentRef();
                if (inputInformationComponent) {
                    inputInformationComponent.validateInformationForm();
                    const form = inputInformationComponent.form();
                    if (form.pending) {
                        this.isCheckingEmail.set(true);
                        await firstValueFrom(
                            form.statusChanges.pipe(filter((status) => status !== 'PENDING')),
                        );
                        this.isCheckingEmail.set(false);
                    }
                    if (form.valid) {
                        inputInformationComponent.saveInformation();
                        this.createUserStepsService.setStepError(currentStepId, false);
                    }
                }
            } else if (currentStepId === CreateUserComponent.SELECT_DEALER_STEP_ID) {
                const selectDealerComponent = this.selectDealerComponentRef();
                if (selectDealerComponent) {
                    const hasSelectedDealers = selectDealerComponent.validateSelectDealer();
                    if (hasSelectedDealers) {
                        selectDealerComponent.saveInformation();
                        this.createUserStepsService.setStepError(currentStepId, false);
                    }
                }
            } else if (currentStepId === CreateUserComponent.CREATE_TERRITORY_STEP_ID) {
                await this.validateCreateTerritoryStep();
            }
        } else {
            await this.createUser();
        }
    }

    /**
     * Handles the step click event from the stepper component.
     *
     * @param step - The step click event containing the index of the clicked step
     *
     * @remarks
     * Navigation is only permitted to steps that have been previously visited.
     * This prevents the user from jumping ahead to incomplete steps while
     * still allowing free navigation to any already-visited step.
     *
     * @example
     * // User is on Step 3, lastVisitedStepIndex = 3
     * handleStepClick({ index: 1 }) // ✅ allowed - step 1 was previously visited
     * handleStepClick({ index: 4 }) // ❌ blocked - step 4 has not been visited yet
     */
    protected handleStepClick(step: StepClickEvent): void {
        const currentStepId = this.currentStepId();
        const currentStepIndex = this.currentStepIndex();

        // 1). Navigate to the specific step, ONLY if the last visited step index is greater than or equal to the step.index
        if (this.lastVisitedStepIndex() >= step.index && step.index !== currentStepIndex) {
            if (currentStepIndex > 0 && step.index === 0) {
                this.pendingStepNavigationIndex.set(step.index);
                this.showBackToStepOneModal.set(true);
                return;
            }

            const isComplete = this.createUserStepsService.isCurrentStepComplete();
            this.createUserStepsService.setStepError(currentStepId, !isComplete);
            this.createUserStepsService.goToStepIdx(step.index);
        }
    }

    /**
     * Handles the step click event from the stepper component for the sub-step part
     *
     * @remarks
     * Checks if the current step has sub-steps.
     * If `true`, we then check the following:
     * - Check if the current sub step idx is less than total current steps,
     * we then validate the current sub-step data before proceeding to the next sub-step
     * - Otherwise, we go to the prev sub-step
     */
    protected handleSubStepClick(): void {
        const stepsSubsStepMap = this.createUserStepsService.stepsSubStepsMap();
        const currentStepId = this.createUserStepsService.currentStepId();
        const currentSubStepIdx = this.createUserStepsService.currentSubStepIndex();

        // Try to get it if the current step id is present in the steps sub steps map
        if (
            stepsSubsStepMap &&
            stepsSubsStepMap.hasOwnProperty(currentStepId) &&
            stepsSubsStepMap[currentStepId]
        ) {
            const totalSubStepsForCurrentStep = stepsSubsStepMap[currentStepId];
            // If we're going forward, we validate the current sub step data if it satisfies our validator
            if (currentSubStepIdx < totalSubStepsForCurrentStep) {
                this.validateCreateTerritoryStep();
            } else {
                this.createUserStepsService.goPrevSubStep();
            }
        }
    }

    /**
     * Validates the create-territory step based on the current sub-step index.
     *
     * @returns {Promise<void>}
     *
     * @remarks
     * This method handles two sub-steps within the create-territory step:
     *
     * **Sub-step 0 (Draw Territory Map):**
     * - Triggers territory validation via `validateTerritory()`
     * - If the territory intersects with existing user territories, a modal is shown
     * - If required fields are missing, it is handled internally by the component
     * - If validation passes, `saveInformation()` is called to persist the territory data
     *
     * **Sub-step 1 (Name Territory):**
     * - Triggers name validation via `validateNameTerritory()`
     * - If valid, `saveTerritoryName()` is called to persist the territory name
     *
     * @note
     * This method exits early if `createTerritoryComponentRef` is not available
     * or if `saveInformation` is not a function — meaning the component has not
     * been initialized yet.
     */
    private async validateCreateTerritoryStep(): Promise<void> {
        const currentSubStepIdx = this.currentSubStepIndex();
        const createTerritoryComponent = this.createTerritoryComponentRef();

        if (typeof createTerritoryComponent?.saveInformation === 'function') {
            // If we're in the draw territory map sub-step. sub-step 0 (zero-indexed)
            if (currentSubStepIdx === 0) {
                this.draftApiService.setIsLoading(true);

                // Performs territory validation
                const result = await this.createTerritoryComponentRef()?.validateTerritory();

                this.draftApiService.setIsLoading(false);

                // If territory intersects with other user territories, show modal
                if (typeof result === 'boolean' && result) {
                    this.territoryService.setTerritoryIntersect(true);
                    this.territoryService.triggerTerritoryValidation();
                } else if (typeof result === 'object' && result.required) {
                    // It's handled in the component within the create territory step component itself
                    return;
                } else {
                    createTerritoryComponent.saveInformation();
                }
            } else {
                // If we're in the name territory sub-step. sub-step 1 (zero-indexed)
                const isValid = createTerritoryComponent?.validateNameTerritory();
                if (isValid) {
                    createTerritoryComponent.saveTerritoryName();
                    this.createUserStepsService.setStepError(this.currentStepId(), false);
                }
            }
        }
    }

    /**
     * Closes the back-to-step-one confirmation modal.
     */
    protected cancelBackToStepOneNavigation(): void {
        this.pendingStepNavigationIndex.set(null);
        this.showBackToStepOneModal.set(false);
    }

    /**
     * Confirms navigation back to Step 1.
     */
    protected confirmBackToStepOneNavigation(): void {
        const pendingStepIndex = this.pendingStepNavigationIndex();
        if (pendingStepIndex !== null) {
            // Reset stepper visual state when explicitly returning to Step 1.
            this.createUserStepsService.setValidStep();
            this.createUserSteps()
                .map((step) => step.id)
                .forEach((stepId) => this.createUserStepsService.setStepError(stepId, false));
            this.createUserStepsService.goToStepIdx(pendingStepIndex);
            this.createUserStepsService.clearDraft();
        }

        this.pendingStepNavigationIndex.set(null);
        this.showBackToStepOneModal.set(false);
    }

    /**
     * A listener that would be invoked when the user closes the window or refreshes the page
     *
     * Why I did this?
     *
     * Since in host revamped, they make network request on every field change, let's say the user changes the city selection,
     * they would trigger a network request to save that to the db, but that's too much network request given let's say you have 20 fields
     * on a single step, that's 20 network request, so I decided to make a network request only when the user clicks next or back
     * or when the user closes the window or refreshes the page
     *
     * Why I used navigator.sendBeacon instead of fetch
     *
     * @remarks
     * GPT it up as to why
     */

    @HostListener('window:beforeunload', ['$event'])
    public onBeforeUnload(event: Event): void {
        const draft = this.createUserStepsService.getDraft(this.selectedUserType()?.id!);
        // Check if it atleast has one value in it and if we should save the draft
        if (Object.keys(draft).length > 0 && this.shouldSaveDraft()) {
            this.saveDraft();
        }
    }

    /** We also want to save the draft when the user moves to another tab or window or gets out of focus */
    @HostListener('document:visibilitychange')
    public onVisibilityChange(): void {
        if (document.visibilityState === 'hidden') {
            if (this.shouldSaveDraft()) {
                this.saveDraft();
                this.createUserStepsService.setLastSyncedDraft(
                    this.createUserStepsService.getDraft(this.selectedUserType()?.id!),
                );
            }
        }
    }

    /**
     * Save draft partial or complete data to the backend. See comment above for more details.
     *
     * @remarks
     * Persists the current draft data to the backend.
     * This method is strategically triggered on page unload or visibility changes
     * to batch multiple field updates into a single network request.
     *
     * @returns {void}
     */
    private saveDraft(): void {
        const draft = this.createUserStepsService.getDraft(this.selectedUserType()?.id!);

        /**
         * FUTURE API IMPLEMENTATION:
         * When your backend is ready, use fetch with 'keepalive' to ensure
         * the request survives page refresh or closure.
         *
         * @example
         * fetch('http://localhost:3000/api/draft', {
         *   method: 'POST',
         *   body: JSON.stringify(draft),
         *   headers: { 'Content-Type': 'application/json' },
         *   keepalive: true
         * });
         */

        // CURRENT TEMPORARY MOCK (Synchronous so it works during refresh)
        this.draftApiService.saveToLocaleStorage(draft);
    }

    /**
     * Whether we call the saveToDraft method when the user moves to another tab or window or gets out of focus
     *
     * @description
     * Determines if the current draft state differs from the last persisted version.
     * This prevents redundant API calls by verifying that the user has actually
     * modified the form fields since the last successful sync.
     *
     * @returns {boolean} True if the draft is "dirty" (has unsaved changes), false otherwise.
     */
    private shouldSaveDraft(): boolean {
        const draft = this.createUserStepsService.getDraft(this.selectedUserType()?.id!);
        const lastSyncedDraft = this.createUserStepsService.lastSyncedDraft();
        return !isEqual(draft, lastSyncedDraft);
    }

    /**
     * Transforms raw wizard draft data into a structured payload for user creation.
     * * This method aggregates data from multiple wizard steps (`input-information`
     * and `select-dealer`), performs snake_case conversion on the
     * role type, and conditionally maps extra fields if the user role is 'dealer'.
     *
     * @private
     * @returns {CreateUserDTO} The formatted Data Transfer Object ready for the API request.
     * * @example
     * // If role is 'subDealer', clientType becomes 'sub_dealer'
     * // If role is 'dealer', clientInformation is populated.
     */
    private preparePayload(): CreateUserDTO {
        const role = this.selectedUserType()?.id as Exclude<UserRoles, 'none'>;
        const draft = this.createUserStepsService.getDraft(role) as any;

        const info = draft['input-information'] ?? {};
        const dealers = draft['select-dealer']?.selectedDealers ?? [];

        const payload: CreateUserDTO = {
            clientType: role.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`) as any,
            userDetails: {
                username: info.emailAddress, // Fallback to emailAddress as username
                emailAddress: info.emailAddress,
                firstName: info.firstName,
                lastName: info.lastName,
                contactNumber: info.contactNumber || info.contactPersonPhone,
                statusId: AcountStatus.ACTIVE, // Defaults to active status for new users
                password: info.password,
                passwordConfirmation: info.passwordConfirmation,
            },
        };

        // Populate clientInformation for dealers
        if (role === 'dealer') {
            payload.clientInformation = {
                businessName: info.businessName || '',
                region: info.region,
                state: info.state,
                city: citySelectionKeyToApiCityName(info.city),
                alias: info.dealerAlias,
                dateActivated: new Date().toISOString().split('T')[0],
                metadata: JSON.stringify({
                    contactPerson:
                        info.contactPerson ||
                        [info.firstName, info.lastName].filter(Boolean).join(' '),
                }),
            };
        }

        // The dealer's territory; its drawn shape is saved separately once the account exists
        const territory = draft['create-territory'];
        if (role === 'dealer' && territory?.territoryName) {
            payload.territory = {
                territoryName: territory.territoryName.trim(),
                region: info.region,
                state: territory.state || info.state,
                statusId: AcountStatus.ACTIVE,
                ...(territory.color
                    ? { metadata: JSON.stringify({ mapColor: territory.color }) }
                    : {}),
            };
        }

        // Map selected dealers to assignedDealers array (for sub-dealers, admins, etc.)
        if (dealers && dealers.length > 0) {
            payload.assignedDealers = dealers.map((d: any) => d.value);
        }

        return payload;
    }

    /**
     * Executes the end-to-end user creation process.
     * * This flow includes:
     * 1. Setting the global loading state.
     * 2. Checking for and uploading a profile picture via `FilestackService`.
     * 3. Preparing the `CreateUserDTO` payload from step drafts.
     * 4. Injecting uploaded image URLs into the payload metadata.
     * 5. Submitting the payload to the `UsersService`.
     * * On success, it resets the creation wizard state and navigates back to the user list.
     * On failure (either during upload or creation), it handles the error and stops the loader.
     * * @async
     * @private
     * @returns {Promise<void>} A promise that resolves when the upload phase is complete
     * and the creation request has been initiated.
     */
    private async createUser(): Promise<void> {
        this.submitError.set(null);
        if (!this.validatePasswordLength()) {
            return;
        }
        this.createUserStepsService.setIsLoading(true);

        try {
            // If no profile picture is uploaded, we prefil the profileUrls with default url
            const profileFile = this.createUserStepsService.profilePictureFile();

            let profilePictureUrls: { cdnUrl: string; s3Url: string } | null = null;

            if (profileFile) {
                profilePictureUrls = await this.filestackService.uploadFile(profileFile);
            } else {
                profilePictureUrls = {
                    cdnUrl: DEFAULT_USER_AVATAR,
                    s3Url: DEFAULT_USER_AVATAR,
                };
            }

            const payload = this.preparePayload();

            // Inject the uploaded CDN url into the userDetails structure.
            if (profilePictureUrls) {
                payload.userDetails.profilePicture = profilePictureUrls.cdnUrl;
                payload.userDetails.metadata = JSON.stringify(payload.userDetails.metadata || {});
            }

            this.usersService
                .createUser(payload)
                .pipe(switchMap((res) => this.saveTerritoryShape(res.data.userId, payload)))
                .subscribe({
                    next: () => {
                        this.createUserStepsService.setIsLoading(false);
                        this.submitError.set(null);
                        this.verificationEmail.set(payload.userDetails.emailAddress ?? '');
                        this.showVerificationLinkModal.set(true);
                    },
                    error: (err: unknown) => {
                        this.createUserStepsService.setIsLoading(false);
                        const message = this.getCreateUserErrorMessage(err);
                        this.submitError.set(message);
                    },
                });
        } catch (error) {
            this.createUserStepsService.setIsLoading(false);
            const message = this.getCreateUserErrorMessage(error);
            this.submitError.set(message);
            console.error('Error during file upload:', error);
        }
    }

    /**
     * Saves the drawn territory shape of a newly created dealer.
     *
     * @remarks
     * `POST /api/users` takes the territory's name and state but not its shape, and its response
     * has no territory id. So the territory is looked up by owner (and created when the account
     * call did not create one), then the shape goes to `POST /api/territory-geo-boundaries`.
     * A failure here does not fail the account, which already exists.
     *
     * @param userId - Id of the created user.
     * @param payload - The payload the user was created with.
     * @returns Observable that completes once the shape is saved or skipped.
     */
    private saveTerritoryShape(userId: string, payload: CreateUserDTO): Observable<unknown> {
        const draft = this.createUserStepsService.getDraft('dealer') as Partial<DealerSteps>;
        const coordinates = draft['create-territory']?.coordinates ?? [];
        const territory = payload.territory;

        if (!territory || coordinates.length < 3) return of(null);

        return this.territoryApiService.getByOwnerId(userId).pipe(
            switchMap((existing) => {
                if (existing) return of(existing);

                return this.territoryApiService.create({
                    territoryName: territory.territoryName,
                    ownerId: userId,
                    region: territory.region,
                    state: territory.state,
                    statusId: territory.statusId,
                    metadata: territory.metadata,
                });
            }),
            switchMap((saved) =>
                this.territoryApiService.createBoundary({
                    territoryId: saved.territoryId,
                    boundaryGeo: toBoundaryGeo(coordinates),
                    label: saved.territoryName,
                }),
            ),
            catchError(() => of(null)),
        );
    }

    /**
     * Enforces password length limits before submit.
     */
    private validatePasswordLength(): boolean {
        const role = this.selectedUserType()?.id as Exclude<UserRoles, 'none'> | undefined;
        if (!role) return false;

        const draft = this.createUserStepsService.getDraft(role) as Record<string, unknown>;
        const information = (draft['input-information'] ?? {}) as Record<string, unknown>;
        const password = String(information['password'] ?? '');
        const passwordConfirmation = String(information['passwordConfirmation'] ?? '');

        if (
            password.length > CreateUserComponent.MAX_PASSWORD_LENGTH ||
            passwordConfirmation.length > CreateUserComponent.MAX_PASSWORD_LENGTH
        ) {
            this.submitError.set(
                `Password must not exceed ${CreateUserComponent.MAX_PASSWORD_LENGTH} characters.`,
            );
            return false;
        }

        return true;
    }

    /**
     * Best-effort message for failed create (BFF proxy may only return generic 400 text).
     */
    private getCreateUserErrorMessage(err: unknown): string {
        if (err instanceof HttpErrorResponse) {
            const body = err.error;
            if (typeof body === 'string' && body.trim()) {
                return body.trim();
            }
            if (body && typeof body === 'object') {
                const b = body as Record<string, unknown>;
                if (typeof b['detail'] === 'string') return b['detail'];
                if (typeof b['message'] === 'string') return b['message'];
                if (typeof b['errorDescription'] === 'string') return b['errorDescription'];
                const errs = b['errors'];
                if (Array.isArray(errs) && errs.length > 0) {
                    const first = errs[0];
                    if (typeof first === 'string') return first;
                    if (first && typeof first === 'object' && 'message' in first) {
                        return String((first as { message?: string }).message ?? 'Request failed');
                    }
                }
            }
            if (err.message) return err.message;
        }
        if (
            err &&
            typeof err === 'object' &&
            'message' in err &&
            typeof (err as Error).message === 'string'
        ) {
            return (err as Error).message;
        }
        return 'Could not create the user. Check your details and try again.';
    }

    /**
     * @protected
     * @description Navigates back to the users list page
     * @returns void
     */
    protected backToUsers(): void {
        this.router.navigate(['/users']);
    }

    /**
     * @public
     * @description Closes the verification link and success modal, clears drafts, and navigates to users list.
     * @returns void
     */
    public closeSuccessModal(): void {
        this.showVerificationLinkModal.set(false);
        this.createUserStepsService.clearDraft();
        this.createUserStepsService.setProfilePictureFile(null);
        this.router.navigate(['/users']);
    }
}
