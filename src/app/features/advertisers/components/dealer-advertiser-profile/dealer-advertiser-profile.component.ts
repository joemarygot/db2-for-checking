/** Angular Imports */
import {
    afterNextRender,
    AfterViewInit,
    Component,
    computed,
    DestroyRef,
    effect,
    inject,
    Injector,
    linkedSignal,
    OnDestroy,
    signal,
    TemplateRef,
    viewChild,
} from '@angular/core';
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map, Observable } from 'rxjs';

/** Third Party Imports */
import { Button, Modal, Skeleton, TableStateEvent, Tabs } from '@ntv360/component-pantry';

/** Core Imports */
import { AuthService } from '@core';
import {
    AdvertiserProofReportDto,
    ApiAdvertiserProfile,
    ApiAdvertiserProofReport,
} from '@core/services/advertisers/advertisers.interface';
import { AdvertisersService } from '@core/services/advertisers/advertisers.service';

/** Shared Imports */
import { NtvTableCellDirective, TableComponent, ToastService } from '@shared';
import { SVG_ICONS } from '@shared/constants/svg-icons.constants';
import { formatDateOnly, withLoading } from '@shared/utils';

/** Layout Imports */
import { SubNavbarService } from '@layouts/main-layout/components/sub-navbar/sub-navbar.service';
import { MainLayoutStore } from '@layouts/main-layout/main-layout.store';

/** Local Imports */
import { DealerMediaStore } from '@features/media-library/services/dealer-media.store';
import {
    ADVERTISER_HISTORY_COLUMNS,
    ADVERTISER_PROFILE_TABS,
} from '../../constants/advertiser-profile.constants';
import { AdvertiserSuggestionKey } from '../../interfaces/dealer-advertisers.interfaces';
import {
    advertiserSuggestions,
    externalLinkHref,
    formatAdvertiserDate,
    formatMonthDay,
    formatTimeAgo,
    socialPlatformInitials,
    socialPlatformName,
    sortTableRows,
} from '../../utils/dealer-advertisers.util';
import {
    AdvertiserFormModalComponent,
    AdvertiserFormValue,
} from '../advertiser-form-modal/advertiser-form-modal.component';
import { AdvertiserMediaUploadComponent } from '../advertiser-media-upload/advertiser-media-upload.component';
import { ProofReportPreviewComponent } from '../proof-report-preview/proof-report-preview.component';
import { ProofReportRequestModalComponent } from '../proof-report-request-modal/proof-report-request-modal.component';
import { ProspectRequestModalComponent } from '../prospect-request-modal/prospect-request-modal.component';
import { AdvertiserContentComponent } from './tabs/advertiser-content/advertiser-content.component';
import { AdvertiserDeliveryComponent } from './tabs/advertiser-delivery/advertiser-delivery.component';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/** Position of the History tab. */
const HISTORY_TAB_INDEX: number = ADVERTISER_PROFILE_TABS.findIndex((tab) => tab.key === 'history');

/** How long the report ready toast stays, in milliseconds. */
const REPORT_READY_TOAST_MS = 15_000;

/** Which pop-up of the profile is open. */
type ProfileDialog = 'modify' | 'restore' | 'prospect' | 'details' | 'hosts' | 'dealers' | null;

/** Kinds of cards shown in the Suggestions tab. */
type AdvertiserSuggestionCardKey =
    'prospect' | 'match' | Exclude<AdvertiserSuggestionKey, 'website' | 'social'>;

/** Single advertiser page: who they are, what needs attention, proof, content and history. */
@Component({
    selector: 'app-dealer-advertiser-profile',
    standalone: true,
    imports: [ModalCloseComponent, 
        AdvertiserContentComponent,
        AdvertiserDeliveryComponent,
        AdvertiserFormModalComponent,
        Button,
        AdvertiserMediaUploadComponent,
        Modal,
        NtvTableCellDirective,
        ProofReportPreviewComponent,
        ProofReportRequestModalComponent,
        ProspectRequestModalComponent,
        RouterLink,
        Skeleton,
        TableComponent,
        Tabs,
    ],
    providers: [DealerMediaStore],
    templateUrl: './dealer-advertiser-profile.component.html',
    styleUrls: ['../_advertiser-dialog.scss', './dealer-advertiser-profile.component.scss'],
})
export class DealerAdvertiserProfileComponent implements AfterViewInit, OnDestroy {
    /** Button looks shared by the modal footers. */
    public modalButtons = MODAL_BUTTONS;

