/** Angular Imports */
import { HttpErrorResponse } from '@angular/common/http';
import {
    Component,
    computed,
    DestroyRef,
    effect,
    inject,
    OnInit,
    signal,
    untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';

/** Third Party Imports */
import { Button, StepClickEvent, StepData, Stepper, StepperConfig } from '@ntv360/component-pantry';

/** Core Imports */
import {
    AuthService,
    CreateHostLicensesService,
    CreateHostStateService,
    CreateHostStepsService,
    CreateHostSubmitService,
    ScreenDetails,
} from '@core';

/** Shared Imports */
import { ConfirmationModalComponent } from '@shared/components';
import { DEFAULT_STEPPER_CONFIG, SVG_ICONS } from '@shared/constants';
import { Logger } from '@shared/utils';

/** Local Imports */
import { SubmitProgressModalComponent } from './components';
import {
    CreateHostStepComponent,
    CreateScreenComponent,
    ReviewInformationComponent,
    SetInstallationComponent,
} from './steps';

const stepsComponents = [
    CreateHostStepComponent,
    CreateScreenComponent,
    SetInstallationComponent,
    ReviewInformationComponent,
];

/**
 * Orchestrator for the host installation wizard.
 *
 * @description
 * Full-screen, sidebar-stepper page (mirrors the create-user flow) reached via `/hosts/create`.
 * Renders the active step component, drives the `ntv-stepper`, and gates prev/next navigation.
 * Per-step internals and validation arrive in later phases (6–9).
 *
 * @example
 * <app-create-host />
 */
/** Page title and sidebar label while the Choose Demo Screen sub-step shows. */
const DEMO_STEP_LABEL = 'Choose Demo Screen';

/** Page subtitle while the Choose Demo Screen sub-step shows. */
const DEMO_STEP_DESCRIPTION = 'Choose a demo category to automatically apply a template and playlist.';

@Component({
    selector: 'app-create-host',
    imports: [
        Stepper,
        Button,
        ConfirmationModalComponent,
        SubmitProgressModalComponent,
        ...stepsComponents,
    ],
    templateUrl: './create-host.component.html',
    styleUrl: './create-host.component.scss',
    providers: [CreateHostStepsService, CreateHostStateService, CreateHostLicensesService],
})
export class CreateHostComponent implements OnInit {
    /**
     * Step navigation engine driving the sidebar stepper.
     */
    private stepsService = inject(CreateHostStepsService);

    /**
     * In-memory wizard state shared by every step, provided per wizard instance.
     */
    private state = inject(CreateHostStateService);

    /**
     * Router used to leave the wizard back to the hosts list.
     */
    private router = inject(Router);

    /**
     * Auth service — source of the submission's owner id, and of the cross-tab /
     * session-expiry logout notice this wizard renders itself.
     *
     * @remarks
     * `protected` because `/hosts/create` sits outside `MainLayoutComponent`, so the
     * shell's notice modal never mounts here and the template must bind the signal.
     */
    protected authService = inject(AuthService);

    /** Submission runner — owns the upload → create-host pipeline and its progress signals. */
    private submitService = inject(CreateHostSubmitService);

    /** Teardown handle for the submission subscription. */
    private destroyRef = inject(DestroyRef);

    /** Whether the submission success modal is open. */
    protected showSuccessModal = signal<boolean>(false);

    /** Id of the freshly created host — drives the post-submit redirect to its detail page. */
    protected createdHostId = signal<string | null>(null);

    /** Whether the "Submit this host?" confirmation is open. */
    protected showSubmitConfirm = signal<boolean>(false);

    /** Success modal message: the new host's name followed by what was created. */
    protected successMessage = computed<string>(() => {
        const name = this.state.hostDetails().businessName?.trim();
        return `${name ? `<strong>${name}</strong>` : 'The host'} was added with its screen and installation schedule.`;
    });

    /** Submission error message, or `null` when the last submit didn't fail. */
    protected submitError = signal<string | null>(null);

    /**
     * Whether a submission is running — drives the blocking progress modal, which reads the
     * per-file figures off {@link CreateHostSubmitService} itself.
     */
    protected isSubmitting = computed<boolean>(() => this.submitService.phase() !== 'idle');

    /** Path to the shared SVG icon sprite. */
    protected spritePath = 'assets/icons/icons-sprite.svg';

    /** String-keyed lookup of sprite symbol ids. */
    protected icons = SVG_ICONS;

    /** localStorage key for the persisted theme preference (shared with the navbar). */
    private readonly themeStorageKey = 'nctv_theme';

    /** Whether dark mode is currently active. */
    protected isDarkMode = signal(this.resolveInitialDarkMode());

    constructor() {
        /**
         * Keep the screen name and description dependent on the host's business name:
         * whenever the business name changes, it overwrites both. Runs from the always-alive
         * orchestrator so it fires even while the Screen Details step isn't mounted. Tracks
         * the business name only (the screen writes are `untracked`), so a manual edit to
         * either field is preserved until the business name next changes.
         */
        effect(() => {
            const businessName = this.state.hostDetails().businessName?.trim();
            if (!businessName) return;
            untracked(() => {
                const screen = this.state.screenDetails();
                const patch: Partial<ScreenDetails> = {};
                if (screen.screenName !== businessName) patch.screenName = businessName;
                if (screen.description !== businessName) patch.description = businessName;
                if (Object.keys(patch).length) this.state.patchScreenDetails(patch);
            });
        });

        /**
         * Void the Step 4 confirmation whenever the draft it attests to changes, so a user
         * who ticks the box and then edits an earlier step has to re-confirm. Compares a
         * serialised snapshot rather than signal identity — the steps rewrite their slices
         * on mount, and an unchanged rewrite must not drop a valid confirmation.
         */
        let lastSnapshot = this.reviewSnapshot();
        effect(() => {
            const snapshot = this.reviewSnapshot();
            if (snapshot === lastSnapshot) return;
            lastSnapshot = snapshot;
            untracked(() => this.clearReviewConfirmation());
        });
    }

    /**
     * Serialised snapshot of every draft slice the confirmation attests to.
     *
     * @remarks
     * Licence ids are spread and sorted because `JSON.stringify` renders a `Set` as `{}`.
     * Zone contents go in as id fingerprints — a pending upload carries a `File`, which
     * serialises to `{}` and would hide every content change behind an identical string.
     *
     * @returns A stable string that changes only when the reviewed data changes.
     */
    private reviewSnapshot = computed<string>(() =>
        JSON.stringify({
            host: this.state.hostDetails(),
            logo: this.state.logo(),
            licenses: [...this.state.selectedLicenseIds()].sort(),
            installations: this.state.installationDates(),
            screen: this.state.screenDetails(),
            uploads: this.fingerprintByPlaylist(this.state.pendingUploads()),
            contents: this.fingerprintByPlaylist(this.state.selectedContents()),
        }),
    );

    /**
     * Reduces a playlist-keyed content record to sorted id lists, ordered by playlist id.
     *
     * @param groups - Content items keyed by playlist id.
     * @returns Playlist/id-list pairs, stable against insertion-order churn.
     */
    private fingerprintByPlaylist(groups: Record<string, { id: string }[]>): [string, string[]][] {
        return Object.entries(groups)
            .map<[string, string[]]>(([playlistId, items]) => [
                playlistId,
                items.map((item) => item.id).sort(),
            ])
            .sort(([a], [b]) => a.localeCompare(b));
    }

    /**
     * Drops both review confirmations and un-completes Step 4 in the sidebar stepper.
     *
     * @remarks
     * The step flag is cleared here rather than left to `ReviewInformationComponent`,
     * which is unmounted while the user edits an earlier step.
     *
     * @returns {void}
     */
    private clearReviewConfirmation(): void {
        const review = this.state.reviewConfirmation();
        if (!review.isConfirmationChecked && !review.isTerritoryConfirmationChecked.isChecked) {
            return;
        }
        this.state.clearReviewConfirmation();
        this.stepsService.setStepCompleted('review-information', false);
    }

    /**
     * Applies the persisted theme once the wizard mounts.
     *
     * @returns {void}
     */
    public ngOnInit(): void {
        this.applyDarkMode(this.isDarkMode());
    }

    /**
     * Toggles dark mode, applies the `dark` class on `<html>`, and persists the choice.
     *
     * @returns {void}
     */
    public toggleTheme(): void {
        const next = !this.isDarkMode();
        this.isDarkMode.set(next);
        this.applyDarkMode(next);
        try {
            window.localStorage.setItem(this.themeStorageKey, next ? 'dark' : 'light');
        } catch {
            /* storage unavailable */
        }
    }

    /**
     * Resolves the initial dark-mode state from `localStorage`, falling back to OS preference.
     *
     * @returns `true` when dark mode should be active.
     */
    private resolveInitialDarkMode(): boolean {
        try {
            const stored = window.localStorage.getItem(this.themeStorageKey);
            if (stored === 'dark') return true;
            if (stored === 'light') return false;
        } catch {
            /* storage unavailable */
        }
        return (
            typeof window !== 'undefined' &&
            !!window.matchMedia?.('(prefers-color-scheme: dark)').matches
        );
    }

    /**
     * Toggles the `dark` class on `<html>` so Tailwind dark-mode utilities apply globally.
     *
     * @param enabled - True to enable dark mode.
     * @returns {void}
     */
    private applyDarkMode(enabled: boolean): void {
        if (typeof document === 'undefined') return;
        document.documentElement.classList.toggle('dark', enabled);
    }

    /** All wizard steps with their status flags. */
    protected steps = this.stepsService.steps;

    /** Zero-based index of the active step. */
    protected currentStepIndex = this.stepsService.currentStepIndex;

    /** Furthest visited step index — gates forward click-navigation. */
    protected lastVisitedStepIndex = this.stepsService.lastVisitedStepIndex;

    /**
     * Steps for the sidebar stepper: a visited-but-incomplete step is flagged red once the
     * user has moved away from it. The active step is never reddened — filling it in (touching
     * fields) must not turn its own stepper marker red mid-edit.
     */
    protected stepperSteps = computed<StepData[]>(() => {
        const steps = this.stepsService.steps();
        const current = this.stepsService.currentStepIndex();
        const lastVisited = this.stepsService.lastVisitedStepIndex();
        const isDemo = this.isChoosingDemo();
        return steps.map((step, index) => ({
            ...step,
            label: isDemo && step.id === 'create-screen' ? DEMO_STEP_LABEL : step.label,
            error: index !== current && index <= lastVisited && !step.completed,
        }));
    });

    /** Active step id, drives the `@switch` body. */
    protected currentStepId = this.stepsService.currentStepId;

    /** Whether the Choose Demo Screen sub-step of Create Screen is showing. */
    protected isChoosingDemo = computed<boolean>(
        () =>
            this.stepsService.currentStepId() === 'create-screen' &&
            this.stepsService.createScreenSubStep() === 'choose-demo',
    );

    /** Active step label — drives the page header title. */
    protected currentStepLabel = computed<string>(() =>
        this.isChoosingDemo() ? DEMO_STEP_LABEL : this.stepsService.currentStepLabel(),
    );

    /** Active step description — drives the page header subtitle. */
    protected currentStepDescription = computed(() =>
        this.isChoosingDemo() ? DEMO_STEP_DESCRIPTION : this.stepsService.currentStep().description,
    );

    /** Active Step 1 sub-step (search vs manual form). */
    protected createHostSubStep = this.stepsService.createHostSubStep;

    /** Whether an async operation is underway. */
    protected isLoading = this.stepsService.isLoading;

    /**
     * Whether a Previous action is available: any step past the first, or the
     * manual-form sub-step of Step 1 (which steps back to the search sub-step).
     */
    protected canGoPrev = computed<boolean>(
        () =>
            this.currentStepIndex() > 0 ||
            (this.currentStepId() === 'create-host' && this.createHostSubStep() === 'create-host'),
    );

    /**
     * Stepper configuration; disables click-navigation while loading.
     */
    protected stepperConfig = computed<StepperConfig>(() => ({
        ...DEFAULT_STEPPER_CONFIG,
        clickable: !this.isLoading(),
        showDescriptions: false,
    }));

    /**
     * Advances to the next step, or submits on the last step.
     *
     * @returns {void}
     */
    public goNext(): void {
        if (this.stepsService.isLastStep()) {
            this.showSubmitConfirm.set(true);
            return;
        }

        // Step 1: advance the search sub-step to the form before leaving the step.
        if (
            this.currentStepId() === 'create-host' &&
            this.stepsService.createHostSubStep() === 'search-host'
        ) {
            // Dealer is required before moving on — flag the field (red) via validationTick.
            if (!this.state.hostDetails().dealerId) {
                this.stepsService.requestValidation();
                return;
            }
            // An unresolved city is only a warning (shown when the location was selected) —
            // it doesn't block advancing; the City can be set on the form.
            this.stepsService.setCreateHostSubStep('create-host');
            return;
        }

        // Block Next while the host-details form is incomplete — surfaces the field errors
        // (e.g. "City not found") via validationTick.
        if (this.currentStepId() === 'create-host' && !this.stepsService.currentStepCompleted()) {
            this.stepsService.requestValidation();
            return;
        }

        // Step 2: advance the details sub-step to Assign Playlist before leaving the step.
        if (this.currentStepId() === 'create-screen') {
            if (this.stepsService.createScreenSubStep() === 'choose-demo') {
                if (this.stepsService.selectedDemoId()) this.stepsService.confirmDemo();
                else this.stepsService.requestValidation();
                return;
            }

            if (this.stepsService.createScreenSubStep() === 'screen-details') {
                // Block while the screen-details form (name/description/type/template) is
                // incomplete — flags the fields via validationTick.
                if (!this.stepsService.currentStepCompleted()) {
                    this.stepsService.requestValidation();
                    return;
                }
                this.stepsService.setCreateScreenSubStep('assign-playlist');
                return;
            }

            // Assign Playlist sub-step: block until every zone has an assigned playlist —
            // reveals the per-zone "Playlist is required" errors and toast via validationTick.
            if (!this.stepsService.currentStepCompleted()) {
                this.stepsService.requestValidation();
                return;
            }
        }

        // Step 3: block Next until every license has an installation date — reveals the
        // per-row "Installation date is required" errors and toast via validationTick.
        if (
            this.currentStepId() === 'set-installation' &&
            !this.stepsService.currentStepCompleted()
        ) {
            this.stepsService.requestValidation();
            return;
        }

        this.stepsService.goNextStep();
    }

    /**
     * Submits the wizard: uploads any deferred content blobs, assembles the
     * `POST /api/hosts` payload from all four steps, and creates the host.
     *
     * @remarks
     * The user stays on the wizard for the whole run — the progress modal covers the upload
     * and create legs, and only the real response opens the success modal. A run the user
     * cancels from that modal completes without emitting, so the wizard is simply handed
     * back untouched.
     *
     * @returns {void}
     */
    private submitHost(): void {
        // A submission is already running — don't start a duplicate.
        if (this.submitService.phase() !== 'idle') return;

        this.stepsService.setIsLoading(true);

        this.submitService
            .submit({
                payload: {
                    hostDetails: this.state.hostDetails(),
                    searchHostPlace: this.state.searchHostPlace(),
                    logo: this.state.logo(),
                    selectedLicenseIds: this.state.selectedLicenseIds(),
                    installationDates: this.state.installationDates(),
                    screenDetails: this.state.screenDetails(),
                    createdPlaylists: this.state.createdPlaylists(),
                },
                pendingUploads: this.state.pendingUploads(),
                selectedContents: this.state.selectedContents(),
                dealerId: this.state.hostDetails().dealerId,
                ownerId: this.authService.user()?.data?.userId ?? '',
                // Marks each blob as persisted so a retry after a rejected submit skips it.
                onUploaded: (playlistId, uploadId, content) =>
                    this.state.markPendingUploadUploaded(playlistId, uploadId, content),
            })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (host) => {
                    this.stepsService.setIsLoading(false);
                    this.createdHostId.set(host?.hostLocationId ?? null);
                    this.showSuccessModal.set(true);
                },
                error: (error: unknown) => {
                    this.stepsService.setIsLoading(false);
                    const body = error instanceof HttpErrorResponse ? error.error : error;
                    Logger.error('CreateHostComponent', 'Failed to create host:', body);
                    this.submitError.set(this.resolveErrorMessage(error));
                },
                // Also covers a cancelled run, which completes without ever emitting a host.
                complete: () => this.stepsService.setIsLoading(false),
            });
    }

    /**
     * Extracts a user-facing message from a failed submission.
     *
     * @param error - The thrown error.
     * @returns The message shown in the error modal.
     */
    private resolveErrorMessage(error: unknown): string {
        if (error instanceof HttpErrorResponse) {
            const body = error.error as { message?: string | string[] } | null;
            const message = Array.isArray(body?.message) ? body?.message.join(', ') : body?.message;
            if (message) return message;
        }
        return 'Something went wrong while creating the host. Please try again.';
    }

    /**
     * Leaves the wizard for the new host's detail page once the success modal is dismissed,
     * falling back to the hosts list when the response carried no host id.
     *
     * @returns {void}
     */
    public onSubmitSuccessClose(): void {
        this.showSuccessModal.set(false);
        this.backToHosts();
    }

    /**
     * Confirms the "Submit this host?" dialog and starts the submission.
     *
     * @returns {void}
     */
    public onSubmitConfirm(): void {
        this.showSubmitConfirm.set(false);
        this.submitHost();
    }

    /**
     * Dismisses the "Submit this host?" dialog and stays on the review step.
     *
     * @returns {void}
     */
    public onSubmitCancel(): void {
        this.showSubmitConfirm.set(false);
    }

    /**
     * Dismisses the submission error modal, leaving the wizard state intact for a retry.
     *
     * @returns {void}
     */
    public onSubmitErrorClose(): void {
        this.submitError.set(null);
    }

    /**
     * Returns to the previous step.
     *
     * @returns {void}
     */
    public goPrev(): void {
        // Within Step 1, the manual form steps back to the search sub-step first.
        if (
            this.currentStepId() === 'create-host' &&
            this.stepsService.createHostSubStep() === 'create-host'
        ) {
            this.stepsService.setCreateHostSubStep('search-host');
            return;
        }

        // Within Step 2, Assign Playlist and Choose Demo Screen step back to the details first.
        if (
            this.currentStepId() === 'create-screen' &&
            this.stepsService.createScreenSubStep() !== 'screen-details'
        ) {
            this.stepsService.setCreateScreenSubStep('screen-details');
            return;
        }

        this.stepsService.goPrevStep();
    }

    /**
     * Handles a sidebar step click, navigating only to already-visited steps and never
     * forward past a step that is still incomplete.
     *
     * @param step - The step click event from the stepper.
     * @returns {void}
     */
    public handleStepClick(step: StepClickEvent): void {
        if (step.index === this.currentStepIndex()) return;

        // Every step depends on the dealer — with none chosen, block leaving Step 1 and
        // flag the empty Dealer field (red) via validationTick.
        if (step.index !== 0 && !this.state.hostDetails().dealerId) {
            this.stepsService.requestValidation();
            return;
        }

        // Never jump ahead of the furthest step reached.
        if (step.index > this.lastVisitedStepIndex()) return;

        // Going back is always allowed; going forward stops at the first step still
        // missing required fields, so clearing a field on an already-visited step
        // re-locks everything after it.
        const target = this.resolveForwardTarget(step.index);
        if (target === this.currentStepIndex()) {
            this.stepsService.requestValidation();
            return;
        }

        this.stepsService.goToStepIdx(target);
    }

    /**
     * Clamps a forward step-click target to the first incomplete step along the way.
     *
     * @param index - The step index the user clicked.
     * @returns The clicked index when every step in between is complete, otherwise the
     * index of the first incomplete step (which may be the current one).
     */
    private resolveForwardTarget(index: number): number {
        const current = this.currentStepIndex();
        if (index <= current) return index;

        const steps = this.steps();
        for (let i = current; i < index; i++) {
            if (!steps[i].completed) return i;
        }
        return index;
    }

    /**
     * Leaves the wizard and returns to the hosts list.
     *
     * @returns {void}
     */
    public backToHosts(): void {
        this.router.navigate(['/hosts']);
    }

    /**
     * Opens the saved-drafts panel.
     *
     * @remarks
     * Placeholder — the button it backs is hidden, and no drafts API is wired up.
     *
     * @returns {void}
     */
    public openDrafts(): void {
        /* no-op */
    }
}
