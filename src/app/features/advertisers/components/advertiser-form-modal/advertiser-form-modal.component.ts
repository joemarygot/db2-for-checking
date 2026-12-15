/** Angular Imports */
import {
    afterNextRender,
    Component,
    computed,
    ElementRef,
    inject,
    input,
    linkedSignal,
    output,
    signal,
    viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

/** Third Party Imports */
import { Button, Dropdown, DropdownOption, Input, Modal } from '@ntv360/component-pantry';

/** Core Imports */
import { AuthService } from '@core';
import {
    ApiAdvertiser,
    CreateAdvertiserDto,
} from '@core/services/advertisers/advertisers.interface';

/** Shared Imports */
import { DealerDropdownComponent } from '@shared/components/dealer-dropdown/dealer-dropdown.component';
import { WizardStepperComponent } from '@shared/components/wizard-stepper/wizard-stepper.component';

/** Local Imports */
import {
    ADVERTISER_CATEGORIES,
    ADVERTISER_GENERAL_CATEGORIES,
    ADVERTISER_MAX_LINKS,
    ADVERTISER_STATE_OPTIONS,
    ADVERTISER_STATE_REGIONS,
} from '../../constants/dealer-advertisers.constants';
import { socialPlatformInitials, socialPlatformName } from '../../utils/dealer-advertisers.util';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';
import { SVG_ICONS } from '@shared/constants/svg-icons.constants';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/** Web address accepted by the advertiser form. */
const WEB_ADDRESS_PATTERN: RegExp = /^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(\/\S*)?$/i;

/** Editable advertiser values before coordinate strings are converted for the API. */
export interface AdvertiserFormValue extends Omit<
    CreateAdvertiserDto,
    'ownerId' | 'latitude' | 'longitude'
> {
    /** Latitude as typed in the form. */
    latitude?: string;
    /** Longitude as typed in the form. */
    longitude?: string;
}

/** A dealer picked in the dealer dropdown. */
interface PickedDealer {
    /** Dealer business name. */
    label: string;
    /** Dealer id. */
    value: string;
}

/** Pop-up that creates an advertiser, or edits one when an advertiser is passed in. */
@Component({
    selector: 'app-advertiser-form-modal',
    standalone: true,
    imports: [ModalCloseComponent, 
        Button,
        DealerDropdownComponent,
        Dropdown,
        FormsModule,
        Input,
        Modal,
        WizardStepperComponent,
    ],
    templateUrl: './advertiser-form-modal.component.html',
    styleUrls: ['../_advertiser-dialog.scss', './advertiser-form-modal.component.scss'],
})
export class AdvertiserFormModalComponent {
    /** Button looks shared by the modal footers. */
    public modalButtons = MODAL_BUTTONS;

    /** Advertiser being edited; null creates a new one. */
    public advertiser = input<ApiAdvertiser | null>(null);
    /** Values that fill the form when creating, such as details read from ads. */
    public prefill = input<Partial<AdvertiserFormValue> | null>(null);
    /** Step names of the flow this form ends; when set, a stepper shows under the title. */
    public wizardSteps = input<readonly string[]>([]);
    /** Zero-based index of this form in {@link wizardSteps}. */
    public wizardStep = input<number>(0);
    /** Label of the save button; empty uses the default. */
    public saveLabel = input<string>('');
    /** Whether the secondary button reads Back and returns to the previous wizard step. */
    public showBack = input<boolean>(false);
    /** Whether a save is running. */
    public isSaving = input<boolean>(false);
    /** Emitted with the form values on save. */
    public saved = output<AdvertiserFormValue>();
    /** Emitted when the pop-up should close. */
    public closed = output<void>();
    /** Emitted when Back is pressed in a wizard. */
    public back = output<void>();

    /** Field to scroll to and focus when the form opens. */
    public focusField = input<'address' | 'dealers' | null>(null);

    /** Tells whether an admin is looking, who assigns dealers. */
    private authService = inject(AuthService);

    /** Dealers field wrapper. */
    private dealersField = viewChild('dealersField', { read: ElementRef<HTMLElement> });

    /** Address field wrapper. */
    private addressField = viewChild('addressField', { read: ElementRef<HTMLElement> });

    constructor() {
        afterNextRender(() => setTimeout(() => (this.dealersReady = true), 0));
        afterNextRender(() => {
            const focus = this.focusField();
            if (!focus) return;
            setTimeout(() => {
                const field =
                    focus === 'dealers'
                        ? this.dealersField()?.nativeElement
                        : this.addressField()?.nativeElement;
                field?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                field?.querySelector('input')?.focus({ preventScroll: true });
            }, 350);
        });
    }
    /** State options. */
    protected stateOptions = ADVERTISER_STATE_OPTIONS;
    /** Category options. */
    protected categoryOptions: DropdownOption[] = ADVERTISER_CATEGORIES.map((category) => ({
        label: category,
        value: category,
    }));
    /** Whether an admin is looking, who also assigns the dealer. */
    protected isAdminView = computed<boolean>(
        () => this.authService.isRoleReady() && !this.authService.isDealerScoped(),
    );
    /** Dealer assigned to the advertiser, starting from the edited advertiser's dealer. */
    protected selectedDealer = linkedSignal<PickedDealer | null>(
        () => this.initialDealers()[0] ?? null,
    );
    /** Dealer the dealer dropdown starts with, as the one-item list the dropdown expects. */
    protected initialDealers = computed<PickedDealer[]>(() => {
        const dealer = this.advertiser()?.dealer;
        return dealer ? [{ label: dealer.businessName, value: dealer.dealerId }] : [];
    });
    /** Whether the dealer dropdown has started; it empties its selection while it starts. */
    private dealersReady = false;
    /** Whether the pop-up edits an existing advertiser. */
    protected isEdit = computed<boolean>(() => !!this.advertiser());
    /** Social link waiting to be added. */
    protected pendingSocialLink = signal<string>('');
    /** Social link currently being edited. */
    protected editingLinkIndex = signal<number | null>(null);
    /** Draft of the social link currently being edited. */
    protected editingLinkValue = signal<string>('');
    /** Business logo validation message. */
    protected imageError = signal<string>('');

    /** Form values, starting from the edited advertiser. */
    protected form = linkedSignal<AdvertiserFormValue>(() => {
        const advertiser = this.advertiser();
        const prefill = this.prefill();
        return {
            businessName: advertiser?.businessName ?? '',
            category: advertiser?.category ?? '',
            address: advertiser?.address ?? '',
            city: advertiser?.city ?? '',
            state: advertiser?.state ?? '',
            zip: advertiser?.zip ?? '',
            email: advertiser?.email ?? '',
            logoUrl: advertiser?.logoUrl ?? '',
            website: advertiser?.website ?? '',
            phone: advertiser?.phone ?? '',
            socialLinks: advertiser?.socialLinks ?? [],
            latitude: advertiser?.latitude?.toString() ?? '',
            longitude: advertiser?.longitude?.toString() ?? '',
            ...(advertiser ? {} : prefill),
        };
    });

    /** General category of the picked category. */
    protected generalCategory = computed<string>(
        () => ADVERTISER_GENERAL_CATEGORIES[this.form().category] ?? '',
    );
    /** Region of the picked state. */
    protected region = computed<string>(
        () => ADVERTISER_STATE_REGIONS[this.form().state ?? ''] ?? '',
    );

    /** Field messages; empty when a field is valid. */
    protected errors = computed(() => {
        const {
            email = '',
            latitude = '',
            longitude = '',
            socialLinks = [],
            website = '',
            zip = '',
        } = this.form();
        const latitudeNumber = Number(latitude);
        const longitudeNumber = Number(longitude);
        return {
            email:
                email.trim() && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email.trim())
                    ? 'Enter a valid email address, like name@example.com.'
                    : '',
            website:
                website.trim() && !WEB_ADDRESS_PATTERN.test(website.trim())
                    ? 'Enter a web address, like example.com.'
                    : '',
            zip: zip.trim() && !/^\d{5}$/.test(zip.trim()) ? 'Enter a 5-digit zipcode.' : '',
            latitude:
                latitude.trim() &&
                (!Number.isFinite(latitudeNumber) || latitudeNumber < -90 || latitudeNumber > 90)
                    ? 'Enter a latitude from -90 to 90.'
                    : '',
            longitude:
                longitude.trim() &&
                (!Number.isFinite(longitudeNumber) ||
                    longitudeNumber < -180 ||
                    longitudeNumber > 180)
                    ? 'Enter a longitude from -180 to 180.'
                    : '',
            socialLinks: socialLinks.some((link) => !WEB_ADDRESS_PATTERN.test(link))
                ? 'Enter valid social-media addresses.'
                : '',
        };
    });

    /** Validation message for the social link waiting to be added. */
    protected pendingSocialError = computed<string>(() => {
        const value = this.pendingSocialLink().trim();
        if (!value) return '';
        if (!WEB_ADDRESS_PATTERN.test(value)) return 'Enter a valid social-media address.';
        if (this.hasSocialLink(value)) return 'This social-media link is already listed.';
        return '';
    });

    /** Whether the form can be saved. */
    protected canSave = computed<boolean>(() => {
        const { businessName, category } = this.form();
        return (
            !!businessName.trim() &&
            !!category &&
            (!this.isAdminView() || !!this.selectedDealer()) &&
            !Object.values(this.errors()).some(Boolean) &&
            this.editingLinkIndex() === null
        );
    });

    /** Whether the pending social link can be added. */
    protected canAddLink = computed<boolean>(
        () =>
            !!this.pendingSocialLink().trim() &&
            !this.pendingSocialError() &&
            (this.form().socialLinks?.length ?? 0) < ADVERTISER_MAX_LINKS,
    );

    /**
     * Stores the dealer picked in the dropdown, skipping the empty value it sends while it starts.
     *
     * @param dealers - Picked dealer as a one-item list, or null when cleared.
     */
    protected onDealerChange(dealers: PickedDealer[] | null): void {
        if (!this.dealersReady && !dealers?.length) return;
        this.selectedDealer.set(dealers?.[0] ?? null);
    }

    /** Stores one text field. */
    protected set(field: keyof AdvertiserFormValue, value: string): void {
        this.form.update((form) => ({ ...form, [field]: value }));
    }

    /** Adds the pending social link. */
    protected addLink(): void {
        if (!this.canAddLink()) return;
        const value = this.pendingSocialLink().trim();
        this.form.update((form) => ({
            ...form,
            socialLinks: [...(form.socialLinks ?? []), value],
        }));
        this.pendingSocialLink.set('');
    }

    /** Starts editing an existing social link. */
    protected editLink(index: number): void {
        this.editingLinkIndex.set(index);
        this.editingLinkValue.set(this.form().socialLinks?.[index] ?? '');
    }

    /** Saves the edited social link when it is valid and unique. */
    protected saveLink(index: number): void {
        const value = this.editingLinkValue().trim();
        if (!WEB_ADDRESS_PATTERN.test(value) || this.hasSocialLink(value, index)) return;
        this.form.update((form) => ({
            ...form,
            socialLinks: (form.socialLinks ?? []).map((link, position) =>
                position === index ? value : link,
            ),
        }));
        this.cancelLinkEdit();
    }

    /** Cancels social-link editing. */
    protected cancelLinkEdit(): void {
        this.editingLinkIndex.set(null);
        this.editingLinkValue.set('');
    }

    /** Removes one social link. */
    protected removeLink(index: number): void {
        this.form.update((form) => ({
            ...form,
            socialLinks: (form.socialLinks ?? []).filter((_, position) => position !== index),
        }));
        if (this.editingLinkIndex() === index) this.cancelLinkEdit();
    }

    /** Returns the recognizable platform name of a social URL. */
    protected socialPlatform(link: string): string {
        return socialPlatformName(link);
    }

    /** Returns short initials for a social platform badge. */
    protected socialInitials(link: string): string {
        return socialPlatformInitials(link);
    }

    /** Path to the shared SVG sprite. */
    protected spritePath = 'assets/icons/icons-sprite.svg';

    /** Icon key map for `<use href>` references. */
    protected icons = SVG_ICONS;

    /** Whether the logo action menu is open. */
    protected isLogoMenuOpen = signal<boolean>(false);

    /** Opens or closes the logo action menu. */
    protected toggleLogoMenu(): void {
        this.isLogoMenuOpen.update((open) => !open);
    }

    /** Closes the logo action menu. */
    protected closeLogoMenu(): void {
        this.isLogoMenuOpen.set(false);
    }

    /**
     * Closes the menu and opens the file picker.
     *
     * @param input - The hidden logo file input.
     */
    protected onPickLogo(input: HTMLInputElement): void {
        this.closeLogoMenu();
        input.click();
    }

    /** Closes the menu and clears the chosen logo. */
    protected onRemoveLogo(): void {
        this.closeLogoMenu();
        this.set('logoUrl', '');
    }

    /** Reads a selected business logo into the UI-only profile record. */
    protected onProfileImage(event: Event): void {
        const input = event.target as HTMLInputElement;
        const file = input.files?.[0];
        this.imageError.set('');
        input.value = '';
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            this.imageError.set('Choose an image file.');
            return;
        }
        if (file.size > 5 * 1_048_576) {
            this.imageError.set('Choose an image smaller than 5 MB.');
            return;
        }
        const reader = new FileReader();
        reader.onload = () => this.set('logoUrl', String(reader.result ?? ''));
        reader.readAsDataURL(file);
    }

    /** Emits trimmed values. */
    protected save(): void {
        if (!this.canSave()) return;
        const form = this.form();
        this.saved.emit({
            ...form,
            businessName: form.businessName.trim(),
            address: form.address?.trim(),
            city: form.city?.trim(),
            email: form.email?.trim(),
            phone: form.phone?.trim(),
            website: form.website?.trim(),
            region: this.region() || this.advertiser()?.region,
            dealerId: this.isAdminView() ? this.selectedDealer()?.value : undefined,
            socialLinks: form.socialLinks?.map((link) => link.trim()).filter(Boolean),
            latitude: form.latitude?.trim(),
            longitude: form.longitude?.trim(),
        });
    }

    /** Whether a normalized social link already exists. */
    private hasSocialLink(value: string, ignoredIndex: number | null = null): boolean {
        const normalized = value
            .replace(/^https?:\/\//i, '')
            .replace(/\/$/, '')
            .toLowerCase();
        return (this.form().socialLinks ?? []).some(
            (link, index) =>
                index !== ignoredIndex &&
                link
                    .replace(/^https?:\/\//i, '')
                    .replace(/\/$/, '')
                    .toLowerCase() === normalized,
        );
    }
}