    /** Source of the profile and its actions. */
    private advertisersService = inject(AdvertisersService);

    /** Route of the page, for the advertiser id. */
    private route = inject(ActivatedRoute);

    /** Success and error messages. */
    private toastService = inject(ToastService);

    /** Id of the Prospect Analyzer toast on screen, so repeat clicks replace it. */
    private prospectToastId = '';

    /** Lets the page schedule work after the next render. */
    private injector = inject(Injector);

    /** Ends subscriptions with the component. */
    private destroyRef = inject(DestroyRef);

    /** Projects the play log time into the title bar. */
    private subNavbarService = inject(SubNavbarService);

    /** Title bar content. */
    private subNavBarContent = viewChild<TemplateRef<unknown>>('subNavBarContent');

    /** Ad upload flow, opened from the content suggestions. */
    private mediaUpload = viewChild(AdvertiserMediaUploadComponent);

    /** Tells whether an admin is looking. */
    private authService = inject(AuthService);

    /** Whether an admin is looking, who sees the assigned dealer and filters by user. */
    protected isAdminView = computed<boolean>(
        () => this.authService.isRoleReady() && !this.authService.isDealerScoped(),
    );

    /** Field the Modify pop-up scrolls to when it opens. */
    protected modifyFocus = signal<'address' | 'dealers' | null>(null);

    /** Path of the shared icon sprite. */
    protected spritePath = 'assets/icons/icons-sprite.svg';

    /** Shared icon names. */
    protected icons = SVG_ICONS;

    /** History columns. */
    protected historyColumns = ADVERTISER_HISTORY_COLUMNS;

    /** Formats dates. */
    protected formatDate = formatAdvertiserDate;

    /** Advertiser id from the address. */
    private advertiserId = toSignal(
        this.route.paramMap.pipe(map((params) => params.get('id') ?? '')),
        { initialValue: '' },
    );

    /** Days the plays cover. */
    protected range = signal<{ start: Date; end: Date }>({
        start: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
        end: new Date(),
    });

    /** Selected tab. */
    protected tabIndex = signal<number>(0);

    /** Open pop-up. */
    protected dialog = signal<ProfileDialog>(null);

    /** Whether the Play count chart shows on the Delivery tab. */
    protected showAnalytics = signal<boolean>(false);

    /** Whether the more-actions menu is open. */
    protected isMenuOpen = signal<boolean>(false);

    /** Whether the suggestion rules are being checked. */
    protected isScanning = signal<boolean>(false);

    /** Whether suggestions have been scanned; false right after an advertiser is created from ads. */
    protected hasScanned = signal<boolean>(
        (inject(Router).getCurrentNavigation()?.extras.state ?? history.state)?.[
            'suggestionsScanned'
        ] !== false,
    );

    /** Timer that ends the simulated suggestion check. */
    private scanTimer: ReturnType<typeof setTimeout> | undefined;

    /** Whether a save is running. */
    protected isSaving = signal<boolean>(false);

    /** Whether the pop-up asking for the report's days and goal is open. */
    protected isReportRequestOpen = signal<boolean>(false);

    /** Whether a proof report is being generated. */
    protected isGeneratingReport = signal<boolean>(false);

    /** Generated proof report shown in the preview pop-up; null while the pop-up is closed. */
    protected reportPreview = signal<ApiAdvertiserProofReport | null>(null);

    /** The profile for the picked days. */
    private resource = rxResource<
        ApiAdvertiserProfile,
        { id: string; from: string; to: string } | undefined
    >({
        params: () => {
            const id = this.advertiserId();
            return id
                ? {
                      id,
                      from: formatDateOnly(this.range().start),
                      to: formatDateOnly(this.range().end),
                  }
                : undefined;
        },
        stream: ({ params }) =>
            this.advertisersService.getProfile(params!.id, { from: params!.from, to: params!.to }),
    });

