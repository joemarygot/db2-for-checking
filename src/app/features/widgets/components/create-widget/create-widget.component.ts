/** Angular Imports */
import {
    Component,
    DestroyRef,
    ElementRef,
    OnDestroy,
    computed,
    effect,
    inject,
    input,
    signal,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DomSanitizer, SafeHtml, SafeResourceUrl } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';

/** Third Party Imports */
import { Button, Dropdown, DropdownOption } from '@ntv360/component-pantry';

/** Core Imports */
import { AuthService } from '@core';
import { DealerService } from '@core/services/dealer/dealer.service';
import {
    ApiWidgetFeed,
    ApiWidgetTemplate,
    CreateWidgetFeedDto,
    NewsProvider,
    WeatherBrandType,
    WeatherRegion,
    WeatherUnit,
    WidgetFeedSource,
    WidgetFeedType,
    WidgetKind,
} from '@core/services/widgets/widgets.interfaces';
import { WidgetsService } from '@core/services/widgets/widgets.service';

/** Layout Imports */
import { MainLayoutStore } from '@layouts/main-layout';

/** Shared Imports */
import {
    ConfirmationModalComponent,
    DealerDropdownComponent,
    ToastService,
} from '@shared/components';
import { WizardStepperComponent } from '@shared/components/wizard-stepper/wizard-stepper.component';
import { SVG_SPRITE_PATH } from '@shared/constants';
import { withLoading } from '@shared/utils';

/** Local Imports */
import {
    WEATHER_TEMPLATE_HEIGHT,
    WEATHER_TEMPLATE_WIDTH,
} from '../../constants/weather-template.constants';
import {
    CREATE_WIDGET_PLAIN_STEPS,
    CREATE_WIDGET_STEP_NAMES,
    CREATE_WIDGET_TEMPLATE_STEPS,
    NEWS_PREVIEW_HEADLINE,
    NEWS_PROVIDERS,
    WEATHER_MAX_DAYS,
    WEATHER_TEMPLATE_LAYOUTS,
    WEATHER_TEMPLATE_THEMES,
    WIDGET_BRAND_TEXT_MAX_LENGTH,
    WIDGET_CODE_PLACEHOLDER,
    WIDGET_DESCRIPTION_MAX_LENGTH,
    WIDGET_FEED_TYPES,
    WIDGET_KINDS,
    WIDGET_TEMPLATE_PAGE_SIZE,
    WIDGET_TITLE_MAX_LENGTH,
} from '../../constants/widgets.constants';
import {
    CreateWidgetStep,
    UiFeedTypeOption,
    UiSummaryRow,
    UiWidgetKind,
} from '../../interfaces/widgets.interfaces';
import { buildWeatherTemplateHtml } from '../../utils/weather-template.util';
import {
    getNewsProviderLabel,
    getWidgetKind,
    isWebAddress,
    isWidgetKind,
} from '../../utils/widgets.util';

/** A dealer choice of the dealer picker. */
interface DealerChoice {
    /** Business name. */
    label: string;
    /** Dealer id. */
    value: string;
}

/** Create Widget wizard: builds a new Weather, News or Feed feed, or edits one. */
@Component({
    selector: 'app-create-widget',
    standalone: true,
    imports: [
        Button,
        ConfirmationModalComponent,
        DealerDropdownComponent,
        Dropdown,
        WizardStepperComponent,
    ],
    templateUrl: './create-widget.component.html',
    styleUrl: './create-widget.component.scss',
})
export class CreateWidgetComponent implements OnDestroy {
    private widgetsService = inject(WidgetsService);
    private dealerService = inject(DealerService);
    private authService = inject(AuthService);
    private toastService = inject(ToastService);
    private sanitizer = inject(DomSanitizer);
    private router = inject(Router);
    private destroyRef = inject(DestroyRef);

    /** Kind to start with, from `?type=`. */
    public type = input<string>('');

    /** Feed to edit, from the address. */
    public feedId = input<string>('');

    /** Current step index. */
    public stepIndex = signal<number>(0);

    /** Chosen widget kind. */
    public kind = signal<WidgetKind | ''>('');

