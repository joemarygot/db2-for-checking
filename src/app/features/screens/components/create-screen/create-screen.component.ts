/** Angular Imports */
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
    Component,
    computed,
    DestroyRef,
    effect,
    inject,
    OnDestroy,
    OnInit,
    PLATFORM_ID,
    signal,
    untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { form } from '@angular/forms/signals';
import { Router } from '@angular/router';

/** Third Party Imports */
import {
    Button,
    ScreenTemplateDefinition,
    StepClickEvent,
    StepData,
    Stepper,
    StepperConfig,
} from '@ntv360/component-pantry';
import { finalize, map, switchMap } from 'rxjs';

/** Core Imports */
import { ApiScreen, ApiScreenType, CreateScreenDto, ScreensService } from '@core';

/** Layout Imports */
import { MainLayoutStore, SubNavbarService } from '@layouts/main-layout';

/** Shared Imports */
import { ConfirmationModalComponent } from '@shared';
import { UnsavedModalComponent } from '@shared/components';
import { ToastService } from '@shared/components/toast/toast.service';
import { SUB_STEPPER_CONFIG } from '@shared/constants/stepper.constant';
import { formatDateOnly } from '@shared/utils';

/** Local Imports */
import {
    CREATE_SCREEN_DEMO_LAST_STEP_LABEL,
    CREATE_SCREEN_DRAFT_STORAGE_KEY,
    CREATE_SCREEN_PRIMARY_BUTTON,
    CREATE_SCREEN_SECONDARY_BUTTON,
    CREATE_SCREEN_SECONDARY_TEXT_COLOR,
    CREATE_SCREEN_STEPS,
    createEmptyPublishDraft,
    createEmptyScreenSetup,
} from '@features/screens/constants/create-screen.constants';
import {
    CreateScreenDraft,
    CreateScreenPublishDraft,
    CreateScreenSetup,
    CreateScreenZoneAssignment,
    ScreenActionButton,
} from '@features/screens/interfaces';
import { CreateScreenContentsStore } from './create-screen-contents.store';
import { createScreenSetupSchema } from './create-screen-setup.schema';
import { AssignPlaylistStepComponent } from './steps/assign-playlist/assign-playlist.component';
import { PublishStepComponent } from './steps/publish/publish.component';
import { SetupStepComponent } from './steps/setup/setup.component';

/**
 * Create Screen page — the three-step Setup → Assign Playlist to Zones → Publish to Licenses
 * flow (NTV-680).
 *
 * @remarks
 * Owns the step drafts so Back keeps what was entered (UAC 2), and publishes the screen from the
 * last step.
 */
@Component({
    selector: 'app-create-screen',
    standalone: true,
    imports: [
        AssignPlaylistStepComponent,
        Button,
        ConfirmationModalComponent,
        PublishStepComponent,
        SetupStepComponent,
        Stepper,
        UnsavedModalComponent,
    ],
    providers: [CreateScreenContentsStore],
    templateUrl: './create-screen.component.html',
    styleUrl: './create-screen.component.scss',
    host: {
        class: 'block',
        '[class.create-screen-host--fill]': 'currentStep() === 0',
        '(window:beforeunload)': 'unloadNotification($event)',
        '(window:pagehide)': 'clearDraft()',
        '(window:keydown)': 'onKeydown($event)',
    },
})
export class CreateScreenComponent implements OnInit, OnDestroy {
    /** Router, used to leave the flow from step 1. */
    private router = inject(Router);

    /** Document, whose location is reloaded once the user confirms a reload. */
    private document = inject(DOCUMENT);

    /** Platform id, to touch `sessionStorage` in the browser only. */
    private platformId = inject(PLATFORM_ID);

    /** Screens API, which publishes the screen. */
    private screensService = inject(ScreensService);

    /** Toast for a failed publish. */
    private toastService = inject(ToastService);

    /** Destroy ref for subscription teardown. */
    private destroyRef = inject(DestroyRef);

    /** Sub-navbar, whose date this page hides. */
    private subNavbarService = inject(SubNavbarService);

    /** Zero-based index of the active step. */
    public currentStep = signal<number>(0);