    /** Last loaded profile, kept while another period loads. */
    protected profile = signal<ApiAdvertiserProfile | null>(null);

    /** Whether a period or reload is in progress. */
    protected isLoading = computed<boolean>(() => this.resource.isLoading());

    /** Whether the profile could not be loaded. */
    protected hasError = computed<boolean>(
        () => !!this.resource.error() || (!this.isLoading() && !this.profile()),
    );

    /** Header details. */
    protected header = computed(() => {
        const profile = this.profile();
        if (!profile) return null;
        const { advertiser } = profile;
        const total = advertiser.locationCount ?? 0;
        const down = advertiser.downLocationCount ?? 0;

        return {
            name: advertiser.businessName,
            initials: advertiser.businessName
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((word) => word.charAt(0).toUpperCase())
                .join(''),
            logoUrl: advertiser.logoUrl || '',
            status: advertiser.isActive === false ? 'Inactive' : 'Active',
            category: advertiser.category || '—',
            since: formatAdvertiserDate(advertiser.createdAt),
            details: [
                { icon: 'phone', label: 'Phone', value: advertiser.phone || 'Not provided' },
                {
                    icon: 'location-pin-outline',
                    label: 'Location',
                    value:
                        [advertiser.address, advertiser.city, advertiser.state, advertiser.zip]
                            .filter(Boolean)
                            .join(', ') || 'Not provided',
                },
                {
                    icon: 'globe',
                    label: 'Website',
                    value: advertiser.website || 'Not provided',
                },
                {
                    icon: 'mail',
                    label: 'Email',
                    value: advertiser.email || 'Not provided',
                },
                { icon: 'ads', label: 'Category', value: advertiser.category || '—' },
                {
                    icon: 'calendar',
                    label: 'Advertiser since',
                    value: formatAdvertiserDate(advertiser.createdAt),
                },
            ],
            source: profile.lastAdTitle
                ? [
                      `Details updated from the ad “${profile.lastAdTitle}”`,
                      ...(profile.lastAdReadAt ? [formatMonthDay(profile.lastAdReadAt)] : []),
                  ].join(' · ')
                : '',
            alert: total
                ? {
                      isPlaying: !down,
                      title: down
                          ? `Not playing at ${down} of ${total} locations`
                          : `Playing at ${total} of ${total} locations`,
                  }
                : null,
        };
    });

    /** How long ago the play logs arrived, shown in the title bar. */
    protected logsAge = computed<string>(() => {
        const updatedAt = this.profile()?.logsUpdatedAt;
        return updatedAt ? `Play logs updated ${formatTimeAgo(updatedAt)}` : '';
    });

    /** Tabs with their counts. */
    protected tabs = computed<{ label: string }[]>(() => {
        const counts: Partial<Record<string, number>> = {
            content: this.profile()?.content.length ?? 0,
            opportunities: this.hasScanned() ? this.suggestionCards().length : 0,
        };
        return ADVERTISER_PROFILE_TABS.map((tab) => ({
            label: counts[tab.key] === undefined ? tab.label : `${tab.label} (${counts[tab.key]})`,
        }));
    });

    /** Key of the selected tab. */
    protected activeTab = computed(() => ADVERTISER_PROFILE_TABS[this.tabIndex()].key);

    /** Column and direction picked in the history table, cleared when the tab changes. */
    private historySort = linkedSignal<string, TableStateEvent | null>({
        source: () => this.activeTab(),
        computation: () => null,
    });

    /** History entries in the picked order. */
    protected historyRows = computed(() =>
        sortTableRows(this.profile()?.history ?? [], this.historySort()),
    );

    /** The Prospect Analysis request, or null when the dealer has not availed the service. */
    protected prospect = computed<{ label: string; isRequested: boolean } | null>(() => {
        const advertiser = this.profile()?.advertiser;
        if (!advertiser?.hasProspectAnalyzer) return null;
        if (this.isAdminView()) return { isRequested: false, label: 'Analyze Advertiser' };
        const requestedAt = advertiser.prospectRequestedAt;
        return {
            isRequested: !!requestedAt,
            label: requestedAt
                ? `Prospect Analysis requested ${formatMonthDay(requestedAt)}`
                : 'Request Prospect Analysis',
        };
    });

