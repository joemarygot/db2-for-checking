/** Angular Imports */
import {
    Component,
    computed,
    DestroyRef,
    inject,
    input,
    OnInit,
    output,
    signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { interval } from 'rxjs';

/** Third Party Imports */
import { Button, Input, Modal } from '@ntv360/component-pantry';

/** Core Imports */
import { AdvertiserScrapeService } from '@core/services/advertiser-scrape/advertiser-scrape.service';

/** Shared Imports */
import { WizardStepperComponent } from '@shared/components/wizard-stepper/wizard-stepper.component';

/** Local Imports */
import {
    ADVERTISER_GENERAL_CATEGORIES,
    ADVERTISER_STATE_REGIONS,
    ADVERTISER_WEBSITE_WIZARD_STEPS,
} from '../../constants/dealer-advertisers.constants';
import {
    AdvertiserFormModalComponent,
    AdvertiserFormValue,
} from '../advertiser-form-modal/advertiser-form-modal.component';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/** Progress messages shown while the details are read. */
const SCRAPE_MESSAGES: readonly string[] = [
    'Opening the website…',
    'Finding the business name and category…',
    'Looking for contact details and address…',
    'Checking social links…',
    'Almost done…',
];

/** Loose check for a domain such as `example.com`, with or without a scheme and path. */
const WEBSITE_PATTERN = /^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(\/\S*)?$/i;

/** Step of the create-from-website flow the user is on. */
type WebsiteWizardStep = 'website' | 'scraping' | 'verify' | 'review';

/** One line of the review summary. */
interface ReviewRow {
    /** Field name. */
    label: string;
    /** Entered value, or an em dash when empty. */
    value: string;
}

/** Create-from-website flow: enter a website, read the advertiser details, verify them, review and save. */
@Component({
    selector: 'app-advertiser-website-wizard',
    standalone: true,
    imports: [ModalCloseComponent, 
        AdvertiserFormModalComponent,
        Button,
        FormsModule,
        Input,
        Modal,
        WizardStepperComponent,
    ],
    templateUrl: './advertiser-website-wizard.component.html',
    styleUrl: './advertiser-website-wizard.component.scss',
})
export class AdvertiserWebsiteWizardComponent implements OnInit {
    /** Button looks shared by the modal footers. */
    public modalButtons = MODAL_BUTTONS;

    /** Whether the advertiser is being saved. */
    public isSaving = input<boolean>(false);
    /** Emitted with the verified values when the user adds the advertiser. */
    public saved = output<AdvertiserFormValue>();
    /** Emitted when the flow is dismissed. */
    public closed = output<void>();

    private scrapeService = inject(AdvertiserScrapeService);
    private destroyRef = inject(DestroyRef);

    /** Step names shown in the stepper. */
    protected steps = ADVERTISER_WEBSITE_WIZARD_STEPS;
    /** Whether the user skipped the scrape to enter the details by hand. */
    protected isManual = signal<boolean>(false);
    /** Steps shown on the verify and review steps; scraping is left out when entering manually. */
    protected activeSteps = computed<readonly string[]>(() =>
        this.isManual() ? this.steps.filter((_, index) => index !== 1) : this.steps,
    );
    /** Step the user is on. */
    protected step = signal<WebsiteWizardStep>('website');
    /** Website the user entered. */
    protected website = signal<string>('');
    /** Whether the entered website looks like a valid address. */
    protected isWebsiteValid = computed<boolean>(() => WEBSITE_PATTERN.test(this.website().trim()));
    /** Whether the invalid-website hint shows. */
    protected showWebsiteError = computed<boolean>(
        () => this.website().trim().length > 0 && !this.isWebsiteValid(),
    );
    /** Values the form starts from: scraped details, the website alone, or the last draft. */
    protected prefill = signal<Partial<AdvertiserFormValue> | null>(null);
    /** Values confirmed on the verify step, shown for review. */
    protected draft = signal<AdvertiserFormValue | null>(null);
    /** Summary lines of the review step. */
    protected reviewRows = computed<ReviewRow[]>(() => {
        const draft = this.draft();
        if (!draft) return [];
        const location = [draft.address, draft.city, draft.state, draft.zip]
            .filter((part) => !!part?.trim())
            .join(', ');
        const coordinates =
            draft.latitude && draft.longitude ? `${draft.latitude}, ${draft.longitude}` : '';
        return [
            { label: 'Advertiser Name', value: draft.businessName },
            { label: 'Category', value: draft.category },
            {
                label: 'General Category',
                value: ADVERTISER_GENERAL_CATEGORIES[draft.category] ?? '',
            },
            { label: 'Location', value: location },
            { label: 'Region', value: ADVERTISER_STATE_REGIONS[draft.state ?? ''] ?? '' },
            { label: 'Coordinates', value: coordinates },
            { label: 'Email', value: draft.email ?? '' },
            { label: 'Phone', value: draft.phone ?? '' },
            { label: 'Website', value: draft.website ?? '' },
            { label: 'Social Links', value: (draft.socialLinks ?? []).join(', ') },
        ].map((row) => ({ ...row, value: row.value?.trim() || '—' }));
    });

    /** How many progress messages have been shown. */
    private ticks = signal<number>(0);
    /** Progress message for the loading state. */
    protected message = computed<string>(
        () => SCRAPE_MESSAGES[Math.min(this.ticks(), SCRAPE_MESSAGES.length - 1)],
    );

    /** Starts the progress message timer. */
    public ngOnInit(): void {
        interval(1000)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(() => this.ticks.update((count) => count + 1));
    }

    /** Starts reading the details from the entered website. */
    protected onProceed(): void {
        if (!this.isWebsiteValid()) return;
        const website = this.website().trim();
        this.isManual.set(false);
        this.ticks.set(0);
        this.step.set('scraping');
        this.scrapeService
            .scrapeWebsite(website)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((details) => {
                if (this.step() !== 'scraping') return;
                this.prefill.set(details ?? { website });
                this.step.set('verify');
            });
    }

    /** Skips the scrape and opens the empty advertiser form, keeping any valid website entered. */
    protected enterManually(): void {
        this.prefill.set(this.isWebsiteValid() ? { website: this.website().trim() } : null);
        this.isManual.set(true);
        this.step.set('verify');
    }

    /** Goes back to entering the website. */
    protected backToWebsite(): void {
        this.prefill.set(null);
        this.draft.set(null);
        this.step.set('website');
    }

    /**
     * Keeps the verified values and moves to the review step.
     *
     * @param value - Values from the advertiser form.
     */
    protected onVerified(value: AdvertiserFormValue): void {
        this.draft.set(value);
        this.step.set('review');
    }

    /** Returns to the form with the reviewed values still filled in. */
    protected backToDetails(): void {
        this.prefill.set(this.draft());
        this.step.set('verify');
    }

    /** Adds the reviewed advertiser. */
    protected confirm(): void {
        const draft = this.draft();
        if (draft) this.saved.emit(draft);
    }
}