    /** Feed title. */
    public title = signal<string>('');

    /** Feed description. */
    public description = signal<string>('');

    /** Owning dealer, for an admin. */
    public dealer = signal<DealerChoice | null>(null);

    /** Weather and News source. */
    public source = signal<WidgetFeedSource>('generated');

    /** Existing feed address, or the framed address of a Feed. */
    public url = signal<string>('');

    /** Weather region. */
    public region = signal<WeatherRegion>('US');

    /** Temperature unit. */
    public unit = signal<WeatherUnit>('F');

    /** Zip or postal code. */
    public zipCode = signal<string>('');

    /** Days of forecast, as typed. */
    public days = signal<string>('4');

    /** Place name, Canada only. */
    public location = signal<string>('');

    /** Latitude, Canada only. */
    public latitude = signal<string>('');

    /** Longitude, Canada only. */
    public longitude = signal<string>('');

    /** News source of a generated News feed. */
    public newsProvider = signal<NewsProvider | ''>('');

    /**
     * Takes the News Source picked in the dropdown.
     *
     * @param option - The picked source, or null when cleared.
     */
    public onNewsProviderChange(option: DropdownOption | null): void {
        this.newsProvider.set((option?.value as NewsProvider | undefined) ?? '');
    }

    /** Headlines pulled from the feed. */
    public results = signal<number>(3);

    /** Seconds per headline. */
    public transitionSeconds = signal<number>(8);

    /** Loops before the playlist moves on. */
    public loopCycle = signal<number>(9);

    /** What a Feed widget frames. */
    public feedType = signal<WidgetFeedType | ''>('');

    /** Pasted widget code. */
    public code = signal<string>('');

    /** Chosen template. */
    public templateId = signal<string>('');

    /** Templates of the chosen kind. */
    public templates = signal<ApiWidgetTemplate[]>([]);

    /** Weather template layout filter. */
    public templateLayout = signal<string>('');

    /** Weather template theme filter. */
    public templateTheme = signal<string>('');

    /** Weather template search. */
    public templateSearch = signal<string>('');

    /** Weather template page, from 1. */
    public templatePage = signal<number>(1);

    /** "Brought to you by" logo or text. */
    public brandType = signal<WeatherBrandType>('logo');

    /** "Brought to you by" logo address. */
    public brandLogoUrl = signal<string>('');

    /** "Brought to you by" logo file name. */
    public brandLogoName = signal<string>('');

    /** "Brought to you by" text. */
    public brandText = signal<string>('');

    /** Feed being edited, once loaded. */
    public editingFeed = signal<ApiWidgetFeed | null>(null);

    /** Whether the feed or templates are loading. */
    public isLoading = signal<boolean>(false);

    /** Whether the feed is being saved. */
    public isSaving = signal<boolean>(false);

    /** Saved feed, which opens the success message. */
    public savedFeed = signal<ApiWidgetFeed | null>(null);

    /** Widget kinds of the type picker. */
    public readonly kinds = WIDGET_KINDS;

    /** Choices of the Feed widget's feed type. */
    public readonly feedTypes = WIDGET_FEED_TYPES;

    /** News sources of a generated News feed, as dropdown options. */
    public readonly newsProviders: DropdownOption[] = NEWS_PROVIDERS;

    /** Weather template layout filter choices. */
    public readonly templateLayouts = WEATHER_TEMPLATE_LAYOUTS;

    /** Weather template theme filter choices. */
    public readonly templateThemes = WEATHER_TEMPLATE_THEMES;

    /** Limits of the text fields. */
    public readonly limits = {
        title: WIDGET_TITLE_MAX_LENGTH,
        description: WIDGET_DESCRIPTION_MAX_LENGTH,
        brandText: WIDGET_BRAND_TEXT_MAX_LENGTH,
        days: WEATHER_MAX_DAYS,
    };

    /** Placeholder of the widget code field. */
    public readonly codePlaceholder = WIDGET_CODE_PLACEHOLDER;

    /** Headline of the news preview. */
    public readonly newsHeadline = NEWS_PREVIEW_HEADLINE;