    /** Cards of the Suggestions tab. */
    protected suggestionCards = computed(() => {
        const profile = this.profile();
        if (!profile) return [];
        const { advertiser, hostMatches, locations } = profile;
        const cards: {
            key: AdvertiserSuggestionCardKey;
            tag: string;
            icon: string;
            title: string;
            text: string;
            actionLabel?: string;
            isDone?: boolean;
            hasDetails?: boolean;
            detailsLabel?: string;
        }[] = [];

        const suggestionKeys = new Set(advertiserSuggestions(advertiser).map(({ key }) => key));

        if (suggestionKeys.has('website') || suggestionKeys.has('social')) {
            cards.push({
                key: 'prospect',
                tag: 'Ad details suggestion',
                icon: 'lightbulb',
                title: 'Some online details are missing',
                text: this.isAdminView()
                    ? 'A website or social profile was not found in their ad content. Add the missing details or analyze the advertiser in the Prospect Analyzer for a deeper review.'
                    : 'A website or social profile was not found in their ad content. Add the missing details or request a Prospect Analysis for a deeper review.',
                actionLabel: this.prospect()?.label ?? '',
                isDone: this.prospect()?.isRequested,
                hasDetails: true,
                detailsLabel: 'View details',
            });
        }
        if (suggestionKeys.has('address')) {
            cards.push({
                key: 'address',
                tag: 'Profile suggestion',
                icon: 'location-pin-outline',
                title: 'Their business address is missing',
                text: 'Add the advertiser’s address so their profile is complete and location-based recommendations use the right area.',
                actionLabel: 'Add Address',
            });
        }
        if (suggestionKeys.has('content')) {
            cards.push({
                key: 'content',
                tag: 'Content suggestion',
                icon: 'folder-xmark',
                title: 'They have no active content',
                text: 'None of this advertiser’s content is currently scheduled in a playlist. Add approved content to a playlist to begin delivery.',
                actionLabel: 'Upload Content',
            });
        }
        if (suggestionKeys.has('stale')) {
            cards.push({
                key: 'stale',
                tag: 'Content suggestion',
                icon: 'clock',
                title: 'Their content may be getting stale',
                text: `Their active content has not been updated since ${formatAdvertiserDate(advertiser.lastContentUpdatedAt)}. Consider refreshing the creative to keep it current.`,
                actionLabel: 'Upload Content',
            });
        }
        if (hostMatches.length) {
            cards.push({
                key: 'match',
                tag: 'Host suggestion',
                icon: 'buildings',
                title: `${hostMatches.length} hosts may fit their audience`,
                text: `${
                    locations.length
                        ? `They play at ${locations.length} ${locations.length === 1 ? 'host' : 'hosts'}.`
                        : 'They don’t play at any hosts yet.'
                } These suggestions are nearby, suit their category and don’t show their ads yet.`,
                actionLabel: 'View Hosts',
            });
        }
        return cards;
    });

    /** Online-presence details shown on the Prospect suggestion. */
    protected prospectChecks = computed(() => {
        const profile = this.profile();
        if (!profile) return [];
        const socialCount = profile.advertiser.socialLinks?.length ?? 0;
        return [
            {
                isOk: !!profile.advertiser.website,
                text: profile.advertiser.website
                    ? 'Website found'
                    : 'Website not found in their ads',
            },
            {
                isOk: socialCount > 0,
                text: socialCount
                    ? `${socialCount} social profile${socialCount === 1 ? '' : 's'} found`
                    : 'Social profiles not found in their ads',
            },
        ];
    });

    /** Returns the platform name displayed on a saved social-link chip. */
    protected socialPlatform(link: string): string {
        return socialPlatformName(link);
    }

    /** Returns the short platform mark displayed on a saved social-link chip. */
    protected socialInitials(link: string): string {
        return socialPlatformInitials(link);
    }