    /** Progress bar look: the shared horizontal sub-stepper, labels only, clickable. */
    public readonly stepperConfig: StepperConfig = {
        ...SUB_STEPPER_CONFIG,
        clickable: true,
        showDescriptions: false,
        size: 'md',
    };

    /** Footer buttons: Back, then Proceed (Publish Screen on the last step). */
    public footerButtons = computed<ScreenActionButton[]>(() => [
        {
            action: 'back',
            label: 'Back',
            config: CREATE_SCREEN_SECONDARY_BUTTON,
            textColor: CREATE_SCREEN_SECONDARY_TEXT_COLOR,
            testId: 'create-screen-back',
        },
        {
            action: 'proceed',
            label: this.isLastStep() ? 'Publish Screen' : 'Proceed',
            config: CREATE_SCREEN_PRIMARY_BUTTON,
            disabled: !this.isCurrentStepValid(),
            loading: this.isPublishing(),
            modifier: this.isLastStep() ? 'wide' : undefined,
            testId: 'create-screen-proceed',
        },
    ]);

    /**
     * Steps shown in the progress bar; every step before the active one is completed. A demo
     * screen's last step is only a preview, so it is labelled that way.
     */
    public steps = computed<StepData[]>(() =>
        CREATE_SCREEN_STEPS.map((step, index) => ({
            ...step,
            label:
                this.isDemo() && index === CREATE_SCREEN_STEPS.length - 1
                    ? CREATE_SCREEN_DEMO_LAST_STEP_LABEL
                    : step.label,
            active: index === this.currentStep(),
            completed: index < this.currentStep(),
        })),
    );

    /** Whether the screen is marked as demo. */
    public isDemo = computed<boolean>(() => this.setupForm.isDemo().value());

    /** Whether the demo preview step is showing, which narrows the footer to its column. */
    public isDemoPreview = computed<boolean>(() => this.isDemo() && this.isLastStep());

    /** Draft behind the Setup step. */
    private setupModel = signal<CreateScreenSetup>(createEmptyScreenSetup());

    /** Setup step Signal Form. */
    public setupForm = form(this.setupModel, createScreenSetupSchema);

    /** Business name of the chosen dealer, kept so the picker can show it again after a refresh. */
    public dealerName = signal<string>('');

    /** Template picked in step 1, whose zones step 2 assigns playlists to. */
    public selectedTemplate = signal<ScreenTemplateDefinition | null>(null);

    /** Playlist assigned to each zone of the picked template, keyed by zone id. */
    public zoneAssignments = signal<Record<string, CreateScreenZoneAssignment>>({});

    /** Host, licenses and installation dates picked in step 3. */
    public publishDraft = signal<CreateScreenPublishDraft>(createEmptyPublishDraft());

    /** Whether the screen is being published. */
    public isPublishing = signal<boolean>(false);

    /** The published screen, which opens the success modal; `null` while it is closed. */
    public createdScreen = signal<ApiScreen | null>(null);

    /** Body of the success modal, naming the published screen. */
    public successMessage = computed<string>(
        () => `"${this.createdScreen()?.screenName ?? ''}" has been created and published.`,
    );

    /** Dealer whose playlists step 2 offers; empty for a demo screen, which isn't tied to one. */
    public assignDealerId = computed<string>(() =>
        this.setupForm.isDemo().value() ? '' : this.setupForm.dealerId().value(),
    );

    /** Whether the active step is the last one, where Proceed becomes Publish Screen. */
    public isLastStep = computed<boolean>(
        () => this.currentStep() === CREATE_SCREEN_STEPS.length - 1,
    );

    /** Whether the active step's required fields are filled, gating Proceed. */
    public isCurrentStepValid = computed<boolean>(() => this.isStepValid(this.currentStep()));

    /** Whether the unsaved-changes modal is open. */
    public showUnsavedModal = signal<boolean>(false);

    /** Resolves the pending route deactivation once the user answers the unsaved-changes modal. */
    private pendingDeactivationResolve: ((canLeave: boolean) => void) | null = null;

    /** Whether the user already confirmed leaving, so no further warning is shown. */
    private allowNavigationAway = false;