    /** Path of the SVG sprite. */
    public readonly spritePath = SVG_SPRITE_PATH;

    /** Whether the signed-in user is a dealer, who always owns what they create. */
    public isDealer = computed<boolean>(() => this.authService.isDealerScoped());

    /** The chosen dealer as the dealer picker's selection. */
    public dealerChoices = computed<DealerChoice[]>(() => {
        const dealer = this.dealer();
        return dealer ? [dealer] : [];
    });

    /** Whether an existing feed is being edited. */
    public isEditing = computed<boolean>(() => !!this.feedId());

    /** Display details of the chosen kind. */
    public kindMeta = computed<UiWidgetKind | null>(() => {
        const kind = this.kind();
        return kind ? getWidgetKind(kind) : null;
    });

    /** Whether the wizard was opened from a widget's own page or for an edit. */
    public fromKindPage = computed<boolean>(() => this.isEditing() || isWidgetKind(this.type()));

    /** Title of the page and breadcrumb. */
    public pageTitle = computed<string>(() => {
        const meta = this.kindMeta();
        if (this.isEditing()) return `Edit ${meta?.feedLabel ?? 'Widget'}`;
        return this.fromKindPage() && meta ? `Create a ${meta.label} Widget` : 'Create Widget';
    });

    /** Whether the kind offers a generated feed or an existing feed address. */
    public hasSource = computed<boolean>(() => this.kind() === 'weather' || this.kind() === 'news');

    /** Whether a template is picked: every Weather feed, and only a generated News feed. */
    public usesTemplate = computed<boolean>(
        () =>
            this.kind() === 'weather' || (this.kind() === 'news' && this.source() === 'generated'),
    );

    /** Steps of the chosen kind and source. */
    public steps = computed<CreateWidgetStep[]>(() =>
        this.usesTemplate() ? CREATE_WIDGET_TEMPLATE_STEPS : CREATE_WIDGET_PLAIN_STEPS,
    );

    /** Step names for the stepper. */
    public stepNames = computed<string[]>(() =>
        this.steps().map((step) => CREATE_WIDGET_STEP_NAMES[step]),
    );

    /** Current step. */
    public step = computed<CreateWidgetStep>(
        () => this.steps()[Math.min(this.stepIndex(), this.steps().length - 1)],
    );

    /** What the Feed Content step asks for. */
    public contentMode = computed<'url' | 'weather' | 'news' | 'feed' | ''>(() => {
        const kind = this.kind();
        if (!kind) return '';
        if (kind === 'feed') return 'feed';
        return this.source() === 'existing' ? 'url' : kind;
    });

    /** Whether the typed address is not a full web address. */
    public urlInvalid = computed<boolean>(() => !!this.url().trim() && !isWebAddress(this.url()));

    /** Whether Days to Display is not a whole number from 1 to 5. */
    public daysInvalid = computed<boolean>(
        () => !new RegExp(`^\\s*[1-${WEATHER_MAX_DAYS}]\\s*$`).test(this.days()),
    );

    /** The chosen feed type option. */
    public feedTypeMeta = computed<UiFeedTypeOption | null>(
        () => this.feedTypes.find((item) => item.value === this.feedType()) ?? null,
    );

    /** Whether the info step is complete. */
    public isInfoValid = computed<boolean>(
        () => !!this.kind() && !!this.title().trim() && (this.isDealer() || !!this.dealer()),
    );

    /** Whether the content step is complete. */
    public isContentValid = computed<boolean>(() => {
        switch (this.contentMode()) {
            case 'url':
                return isWebAddress(this.url());
            case 'weather':
                return !!this.zipCode().trim() && !this.daysInvalid();
            case 'news':
                return !!this.newsProvider();
            case 'feed':
                if (!this.feedType()) return false;
                return this.feedType() === 'widget'
                    ? !!this.code().trim()
                    : isWebAddress(this.url());
            default:
                return false;
        }
    });

    /** The chosen template. */
    public selectedTemplate = computed<ApiWidgetTemplate | null>(
        () => this.templates().find((item) => item.templateId === this.templateId()) ?? null,
    );