    /** Returns the brand icon file for a saved social link, or null when there is none. */
    protected socialIcon(link: string): string | null {
        const icons: Record<string, string> = {
            Facebook: 'assets/icons/social/facebook.svg',
            YouTube: 'assets/icons/social/youtube.svg',
            Instagram: 'assets/icons/social/instagram.svg',
        };
        return icons[socialPlatformName(link)] ?? null;
    }

    /** Returns an absolute address for a saved social link. */
    protected socialHref(link: string): string {
        return externalLinkHref(link);
    }

    /** Entry that can be restored. */
    protected restorable = computed(
        () => this.profile()?.history.find((change) => change.restorablePhone) ?? null,
    );

    /** Keeps the profile and the title bar in step with the loaded data. */
    constructor() {
        MainLayoutStore.setBreadcrumb('Fetching...');
        effect(() => {
            if (this.resource.error()) {
                this.profile.set(null);
                MainLayoutStore.setBreadcrumb(this.advertiserId());
                return;
            }
            if (!this.resource.hasValue()) return;
            const value = this.resource.value();
            this.profile.set(value?.advertiser ? value : null);
            MainLayoutStore.setBreadcrumb(value?.advertiser?.businessName ?? this.advertiserId());
        });
    }

    /** Puts the play log time in the title bar. */
    public ngAfterViewInit(): void {
        const content = this.subNavBarContent();
        if (content) this.subNavbarService.setContent(content);
    }

    /** Clears the title bar and the breadcrumb. */
    public ngOnDestroy(): void {
        clearTimeout(this.scanTimer);
        this.subNavbarService.clearContent();
        MainLayoutStore.clearBreadcrumb();
    }

    /** Shows or hides the Play count chart. */
    protected toggleAnalytics(): void {
        this.showAnalytics.update((shown) => !shown);
    }

    /** Loads the profile again. */
    protected reload(): void {
        this.resource.reload();
    }

    /** Opens the Modify pop-up at the assigned dealer field. */
    protected editDealers(): void {
        this.open('modify');
        this.modifyFocus.set('dealers');
    }

    /**
     * Opens a pop-up and closes the actions menu.
     *
     * @param dialog - Pop-up to open.
     */
    protected open(dialog: ProfileDialog): void {
        this.isMenuOpen.set(false);
        this.modifyFocus.set(null);
        this.dialog.set(dialog);
    }

    /**
     * Orders the history table by the picked column.
     *
     * @param state - Sort and filter state of the table.
     */
    protected onHistorySort(state: TableStateEvent): void {
        this.historySort.set(state);
    }

    /** Opens the Suggestions tab and shows a short loading state while the rules run. */
    protected scanSuggestions(): void {
        this.isMenuOpen.set(false);
        this.tabIndex.set(ADVERTISER_PROFILE_TABS.findIndex((tab) => tab.key === 'opportunities'));
        this.isScanning.set(true);
        this.scanTimer = setTimeout(() => {
            this.hasScanned.set(true);
            this.isScanning.set(false);
        }, 1400);
    }

    /**
     * Opens the pop-up behind the "view" link of a suggestion card.
     *
     * @param key - Suggestion kind.
     */
    protected onDetails(key: AdvertiserSuggestionCardKey): void {
        this.open('details');
    }

    /** Opens the Delivery tab and scrolls to its table of locations. */
    protected seeLocations(): void {
        this.tabIndex.set(0);
        afterNextRender(
            () =>
                document
                    .querySelector('[data-testid="advertiser-delivery-main"]')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
            { injector: this.injector },
        );
    }

    /** Opens Upload Media for this advertiser. */
    protected openUpload(): void {
        this.mediaUpload()?.open();
    }

    /**
     * Runs the main button of a suggestion card.
     *
     * @param key - Suggestion kind.
     */
    protected onSuggestion(key: AdvertiserSuggestionCardKey): void {
        if (key === 'prospect') this.onProspect();
        if (key === 'address') {
            this.open('modify');
            this.modifyFocus.set('address');
        }
        if (key === 'content' || key === 'stale') {
            this.tabIndex.set(ADVERTISER_PROFILE_TABS.findIndex((tab) => tab.key === 'content'));
            this.openUpload();
        }
        if (key === 'match') this.open('hosts');
    }