    /** Whether the open unsaved-changes modal was raised by a reload shortcut, not a route change. */
    private isReloadPending = false;

    public constructor() {
        this.restoreDraft();

        // Playlists, hosts and licenses belong to a dealer, so a different dealer (or switching to
        // a demo screen) drops the playlists assigned to the zones and the host choice. The
        // restored draft's dealer is the starting point, so a refresh doesn't clear it.
        let previousDealer = this.assignDealerId();
        effect(() => {
            const dealer = this.assignDealerId();
            untracked(() => {
                if (dealer !== previousDealer) {
                    this.zoneAssignments.set({});
                    this.publishDraft.set(createEmptyPublishDraft());
                }
                previousDealer = dealer;
            });
        });

        effect(() =>
            this.saveDraft({
                step: this.currentStep(),
                setup: this.setupModel(),
                dealerName: this.dealerName(),
                template: this.selectedTemplate(),
                assignments: this.zoneAssignments(),
                publish: this.publishDraft(),
            }),
        );
    }

    /**
     * Asks before the user leaves the page with entered data (route change, Back from step 1).
     *
     * @returns `true` to leave straight away, or a promise settled by the unsaved-changes modal.
     */
    public canDeactivate(): boolean | Promise<boolean> {
        if (!this.shouldWarnBeforeLeaving()) return true;

        return new Promise<boolean>((resolve) => {
            this.pendingDeactivationResolve?.(false);
            this.pendingDeactivationResolve = resolve;
            this.showUnsavedModal.set(true);
        });
    }

    /**
     * Throws the draft away without asking, for when the user must leave regardless (the session
     * has ended). Called by `canDeactivateGuard`.
     */
    public discardDraft(): void {
        this.showUnsavedModal.set(false);
        this.pendingDeactivationResolve = null;
        this.allowNavigationAway = true;
        this.clearDraft();
    }

    /**
     * Swaps the browser's reload prompt for the unsaved-changes modal when the reload shortcut
     * (F5, Ctrl/Cmd+R) is pressed with entries to lose.
     *
     * @param event - The `keydown` event.
     */
    public onKeydown(event: KeyboardEvent): void {
        const isReload =
            event.key === 'F5' ||
            ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'r');
        if (!isReload || !this.shouldWarnBeforeLeaving()) return;