    /** Whether the brand is set, for a Weather feed. */
    public isBrandValid = computed<boolean>(() =>
        this.brandType() === 'logo' ? !!this.brandLogoUrl() : !!this.brandText().trim(),
    );

    /** Whether the template step is complete. */
    public isTemplateValid = computed<boolean>(
        () => !!this.selectedTemplate() && (this.kind() !== 'weather' || this.isBrandValid()),
    );

    /** Whether Next is blocked on the current step. */
    public isBlocked = computed<boolean>(() => {
        switch (this.step()) {
            case 'info':
                return !this.isInfoValid();
            case 'content':
                return !this.isContentValid();
            case 'template':
                return !this.isTemplateValid();
            default:
                return false;
        }
    });

    /** Weather templates after the filters, or every News template. */
    public filteredTemplates = computed<ApiWidgetTemplate[]>(() => {
        if (this.kind() !== 'weather') return this.templates();
        const term = this.templateSearch().trim().toLowerCase();
        return this.templates().filter(
            (item) =>
                (!this.templateLayout() || item.layout === this.templateLayout()) &&
                (!this.templateTheme() || item.theme === this.templateTheme()) &&
                item.name.toLowerCase().includes(term),
        );
    });

    /** Number of template pages. */
    public templatePageCount = computed<number>(() =>
        this.kind() === 'weather'
            ? Math.max(1, Math.ceil(this.filteredTemplates().length / WIDGET_TEMPLATE_PAGE_SIZE))
            : 1,
    );

    /** Current template page, kept in range. */
    public currentTemplatePage = computed<number>(() =>
        Math.min(Math.max(1, this.templatePage()), this.templatePageCount()),
    );

    /** Templates on the current page. */
    public pagedTemplates = computed<ApiWidgetTemplate[]>(() => {
        if (this.kind() !== 'weather') return this.filteredTemplates();
        const start = (this.currentTemplatePage() - 1) * WIDGET_TEMPLATE_PAGE_SIZE;
        return this.filteredTemplates().slice(start, start + WIDGET_TEMPLATE_PAGE_SIZE);
    });

    /** Page numbers of the template pager. */
    public templatePages = computed<number[]>(() =>
        Array.from({ length: this.templatePageCount() }, (_, index) => index + 1),
    );

    /** Text beside the template pager. */
    public templatePagerText = computed<string>(() => {
        const total = this.filteredTemplates().length;
        const start = (this.currentTemplatePage() - 1) * WIDGET_TEMPLATE_PAGE_SIZE;
        return `Showing ${start + 1}–${Math.min(start + WIDGET_TEMPLATE_PAGE_SIZE, total)} of ${total} templates`;
    });

    /** Address the Feed preview frames, once it is a full web address. */
    public previewUrl = computed<SafeResourceUrl | null>(() =>
        this.kind() === 'feed' && this.feedType() !== 'widget' && isWebAddress(this.url())
            ? this.sanitizer.bypassSecurityTrustResourceUrl(this.url().trim())
            : null,
    );

    /** Help line of the Template card. */
    public templateHint = computed<string>(
        () =>
            `The template sets the background, layout, colors and fonts of the ${this.kind() === 'news' ? 'news' : 'weather'} screen.`,
    );

    /** Default weather template page, shown in the Feed Content step preview. */
    public weatherPreview = computed<SafeHtml | null>(() =>
        this.step() === 'content' && this.kind() === 'weather' && this.source() === 'generated'
            ? this.sanitizer.bypassSecurityTrustHtml(
                  buildWeatherTemplateHtml(Number(this.days()), this.unit()),
              )
            : null,
    );

    /** Box the weather template frame is fitted into. */
    private readonly weatherFit = viewChild<ElementRef<HTMLElement>>('weatherFit');

    /** Size the weather template is drawn at, and the scale that fits it into the preview box. */
    public weatherFrame = signal<{ width: number; height: number; scale: number }>({
        width: WEATHER_TEMPLATE_WIDTH,
        height: WEATHER_TEMPLATE_HEIGHT,
        scale: 0.3,
    });