    /**
     * Saves the edited advertiser.
     *
     * @param value - Form values.
     */
    protected save(value: AdvertiserFormValue): void {
        const {
            businessName,
            category,
            address,
            city,
            dealerId,
            email,
            latitude,
            logoUrl,
            longitude,
            phone,
            region,
            socialLinks,
            state,
            website,
            zip,
        } = value;
        this.isSaving.set(true);
        this.run(
            this.advertisersService
                .update(this.advertiserId(), {
                    businessName,
                    category,
                    address,
                    city,
                    dealerId,
                    email,
                    latitude: latitude ? Number(latitude) : undefined,
                    logoUrl,
                    longitude: longitude ? Number(longitude) : undefined,
                    phone,
                    region,
                    socialLinks,
                    state,
                    website,
                    zip,
                })
                .pipe(withLoading(this.isSaving)),
            'Changes saved',
        );
    }

    /** Reverts the phone number an ad replaced and shows the new history entry. */
    protected restore(): void {
        const change = this.restorable();
        if (!change) return;
        this.run(
            this.advertisersService.restoreChange(this.advertiserId(), change.changeId),
            `Phone reverted to ${change.restorablePhone}`,
            () => this.tabIndex.set(HISTORY_TAB_INDEX),
        );
    }

    /**
     * Generates the proof report for the asked days, showing a loading toast while it runs
     * and a success toast with a Preview Report action once it is ready.
     *
     * @param body - Days and play goal of the report.
     */
    protected generateReport(body: AdvertiserProofReportDto): void {
        const name = this.header()?.name;
        this.isReportRequestOpen.set(false);
        if (!name || this.isGeneratingReport()) return;
        this.isGeneratingReport.set(true);
        this.isMenuOpen.set(false);
        const loadingId = this.toastService.show({
            severity: 'info',
            loading: true,
            durationMs: 0,
            title: `Generating report for “${name}”`,
            message: 'Collecting play logs, locations and ads. This can take a few seconds.',
        });
        this.advertisersService
            .generateProofReport(this.advertiserId(), body)
            .pipe(withLoading(this.isGeneratingReport), takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (report) => {
                    this.toastService.dismiss(loadingId);
                    this.toastService.show({
                        severity: 'success',
                        durationMs: REPORT_READY_TOAST_MS,
                        title: 'Report generated',
                        message: `The Proof of Play Report for “${name}” is ready.`,
                        action: {
                            label: 'Preview Report',
                            handler: () => this.reportPreview.set(report),
                        },
                    });
                },
                error: () => {
                    this.toastService.dismiss(loadingId);
                    this.toastService.error('The report could not be generated. Please try again.');
                },
            });
    }

    /** Runs the Prospect item of the menu: admins analyze directly, dealers send a request. */
    protected onProspect(): void {
        if (!this.isAdminView()) {
            this.open('prospect');
            return;
        }
        this.isMenuOpen.set(false);
        if (this.prospectToastId) this.toastService.dismiss(this.prospectToastId);
        this.prospectToastId = this.toastService.info(
            'The Prospect Analyzer is not connected in this prototype.',
            'Analyze in Prospect Analyzer',
        );
    }

    /**
     * Sends a Prospect Analysis request to marketing.
     *
     * @param note - Note for marketing.
     */
    protected sendProspectRequest(note: string): void {
        this.isSaving.set(true);
        this.run(
            this.advertisersService
                .requestProspectAnalysis(this.advertiserId(), { note })
                .pipe(withLoading(this.isSaving)),
            'Prospect Analysis requested from marketing',
        );
    }

    /**
     * Runs an action, closes the pop-up, reports the result and reloads the profile.
     *
     * @param action - Request to run.
     * @param message - Success message.
     * @param onSuccess - What else to do once the request succeeds.
     */
    private run(action: Observable<unknown>, message: string, onSuccess?: () => void): void {
        action.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: () => {
                this.dialog.set(null);
                this.toastService.success(message);
                this.resource.reload();
                onSuccess?.();
            },
            error: () => this.toastService.error('That didn’t work. Please try again.'),
        });
    }
}