        event.preventDefault();
        this.isReloadPending = true;
        this.showUnsavedModal.set(true);
    }

    /**
     * Relays the unsaved-changes modal's answer: reloads the page when it was raised by a reload
     * shortcut, otherwise settles the pending route deactivation.
     *
     * @param confirmed - `true` to leave and lose the entries, `false` to stay.
     */
    public onUnsavedModalConfirm(confirmed: boolean): void {
        this.showUnsavedModal.set(false);

        if (this.isReloadPending) {
            this.isReloadPending = false;
            if (confirmed) {
                this.allowNavigationAway = true;
                this.clearDraft();
                this.document.location.reload();
            }
            return;
        }

        if (confirmed) this.allowNavigationAway = true;
        this.pendingDeactivationResolve?.(confirmed);
        this.pendingDeactivationResolve = null;
    }

    /**
     * Shows the browser's own leave prompt on reload or tab close while entries would be lost.
     * Browsers don't allow a custom modal here.
     *
     * @param event - The `beforeunload` event.
     */
    public unloadNotification(event: BeforeUnloadEvent): void {
        if (!this.shouldWarnBeforeLeaving()) return;
        event.preventDefault();
        event.returnValue = true;
    }

    /**
     * Whether leaving now would lose entries: the user hasn't confirmed leaving, the screen isn't
     * published, and something has been entered.
     *
     * @returns `true` when a leave should be confirmed first.
     */
    private shouldWarnBeforeLeaving(): boolean {
        return !this.allowNavigationAway && !this.createdScreen() && this.hasUnsavedDraft();
    }

    /**
     * Whether anything worth warning about has been entered.
     *
     * @returns `true` when any field, the template, a zone playlist or the host is set.
     */
    private hasUnsavedDraft(): boolean {
        const setup = this.setupModel();
        const publish = this.publishDraft();
        return (
            !!setup.screenName.trim() ||
            !!setup.description.trim() ||
            !!setup.screenType ||
            !!setup.dealerId ||
            !!setup.templateId ||
            setup.isDemo ||
            !!this.selectedTemplate() ||
            Object.keys(this.zoneAssignments()).length > 0 ||
            !!publish.hostId ||
            publish.selectedLicenseIds.length > 0
        );
    }

    /** Sets the page breadcrumb and hides the sub-navbar date. */
    public ngOnInit(): void {
        queueMicrotask(() => MainLayoutStore.setBreadcrumb('Create Screen'));
        this.subNavbarService.setHideDate(true);
    }

    /** Clears the breadcrumb, brings the date back and drops the saved draft when the page is left. */
    public ngOnDestroy(): void {
        MainLayoutStore.clearBreadcrumb();
        this.subNavbarService.setHideDate(false);
        this.clearDraft();
    }

    /**
     * Restores the draft saved before a refresh. The user lands on the step they were on, or the
     * first step that no longer validates, so a half-restored draft can't skip ahead.
     */
    private restoreDraft(): void {
        if (!isPlatformBrowser(this.platformId)) return;

        try {
            const raw = sessionStorage.getItem(CREATE_SCREEN_DRAFT_STORAGE_KEY);
            if (!raw) return;

            const draft = JSON.parse(raw) as CreateScreenDraft;
            this.setupModel.set({ ...createEmptyScreenSetup(), ...draft.setup });
            this.dealerName.set(draft.dealerName ?? '');
            this.selectedTemplate.set(draft.template ?? null);
            this.zoneAssignments.set(draft.assignments ?? {});
            this.publishDraft.set({ ...createEmptyPublishDraft(), ...draft.publish });

            const lastStep = Math.min(draft.step ?? 0, CREATE_SCREEN_STEPS.length - 1);
            let step = 0;
            while (step < lastStep && this.isStepValid(step)) step++;
            this.currentStep.set(step);
        } catch {
            this.clearDraft();
        }
    }

    /**
     * Saves the draft so a refresh can restore it.
     *
     * @param draft - The current step, form values, template and assignments.
     */
    private saveDraft(draft: CreateScreenDraft): void {
        if (!isPlatformBrowser(this.platformId)) return;

        try {
            sessionStorage.setItem(CREATE_SCREEN_DRAFT_STORAGE_KEY, JSON.stringify(draft));
        } catch {
            // Storage full or unavailable (private mode); the draft just isn't kept.
        }
    }

    /**
     * Drops the saved draft, once the user leaves the flow. Also runs on `pagehide`, which only
     * fires once a reload or tab close actually goes ahead (not when the user cancels the browser's
     * leave prompt), so a confirmed reload starts from an empty form.
     */
    public clearDraft(): void {
        if (!isPlatformBrowser(this.platformId)) return;

        try {
            sessionStorage.removeItem(CREATE_SCREEN_DRAFT_STORAGE_KEY);
        } catch {
            // Storage unavailable (private mode); there is nothing to clear.
        }
    }

    /**
     * Keeps the picked template for step 2. Picking a different one drops the zone assignments,
     * which belonged to the old template's zones.
     *
     * @param template - The template picked in step 1.
     */
    public onTemplateChange(template: ScreenTemplateDefinition): void {
        if (this.selectedTemplate()?.id !== template.id) this.zoneAssignments.set({});
        this.selectedTemplate.set(template);
    }

    /**
     * Runs a footer button's action.
     *
     * @param action - `back` or `proceed`.
     */
    public onFooterAction(action: string): void {
        if (action === 'back') this.onBack();
        else this.onProceed();
    }

    /** Goes to the previous step, or back to the Screens page from step 1. */
    public onBack(): void {
        if (this.currentStep() === 0) {
            this.router.navigate(['/screens']);
            return;
        }
        this.currentStep.update((step) => step - 1);
    }

    /** Advances to the next step once the active one is valid; on the last step, publishes. */
    public onProceed(): void {
        if (!this.isCurrentStepValid() || this.isPublishing()) return;
        if (this.isLastStep()) {
            this.publish();
            return;
        }
        this.currentStep.update((step) => step + 1);
    }

    /**
     * Publishes the screen, then opens the success modal. A failure keeps the user here with what
     * they entered.
     *
     * @remarks Tag as Demo is UI only for now: a demo screen is not sent to the API, and the user
     * is told so instead.
     */
    private publish(): void {
        const template = this.selectedTemplate();
        if (!template) return;

        if (this.isDemo()) {
            this.toastService.info('Publishing demo screens is not available yet.', 'Demo screen');
            return;
        }

        const setup = this.setupModel();
        this.isPublishing.set(true);
        this.screensService
            .getScreenTypes()
            .pipe(
                map((types) => types.find((type) => type.name === setup.screenType)),
                switchMap((screenType) => {
                    if (!screenType) throw new Error(`Unknown screen type "${setup.screenType}"`);
                    return this.screensService.createScreen(
                        this.buildCreateScreenDto(screenType, template),
                    );
                }),
                finalize(() => this.isPublishing.set(false)),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (screen) => {
                    this.allowNavigationAway = true;
                    this.clearDraft();
                    this.createdScreen.set(screen);
                },
                error: () =>
                    this.toastService.error(
                        'The screen could not be published. Check your entries and try again.',
                        'Publish failed',
                    ),
            });
    }

    /** Closes the success modal and opens the new screen's page. */
    public onSuccessModalClose(): void {
        const screen = this.createdScreen();
        this.createdScreen.set(null);
        if (screen) this.router.navigate(['/screens', screen.screenId]);
    }

    /**
     * Builds the `POST /api/screens` body from the three steps' drafts. Every picked license
     * already exists (generated ones are created by the Generate License modal), so none is sent
     * as generated. A license without an installation date gets today's.
     *
     * @param screenType - The screen type chosen in step 1.
     * @param template - The template chosen in step 1, whose zones get the playlists.
     * @returns The screen with its zone playlists and licenses.
     */
    private buildCreateScreenDto(
        screenType: ApiScreenType,
        template: ScreenTemplateDefinition,
    ): CreateScreenDto {
        const setup = this.setupModel();
        const assignments = this.zoneAssignments();
        const publish = this.publishDraft();
        const dealerId = this.assignDealerId();
        const today = formatDateOnly(new Date());

        return {
            screenName: setup.screenName.trim(),
            description: setup.description || null,
            hostLocationId: publish.hostId || undefined,
            templateId: template.id,
            ownerId: dealerId || undefined,
            screenTypeId: screenType.screenTypeId,
            licenses: publish.selectedLicenseIds.map((licenseId) => ({
                licenseId,
                installDate: new Date(publish.installDates[licenseId] || today).toISOString(),
                isGenerated: false,
            })),
            zones: template.zones.map((zone) => ({
                templateZoneId: zone.id ?? zone.name,
                playlistId: assignments[zone.id ?? zone.name].playlistId,
            })),
        };
    }

    /**
     * Handles a progress bar click: backwards is always allowed, forwards only over valid steps.
     *
     * @param event - The stepper click event.
     */
    public onStepClick(event: StepClickEvent): void {
        if (event.index < this.currentStep()) {
            this.currentStep.set(event.index);
            return;
        }

        for (let i = 0; i < event.index; i++) {
            if (!this.isStepValid(i)) return;
        }

        this.currentStep.set(event.index);
    }

    /**
     * Whether a step's required input is complete.
     *
     * @param index - Zero-based step index.
     * @returns `true` when the step can be left forwards.
     */
    private isStepValid(index: number): boolean {
        switch (index) {
            case 0:
                return this.setupForm().valid();
            case 1: {
                const zones = this.selectedTemplate()?.zones ?? [];
                const assignments = this.zoneAssignments();
                return (
                    zones.length > 0 && zones.every((zone) => !!assignments[zone.id ?? zone.name])
                );
            }
            case 2: {
                // A demo screen isn't tied to a host; any other needs one, as the screen is created
                // at a host location. Licenses are optional (UAC 5d).
                if (this.setupForm.isDemo().value()) return true;
                return !!this.publishDraft().hostId;
            }
            default:
                return false;
        }
    }
}