    /** Widget code the Feed preview runs in a sandboxed frame. */
    public previewCode = computed<SafeHtml | null>(() =>
        this.kind() === 'feed' && this.feedType() === 'widget' && this.code().trim()
            ? this.sanitizer.bypassSecurityTrustHtml(this.code())
            : null,
    );

    /** Text of the empty Feed preview. */
    public feedPreviewHint = computed<string>(() => {
        if (!this.feedType()) return 'Choose a feed type to preview it here.';
        return this.feedType() === 'widget'
            ? 'Paste the widget code to preview it here.'
            : 'Enter the feed URL to preview it here.';
    });

    /** Help line of the Source card. */
    public sourceHint = computed<string>(() => {
        if (this.source() === 'existing')
            return 'Use the address of a feed screen you already have.';
        return this.kind() === 'news'
            ? 'Build a new widget that displays the latest headlines.'
            : 'Build a new widget that displays the current weather and forecast.';
    });

    /** Heading of the Feed Content card. */
    public contentHeading = computed<string>(() => {
        switch (this.contentMode()) {
            case 'url':
                return 'Feed URL';
            case 'weather':
                return 'Location';
            case 'news':
                return 'News Source';
            default:
                return 'Widget Content';
        }
    });

    /** Help line under the Feed Content card heading. */
    public contentHint = computed<string>(() => {
        switch (this.contentMode()) {
            case 'url':
                return this.usesTemplate()
                    ? 'The screen frames this address exactly as it is. The look comes from the template you pick in the next step.'
                    : 'The screen frames this address exactly as it is, so there is no template to pick.';
            case 'weather':
                return 'Where the forecast comes from and how temperatures are shown. The look of the screen comes from the template you pick in the next step.';
            case 'news':
                return 'Pick where the headlines come from and how they rotate. The look of the screen comes from the template you pick in the next step.';
            default:
                return this.feedContentHint();
        }
    });

    /** Help line of the Feed Content card. */
    public feedContentHint = computed<string>(() => {
        switch (this.feedType()) {
            case '':
                return 'Choose what this widget shows. The screen frames it exactly as it is, so there is no template to pick.';
            case 'widget':
                return 'Paste the widget code. It runs inside a frame on the screen.';
            case 'live':
                return 'Paste the URL of the live stream.';
            case 'filler':
                return 'Paste the URL of the folder or page that holds the filler content, such as a shared drive folder.';
            default:
                return `Paste the URL of the ${this.feedType() === 'video' ? 'video' : 'image'} file.`;
        }
    });

    /** Placeholder of the Feed URL field. */
    public feedUrlPlaceholder = computed<string>(() => {
        switch (this.feedType()) {
            case 'live':
                return 'https://example.com/live/stream';
            case 'filler':
                return 'https://example.com/folders/filler';
            case 'video':
                return 'https://example.com/assets/clip.mp4';
            default:
                return 'https://example.com/assets/poster.jpg';
        }
    });

    /** Name shown on the dealer's line of the summary and success message. */
    public dealerName = computed<string>(() => {
        if (this.dealer()) return this.dealer()!.label || '—';
        return this.editingFeed()?.dealerName ?? (this.isDealer() ? 'your account' : '—');
    });

    /** Rows of the Preview and Save summary. */
    public summary = computed<UiSummaryRow[]>(() => {
        const meta = this.kindMeta();
        const mode = this.contentMode();
        const template = this.selectedTemplate();
        const rows: Array<UiSummaryRow | null> = [
            { label: 'Widget Type', value: meta?.label ?? '—' },
            this.hasSource()
                ? {
                      label: 'Source',
                      value:
                          this.source() === 'existing'
                              ? 'Existing Feed URL'
                              : `Generated ${meta?.label} Widget`,
                  }
                : null,
            { label: 'Widget Title', value: this.title().trim() || '—' },
            { label: 'Description', value: this.description().trim() || '—' },
            { label: 'Dealer', value: this.dealerName() },
            mode === 'url' ? { label: 'Feed URL', value: this.url().trim() } : null,
            mode === 'feed' ? { label: 'Content', value: this.feedTypeMeta()?.label ?? '—' } : null,
            mode === 'feed' && this.feedType() !== 'widget'
                ? { label: 'Feed URL', value: this.url().trim() || '—' }
                : null,
            mode === 'feed' && this.feedType() === 'widget'
                ? { label: 'Widget Code', value: `${this.code().split('\n').length} line(s)` }
                : null,
            mode === 'weather'
                ? {
                      label: 'Region / Unit',
                      value: `${this.region() === 'US' ? 'United States' : 'Canada'} · °${this.unit()}`,
                  }
                : null,
            mode === 'weather' ? { label: 'Zip Code', value: this.zipCode().trim() } : null,
            mode === 'weather' ? { label: 'Days to Display', value: this.days().trim() } : null,
            mode === 'news'
                ? { label: 'News Source', value: getNewsProviderLabel(this.newsProvider()) }
                : null,
            mode === 'news'
                ? {
                      label: 'Results / Timing',
                      value: `${this.results()} results · ${this.transitionSeconds()} s transition · loop ${this.loopCycle()}`,
                  }
                : null,
            this.usesTemplate()
                ? {
                      label: 'Template',
                      value: template ? `${template.name} (${template.theme})` : '—',
                  }
                : null,
            this.kind() === 'weather'
                ? {
                      label: 'Brought to You By',
                      value:
                          this.brandType() === 'logo'
                              ? `Logo · ${this.brandLogoName() || 'Uploaded logo'}`
                              : `Text · ${this.brandText().trim() || '—'}`,
                  }
                : null,
        ];
        return rows.filter((row): row is UiSummaryRow => !!row);
    });

    constructor() {
        effect((onCleanup) => {
            const box = this.weatherFit()?.nativeElement;
            if (!box) return;
            const observer = new ResizeObserver(([entry]) => {
                const { width, height } = entry.contentRect;
                if (!width) return;
                const scale = width / WEATHER_TEMPLATE_WIDTH;
                this.weatherFrame.set({
                    width: WEATHER_TEMPLATE_WIDTH,
                    height: height ? Math.round(height / scale) : WEATHER_TEMPLATE_HEIGHT,
                    scale,
                });
            });
            observer.observe(box);
            onCleanup(() => observer.disconnect());
        });

        effect(() => {
            const title = this.pageTitle();
            queueMicrotask(() => MainLayoutStore.setBreadcrumb(title));
        });

        effect(() => {
            const feedId = this.feedId();
            const type = this.type();
            if (feedId) {
                this.loadFeed(feedId);
            } else if (isWidgetKind(type)) {
                this.pickKind(type);
            }
        });
    }

    public ngOnDestroy(): void {
        MainLayoutStore.clearBreadcrumb();
    }

    /**
     * Chooses the widget kind and clears the setup of any other kind.
     *
     * @param kind - Widget kind.
     */
    public pickKind(kind: WidgetKind): void {
        if (this.isEditing() || this.kind() === kind) return;
        this.kind.set(kind);
        this.source.set('generated');
        this.url.set('');
        this.feedType.set('');
        this.templateId.set('');
        this.templateLayout.set('');
        this.templateTheme.set('');
        this.templatePage.set(1);
        this.loadTemplates(kind);
    }

    /**
     * Takes the dealer picked in the dealer picker, and looks up its name when only the id comes.
     *
     * @param choices - Picked dealers, one dealer, or a dealer id; only the first is used.
     */
    public onDealerChange(choices: DealerChoice[] | DealerChoice | string | null): void {
        const first = Array.isArray(choices) ? choices[0] : choices;
        if (!first) {
            this.dealer.set(null);
            return;
        }
        const value = typeof first === 'string' ? first : first.value;
        const label = typeof first === 'string' ? '' : (first.label ?? '');
        this.dealer.set({ label, value });
        if (label) return;
        this.dealerService
            .getDealerByUserId(value)
            .pipe(
                map((res) => res.data?.clientInformation?.businessName ?? ''),
                catchError(() => of('')),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((name) => {
                if (name && this.dealer()?.value === value) this.dealer.set({ label: name, value });
            });
    }

    /**
     * Reads a text field into a signal.
     *
     * @param event - Input event.
     * @returns The typed value.
     */
    public valueOf(event: Event): string {
        return (event.target as HTMLInputElement | HTMLTextAreaElement).value;
    }

    /**
     * Reads a number field.
     *
     * @param event - Input event.
     * @returns The number, or 0 when empty.
     */
    public numberOf(event: Event): number {
        return Math.max(0, Number(this.valueOf(event)) || 0);
    }

    /**
     * Sets a template filter and goes back to the first page.
     *
     * @param filter - Which filter.
     * @param value - New value.
     */
    public setTemplateFilter(filter: 'layout' | 'theme' | 'search', value: string): void {
        if (filter === 'layout') this.templateLayout.set(value);
        if (filter === 'theme') this.templateTheme.set(value);
        if (filter === 'search') this.templateSearch.set(value);
        this.templatePage.set(1);
    }

    /**
     * Reads the chosen logo file as an address the preview can show.
     *
     * @param event - Change event of the file field.
     */
    public onLogoPicked(event: Event): void {
        const field = event.target as HTMLInputElement;
        const file = field.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            this.brandLogoUrl.set(String(reader.result));
            this.brandLogoName.set(file.name);
        };
        reader.readAsDataURL(file);
        field.value = '';
    }

    /** Removes the chosen logo. */
    public clearLogo(): void {
        this.brandLogoUrl.set('');
        this.brandLogoName.set('');
    }

    /** Goes to the next step. */
    public next(): void {
        if (this.isBlocked()) return;
        this.stepIndex.update((index) => Math.min(this.steps().length - 1, index + 1));
    }

    /** Goes to the previous step. */
    public back(): void {
        this.stepIndex.update((index) => Math.max(0, index - 1));
    }

    /** Leaves the wizard without saving. */
    public cancel(): void {
        const kind = this.kind();
        void this.router.navigate(this.fromKindPage() && kind ? ['/widgets', kind] : ['/widgets']);
    }

    /** Saves the feed. */
    public save(): void {
        const kind = this.kind();
        if (!kind || this.isSaving()) return;
        const body = this.buildBody(kind);
        const feedId = this.feedId();
        const { kind: _kind, ...update } = body;
        const request = feedId
            ? this.widgetsService.updateFeed(feedId, update)
            : this.widgetsService.createFeed(body);
        request
            .pipe(
                withLoading(this.isSaving),
                catchError(() => {
                    this.toastService.error('The widget could not be saved. Please try again.');
                    return of(null);
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((feed) => {
                if (feed) this.savedFeed.set(feed);
            });
    }

    /** Goes to the widget's feed page after saving. */
    public goToFeeds(): void {
        void this.router.navigate(['/widgets', this.kind() || '']);
    }

    /** Starts a new feed after saving, keeping the kind when opened from its page. */
    public createAnother(): void {
        const keepKind = this.fromKindPage() ? this.kind() : '';
        this.savedFeed.set(null);
        this.stepIndex.set(0);
        this.kind.set('');
        this.title.set('');
        this.description.set('');
        this.dealer.set(null);
        this.zipCode.set('');
        this.days.set('4');
        this.region.set('US');
        this.unit.set('F');
        this.location.set('');
        this.latitude.set('');
        this.longitude.set('');
        this.newsProvider.set('');
        this.results.set(3);
        this.transitionSeconds.set(8);
        this.loopCycle.set(9);
        this.code.set('');
        this.brandType.set('logo');
        this.clearLogo();
        this.brandText.set('');
        if (keepKind) this.pickKind(keepKind);
    }

    /**
     * Builds the request body from the form.
     *
     * @param kind - Widget kind.
     * @returns The body.
     */
    private buildBody(kind: WidgetKind): CreateWidgetFeedDto {
        const mode = this.contentMode();
        const isWeather = kind === 'weather';
        const isCanada = this.region() === 'CA';
        return {
            kind,
            title: this.title().trim(),
            description: this.description().trim(),
            dealerId: this.dealer()?.value ?? this.editingFeed()?.dealerId ?? '',
            source: kind === 'feed' ? null : this.source(),
            url:
                mode === 'url' || (mode === 'feed' && this.feedType() !== 'widget')
                    ? this.url().trim()
                    : null,
            templateId: this.usesTemplate() ? this.templateId() : null,
            weather:
                mode === 'weather'
                    ? {
                          region: this.region(),
                          unit: this.unit(),
                          zipCode: this.zipCode().trim(),
                          days: Number(this.days()),
                          location: isCanada ? this.location().trim() || null : null,
                          latitude: isCanada ? this.latitude().trim() || null : null,
                          longitude: isCanada ? this.longitude().trim() || null : null,
                      }
                    : null,
            brand: isWeather
                ? {
                      type: this.brandType(),
                      logoUrl: this.brandType() === 'logo' ? this.brandLogoUrl() : null,
                      text: this.brandType() === 'text' ? this.brandText().trim() : null,
                  }
                : null,
            news:
                mode === 'news'
                    ? {
                          provider: this.newsProvider() as NewsProvider,
                          results: this.results(),
                          transitionSeconds: this.transitionSeconds(),
                          loopCycle: this.loopCycle(),
                      }
                    : null,
            feedType: kind === 'feed' ? (this.feedType() as WidgetFeedType) : null,
            code: kind === 'feed' && this.feedType() === 'widget' ? this.code() : null,
        };
    }

    /**
     * Loads the templates of a kind.
     *
     * @param kind - Widget kind.
     */
    private loadTemplates(kind: WidgetKind): void {
        if (kind === 'feed') {
            this.templates.set([]);
            return;
        }
        this.widgetsService
            .getTemplates(kind)
            .pipe(
                catchError(() => {
                    this.toastService.error('Templates could not be loaded. Please try again.');
                    return of([]);
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((templates) => this.templates.set(templates));
    }

    /**
     * Loads a feed to edit and fills in the form.
     *
     * @param feedId - Feed to edit.
     */
    private loadFeed(feedId: string): void {
        this.widgetsService
            .getFeed(feedId)
            .pipe(
                withLoading(this.isLoading),
                catchError(() => of(null)),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((feed) => {
                if (!feed) {
                    this.toastService.error('This widget could not be found.');
                    void this.router.navigate(['/widgets']);
                    return;
                }
                this.fillForm(feed);
            });
    }

    /**
     * Fills in the form from a saved feed.
     *
     * @param feed - Saved feed.
     */
    private fillForm(feed: ApiWidgetFeed): void {
        this.editingFeed.set(feed);
        this.kind.set(feed.kind);
        this.loadTemplates(feed.kind);
        this.title.set(feed.title);
        this.description.set(feed.description);
        this.dealer.set({ label: feed.dealerName, value: feed.dealerId });
        this.source.set(feed.source ?? 'generated');
        this.url.set(feed.url ?? '');
        this.templateId.set(feed.templateId ?? '');
        this.feedType.set(feed.feedType ?? '');
        this.code.set(feed.code ?? '');
        if (feed.weather) {
            this.region.set(feed.weather.region);
            this.unit.set(feed.weather.unit);
            this.zipCode.set(feed.weather.zipCode);
            this.days.set(String(feed.weather.days));
            this.location.set(feed.weather.location ?? '');
            this.latitude.set(feed.weather.latitude ?? '');
            this.longitude.set(feed.weather.longitude ?? '');
        }
        if (feed.brand) {
            this.brandType.set(feed.brand.type);
            this.brandLogoUrl.set(feed.brand.logoUrl ?? '');
            this.brandLogoName.set(feed.brand.logoUrl ? 'Current logo' : '');
            this.brandText.set(feed.brand.text ?? '');
        }
        if (feed.news) {
            this.newsProvider.set(feed.news.provider);
            this.results.set(feed.news.results);
            this.transitionSeconds.set(feed.news.transitionSeconds);
            this.loopCycle.set(feed.news.loopCycle);
        }
    }
}
