import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import type { MockedObject } from 'vitest';

import { CityService, UsersService } from '@core';
import { ApiDealerInformation } from '@core/services/dealer/dealer.interface';
import { DealerService } from '@core/services/dealer/dealer.service';
import { ApiGetAllResponse } from '@core/services/interfaces/pagination.interface';
import { formatLastPasswordChange, mapDealerToEditHydration } from '../single-dealer';

import { EditDealerModalComponent } from './edit-dealer-modal.component';

/** Shape returned by `GET /api/users/:id` — user scalars flat, clientInformation alongside. */
const flatDealerRecord = {
    userId: 'u-1',
    username: 'dealer@example.com',
    emailAddress: 'dealer@example.com',
    firstName: 'John',
    lastName: 'Doe',
    contactNumber: '5555551234',
    auth0UserId: 'auth0|1',
    statusId: 1,
    organizationIdSignin: 'org-1',
    metadata: null,
    clientInformation: {
        clientInformationId: 'ci-1',
        businessName: 'Blue Iguana',
        alias: 'NCMPS-BLUEIGUANA-9921',
        city: 'Austin',
        state: 'TX',
        region: 'SOUTH',
        metadata: { contactPerson: 'Jane Contact' },
    },
};

const emptyUsersResponse: ApiGetAllResponse<never> = {
    data: [],
    meta: {
        timestamp: '',
        statusCode: 200,
        pagination: {
            totalCount: 0,
            page: 1,
            limit: 15,
            totalPages: 0,
            hasNextPage: false,
            hasPreviousPage: false,
        },
    },
};

/** Builds a users search response containing a single account with the given email. */
const usersResponseWith = (userId: string, emailAddress: string): ApiGetAllResponse<never> => ({
    ...emptyUsersResponse,
    data: [{ userId, emailAddress }] as never[],
});

describe('EditDealerModalComponent', () => {
    let component: EditDealerModalComponent;
    let fixture: ComponentFixture<EditDealerModalComponent>;
    let usersService: MockedObject<UsersService>;
    let dealerService: MockedObject<DealerService>;
    let cityService: MockedObject<CityService>;

    beforeEach(async () => {
        usersService = {
            getAll: vi.fn().mockName('UsersService.getAll'),
        } as unknown as MockedObject<UsersService>;
        usersService.getAll.mockReturnValue(of(emptyUsersResponse) as never);

        cityService = {
            getCities: vi.fn().mockName('CityService.getCities'),
            searchCity: vi.fn().mockName('CityService.searchCity'),
            getCitiesPage: vi.fn().mockName('CityService.getCitiesPage'),
        } as unknown as MockedObject<CityService>;
        cityService.getCities.mockReturnValue(of([]));
        cityService.searchCity.mockReturnValue(of([]));
        cityService.getCitiesPage.mockReturnValue(of({ cities: [], hasNextPage: false }));

        dealerService = {
            getDealerChangePasswordCooldownTtl: vi
                .fn()
                .mockName('DealerService.getDealerChangePasswordCooldownTtl'),
            changeDealerPasswordWithCooldown: vi
                .fn()
                .mockName('DealerService.changeDealerPasswordWithCooldown'),
        } as unknown as MockedObject<DealerService>;
        dealerService.getDealerChangePasswordCooldownTtl.mockReturnValue(of({ ttl: 0 }));
        dealerService.changeDealerPasswordWithCooldown.mockReturnValue(of({ ttl: 300 }));

        await TestBed.configureTestingModule({
            imports: [EditDealerModalComponent],
            providers: [
                {
                    provide: CityService,
                    useValue: cityService,
                },
                {
                    provide: UsersService,
                    useValue: usersService,
                },
                {
                    provide: DealerService,
                    useValue: dealerService,
                },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(EditDealerModalComponent);
        fixture.componentRef.setInput('isVisible', false);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('hydrates the form from the bound dealer when the modal opens', async () => {
        fixture.componentRef.setInput(
            'dealer',
            mapDealerToEditHydration(flatDealerRecord as unknown as ApiDealerInformation),
        );
        fixture.componentRef.setInput('isVisible', true);
        fixture.detectChanges();
        await fixture.whenStable();

        const values = component.dealerForm.getRawValue() as Record<string, string>;
        expect(values['businessName']).toBe('Blue Iguana');
        expect(values['dealerAlias']).toBe('NCMPS-BLUEIGUANA-9921');
        expect(values['firstName']).toBe('John');
        expect(values['lastName']).toBe('Doe');
        expect(values['contactPerson']).toBe('Jane Contact');
        expect(values['contactPersonPhone']).toBe('5555551234');
        expect(values['emailAddress']).toBe('dealer@example.com');
        expect(values['city']).toBe('Austin|TX|SOUTH');
        expect(values['state']).toBe('TX');
        expect(values['region']).toBe('SOUTH');
    });

    /** Queries the hydration overlay, which is only rendered while the form has no dealer. */
    const loadingOverlay = (): HTMLElement | null =>
        fixture.nativeElement.querySelector('[data-testid="edit-dealer-loading-overlay"]');

    it('shows the loading overlay while the bound dealer is still empty', async () => {
        fixture.componentRef.setInput('isVisible', true);
        fixture.detectChanges();
        await fixture.whenStable();

        expect(loadingOverlay()).toBeTruthy();
    });

    it('hides the loading overlay once the dealer hydrates the form', async () => {
        fixture.componentRef.setInput('isVisible', true);
        fixture.detectChanges();
        await fixture.whenStable();
        expect(loadingOverlay()).toBeTruthy();

        fixture.componentRef.setInput(
            'dealer',
            mapDealerToEditHydration(flatDealerRecord as unknown as ApiDealerInformation),
        );
        fixture.detectChanges();
        await fixture.whenStable();

        expect(loadingOverlay()).toBeNull();
    });

    it('hides the loading overlay when the parent reports a fetch error', async () => {
        fixture.componentRef.setInput('isVisible', true);
        fixture.componentRef.setInput('saveError', 'We could not load this dealer.');
        fixture.detectChanges();
        await fixture.whenStable();

        expect(loadingOverlay()).toBeNull();
    });

    it('does not render the overlay while the modal is closed', async () => {
        fixture.detectChanges();
        await fixture.whenStable();

        expect(loadingOverlay()).toBeNull();
    });

    describe('avatar menu', () => {
        const query = (testId: string): HTMLElement | null =>
            fixture.nativeElement.querySelector(`[data-testid="${testId}"]`);

        const clickAvatar = async (): Promise<void> => {
            (query('edit-dealer-avatar-btn') as HTMLButtonElement).click();
            fixture.detectChanges();
            await fixture.whenStable();
        };

        beforeEach(async () => {
            fixture.componentRef.setInput('isVisible', true);
            fixture.detectChanges();
            await fixture.whenStable();
        });

        it('keeps the menu closed until the avatar is clicked', () => {
            expect(query('edit-dealer-profile-menu')).toBeNull();
        });

        it('opens the menu from the avatar', async () => {
            await clickAvatar();

            expect(query('edit-dealer-profile-menu')).toBeTruthy();
            expect(query('edit-dealer-upload-photo-btn')?.textContent).toContain('Upload photo');
        });

        it('closes the menu from its Close item', async () => {
            await clickAvatar();

            (query('edit-dealer-profile-menu-close-btn') as HTMLButtonElement).click();
            fixture.detectChanges();
            await fixture.whenStable();

            expect(query('edit-dealer-profile-menu')).toBeNull();
        });

        it('opens the file picker and closes the menu from Upload photo', async () => {
            await clickAvatar();
            const fileInput = fixture.nativeElement.querySelector(
                'input[type="file"]',
            ) as HTMLInputElement;
            const pickerSpy = vi.spyOn(fileInput, 'click').mockReturnValue(undefined);

            (query('edit-dealer-upload-photo-btn') as HTMLButtonElement).click();
            fixture.detectChanges();
            await fixture.whenStable();

            expect(pickerSpy).toHaveBeenCalled();
            expect(query('edit-dealer-profile-menu')).toBeNull();
        });

        it('renders the replace hint as static text, not a control', () => {
            const hint = fixture.nativeElement.querySelector('.edit-dealer__profile-hint');

            expect(hint.textContent.trim()).toBe('Click to replace');
            expect(hint.tagName).toBe('SPAN');
        });

        it('closes the menu when the modal closes', async () => {
            await clickAvatar();

            fixture.componentRef.setInput('isVisible', false);
            fixture.detectChanges();
            await fixture.whenStable();
            fixture.componentRef.setInput('isVisible', true);
            fixture.detectChanges();
            await fixture.whenStable();

            expect(query('edit-dealer-profile-menu')).toBeNull();
        });
    });

    describe('update button', () => {
        /** Reads the Update button's disabled state straight off the rendered control. */
        const isUpdateDisabled = (): boolean =>
            (
                fixture.nativeElement.querySelector(
                    '.edit-dealer__submit button',
                ) as HTMLButtonElement
            ).disabled;

        const openHydrated = async (): Promise<void> => {
            fixture.componentRef.setInput(
                'dealer',
                mapDealerToEditHydration(flatDealerRecord as unknown as ApiDealerInformation),
            );
            fixture.componentRef.setInput('isVisible', true);
            fixture.detectChanges();
            await fixture.whenStable();
        };

        const setField = async (field: string, value: string): Promise<void> => {
            component.dealerForm.get(field)?.setValue(value);
            fixture.detectChanges();
            await fixture.whenStable();
        };

        const openWithPhone = async (contactNumber: string): Promise<void> => {
            fixture.componentRef.setInput(
                'dealer',
                mapDealerToEditHydration({
                    ...flatDealerRecord,
                    contactNumber,
                } as unknown as ApiDealerInformation),
            );
            fixture.componentRef.setInput('isVisible', true);
            fixture.detectChanges();
            await fixture.whenStable();
        };

        it('shows why Update is disabled when the stored phone number is not 10 digits', async () => {
            await openWithPhone('+1 (555) 0101-1000');
            await setField('businessName', 'Changed Co');

            const phone = component.dealerForm.get('contactPersonPhone');
            expect(phone?.invalid).toBe(true);
            expect(phone?.touched).toBe(true);
            expect(isUpdateDisabled()).toBe(true);
        });

        it('enables Update after an edit when the stored phone number is valid', async () => {
            await openWithPhone('+1 (555) 010-1000');
            await setField('businessName', 'Changed Co');

            expect(component.dealerForm.get('contactPersonPhone')?.value).toBe('5550101000');
            expect(isUpdateDisabled()).toBe(false);
        });

        it('stays disabled on a freshly hydrated form', async () => {
            await openHydrated();

            expect(isUpdateDisabled()).toBe(true);
        });

        it('enables once a field differs from the hydrated value', async () => {
            await openHydrated();
            await setField('businessName', 'Green Iguana');

            expect(isUpdateDisabled()).toBe(false);
        });

        it('disables again when the edit is typed back to the original', async () => {
            await openHydrated();
            await setField('businessName', 'Green Iguana');
            expect(isUpdateDisabled()).toBe(false);

            await setField('businessName', 'Blue Iguana');

            expect(isUpdateDisabled()).toBe(true);
        });

        it('stays enabled while any other field is still changed', async () => {
            await openHydrated();
            await setField('businessName', 'Green Iguana');
            await setField('firstName', 'Jane');

            await setField('businessName', 'Blue Iguana');

            expect(isUpdateDisabled()).toBe(false);
        });

        it('disables again when every changed field is reverted', async () => {
            await openHydrated();
            await setField('businessName', 'Green Iguana');
            await setField('firstName', 'Jane');

            await setField('businessName', 'Blue Iguana');
            await setField('firstName', 'John');

            expect(isUpdateDisabled()).toBe(true);
        });

        it('treats a reverted city selection as unchanged', async () => {
            await openHydrated();
            await setField('city', 'Dallas|TX|SOUTH');
            expect(isUpdateDisabled()).toBe(false);

            await setField('city', 'Austin|TX|SOUTH');

            expect(isUpdateDisabled()).toBe(true);
        });

        it('stays disabled when a required field is emptied', async () => {
            await openHydrated();
            await setField('businessName', '');

            expect(isUpdateDisabled()).toBe(true);
        });

        it('does not emit an update for a reverted form', async () => {
            await openHydrated();
            await setField('businessName', 'Green Iguana');
            await setField('businessName', 'Blue Iguana');

            let emitted = false;
            component.update.subscribe(() => (emitted = true));
            (
                component as unknown as {
                    onUpdate: () => void;
                }
            ).onUpdate();

            expect(emitted).toBe(false);
        });

        it('starts from the new baseline when a different dealer is bound', async () => {
            await openHydrated();
            await setField('businessName', 'Green Iguana');
            expect(isUpdateDisabled()).toBe(false);

            fixture.componentRef.setInput('isVisible', false);
            fixture.detectChanges();
            await fixture.whenStable();

            fixture.componentRef.setInput(
                'dealer',
                mapDealerToEditHydration({
                    ...flatDealerRecord,
                    userId: 'u-2',
                    clientInformation: {
                        ...flatDealerRecord.clientInformation,
                        businessName: 'Red Iguana',
                    },
                } as unknown as ApiDealerInformation),
            );
            fixture.componentRef.setInput('isVisible', true);
            fixture.detectChanges();
            await fixture.whenStable();

            expect(component.dealerForm.get('businessName')?.value).toBe('Red Iguana');
            expect(isUpdateDisabled()).toBe(true);
        });
    });

    describe('active toggle', () => {
        const openHydrated = async (): Promise<void> => {
            fixture.componentRef.setInput(
                'dealer',
                mapDealerToEditHydration(flatDealerRecord as unknown as ApiDealerInformation),
            );
            fixture.componentRef.setInput('isVisible', true);
            fixture.detectChanges();
            await fixture.whenStable();
        };

        const toggle = (): HTMLElement =>
            fixture.nativeElement.querySelector('ntv-toggle-button') as HTMLElement;

        /** Clicks the switch the way the pantry's own click handler is reached. */
        const clickToggle = async (): Promise<void> => {
            (toggle().querySelector('button') ?? toggle()).dispatchEvent(
                new MouseEvent('click', { bubbles: true }),
            );
            fixture.detectChanges();
            await fixture.whenStable();
        };

        const warning = (): HTMLElement | null =>
            fixture.nativeElement.querySelector('app-confirmation-modal');

        it('warns instead of deactivating on the first click', async () => {
            await openHydrated();
            expect(component.isActive()).toBe(true);

            await clickToggle();

            expect(component.isActive()).toBe(true);
            expect(warning()?.getAttribute('title')).toBe('Deactivate Dealer');
        });

        it('explains that the dealer loses access', async () => {
            await openHydrated();

            await clickToggle();

            expect(warning()?.getAttribute('message')).toContain(
                'prevent the dealer from signing in and using the platform',
            );
        });

        it('deactivates once the warning is accepted', async () => {
            await openHydrated();
            await clickToggle();

            (
                component as unknown as {
                    onConfirmDeactivate: () => void;
                }
            ).onConfirmDeactivate();
            fixture.detectChanges();
            await fixture.whenStable();

            expect(component.isActive()).toBe(false);
            expect(warning()).toBeNull();
        });

        it('stays active when the warning is declined', async () => {
            await openHydrated();
            await clickToggle();

            (
                component as unknown as {
                    onCancelDeactivate: () => void;
                }
            ).onCancelDeactivate();
            fixture.detectChanges();
            await fixture.whenStable();

            expect(component.isActive()).toBe(true);
            expect(warning()).toBeNull();
        });

        it('reactivates without a warning', async () => {
            await openHydrated();
            await clickToggle();
            (
                component as unknown as {
                    onConfirmDeactivate: () => void;
                }
            ).onConfirmDeactivate();
            fixture.detectChanges();
            await fixture.whenStable();
            expect(component.isActive()).toBe(false);

            await clickToggle();

            expect(component.isActive()).toBe(true);
            expect(warning()).toBeNull();
        });

        it('enables Update once deactivation is accepted', async () => {
            await openHydrated();
            await clickToggle();
            (
                component as unknown as {
                    onConfirmDeactivate: () => void;
                }
            ).onConfirmDeactivate();
            fixture.detectChanges();
            await fixture.whenStable();

            const update = fixture.nativeElement.querySelector(
                '.edit-dealer__submit button',
            ) as HTMLButtonElement;
            expect(update.disabled).toBe(false);
        });

        it('leaves Update disabled when the warning is declined', async () => {
            await openHydrated();
            await clickToggle();
            (
                component as unknown as {
                    onCancelDeactivate: () => void;
                }
            ).onCancelDeactivate();
            fixture.detectChanges();
            await fixture.whenStable();

            const update = fixture.nativeElement.querySelector(
                '.edit-dealer__submit button',
            ) as HTMLButtonElement;
            expect(update.disabled).toBe(true);
        });
    });

    describe('profile image type', () => {
        const openHydrated = async (): Promise<void> => {
            fixture.componentRef.setInput(
                'dealer',
                mapDealerToEditHydration(flatDealerRecord as unknown as ApiDealerInformation),
            );
            fixture.componentRef.setInput('isVisible', true);
            fixture.detectChanges();
            await fixture.whenStable();
        };

        const fileInput = (): HTMLInputElement =>
            fixture.nativeElement.querySelector('input[type="file"]') as HTMLInputElement;

        /**
         * Drives the change handler with a chosen file. `input.files` is read-only and cannot be
         * assigned in a browser, so the event target is stood in for.
         */
        const pick = async (name: string, type: string): Promise<void> => {
            const file = new File(['x'], name, { type });
            const target = { files: [file], value: name } as unknown as HTMLInputElement;
            (
                component as unknown as {
                    onProfileImageSelected: (e: Event) => void;
                }
            ).onProfileImageSelected({ target } as unknown as Event);
            fixture.detectChanges();
            await fixture.whenStable();
        };

        const error = (): string =>
            fixture.nativeElement
                .querySelector('[data-testid="edit-dealer-profile-error"]')
                ?.textContent?.trim() ?? '';

        it('offers only still-image types to the picker', async () => {
            await openHydrated();

            const accept = fileInput().getAttribute('accept') ?? '';
            expect(accept).toContain('image/png');
            expect(accept).toContain('image/jpeg');
            expect(accept).not.toContain('image/gif');
            expect(accept).not.toContain('image/*');
        });

        it('accepts a png', async () => {
            await openHydrated();
            let emitted: File | null = null;
            component.profileImageSelected.subscribe((f) => (emitted = f));

            await pick('avatar.png', 'image/png');

            expect(emitted!.name).toBe('avatar.png');
            expect(error()).toBe('');
        });

        it('rejects a gif and keeps the existing avatar', async () => {
            await openHydrated();
            let emitted = false;
            component.profileImageSelected.subscribe(() => (emitted = true));

            await pick('spin.gif', 'image/gif');

            expect(emitted).toBe(false);
            expect(error()).toContain('Animated GIFs and videos are not supported');
        });

        it('rejects a video', async () => {
            await openHydrated();
            let emitted = false;
            component.profileImageSelected.subscribe(() => (emitted = true));

            await pick('clip.mp4', 'video/mp4');

            expect(emitted).toBe(false);
            expect(error()).not.toBe('');
        });

        it('rejects an svg', async () => {
            await openHydrated();

            await pick('logo.svg', 'image/svg+xml');

            expect(error()).not.toBe('');
        });

        it('falls back to the extension when the browser reports no type', async () => {
            await openHydrated();
            let emitted = false;
            component.profileImageSelected.subscribe(() => (emitted = true));

            await pick('avatar.JPG', '');

            expect(emitted).toBe(true);
            expect(error()).toBe('');
        });

        it('rejects an unknown extension when the browser reports no type', async () => {
            await openHydrated();

            await pick('payload.mov', '');

            expect(error()).not.toBe('');
        });

        it('clears the rejection once an accepted file is picked', async () => {
            await openHydrated();
            await pick('spin.gif', 'image/gif');
            expect(error()).not.toBe('');

            await pick('avatar.png', 'image/png');

            expect(error()).toBe('');
        });

        it('leaves Update disabled after a rejected pick', async () => {
            await openHydrated();

            await pick('spin.gif', 'image/gif');

            const update = fixture.nativeElement.querySelector(
                '.edit-dealer__submit button',
            ) as HTMLButtonElement;
            expect(update.disabled).toBe(true);
        });
    });

    describe('city autocomplete', () => {
        const openHydrated = async (): Promise<void> => {
            fixture.componentRef.setInput(
                'dealer',
                mapDealerToEditHydration(flatDealerRecord as unknown as ApiDealerInformation),
            );
            fixture.componentRef.setInput('isVisible', true);
            fixture.detectChanges();
            await fixture.whenStable();
        };

        /** The autocomplete's trigger, which is a plain `ntv-input` carrying the selected label. */
        const cityInput = (): HTMLInputElement | null =>
            fixture.nativeElement.querySelector('[data-testid="edit-dealer-city"] input');

        it('loads the unfiltered first page for the dropdown', async () => {
            await openHydrated();

            expect(cityService.getCitiesPage).toHaveBeenCalledWith(1, 50, '');
        });

        it('shows the hydrated city as `City, State` without it being on a loaded page', async () => {
            await openHydrated();

            expect(component.dealerForm.get('city')?.value).toBe('Austin|TX|SOUTH');
            expect(cityInput()?.value).toBe('Austin, TX');
        });

        it('fills State and Region from the picked city', async () => {
            await openHydrated();

            (
                component as unknown as {
                    onCitySelected: (event: unknown) => void;
                }
            ).onCitySelected({
                value: 'Dallas|TX|SOUTH',
                option: {
                    label: 'Dallas, Texas',
                    value: 'Dallas|TX|SOUTH',
                    stateLabel: 'Texas',
                    region: 'SOUTH',
                },
            });
            await fixture.whenStable();

            const values = component.dealerForm.getRawValue() as Record<string, string>;
            expect(values['state']).toBe('Texas');
            expect(values['region']).toBe('SOUTH');
        });
    });

    describe('reset password cooldown', () => {
        /** Opens the modal on the sample dealer and settles the hydration effect. */
        const openHydrated = async (): Promise<void> => {
            fixture.componentRef.setInput(
                'dealer',
                mapDealerToEditHydration(flatDealerRecord as unknown as ApiDealerInformation),
            );
            fixture.componentRef.setInput('isVisible', true);
            fixture.detectChanges();
            await fixture.whenStable();
        };

        const resetButton = (): HTMLButtonElement =>
            fixture.nativeElement.querySelector(
                '.edit-dealer__reset-password button',
            ) as HTMLButtonElement;

        /** The inline hint rendered under the Reset Password button. */
        const hint = (): string =>
            fixture.nativeElement
                .querySelector('[data-testid="edit-dealer-password-status"]')
                ?.textContent?.trim() ?? '';

        it('reads the cooldown from the expiry endpoint for the bound dealer', async () => {
            await openHydrated();

            expect(dealerService.getDealerChangePasswordCooldownTtl).toHaveBeenCalledWith('u-1');
        });

        it('leaves Reset Password enabled when the dealer is not under cooldown', async () => {
            await openHydrated();

            expect(resetButton().disabled).toBe(false);
        });

        it('disables Reset Password and counts down when the server reports a cooldown', async () => {
            dealerService.getDealerChangePasswordCooldownTtl.mockReturnValue(of({ ttl: 288 }));

            await openHydrated();

            expect(resetButton().disabled).toBe(true);
            expect(hint()).toContain('Resend in 4 mins 48 secs');
        });

        it('re-reads the cooldown when a different dealer is bound', async () => {
            await openHydrated();

            fixture.componentRef.setInput('isVisible', false);
            fixture.detectChanges();
            await fixture.whenStable();

            fixture.componentRef.setInput(
                'dealer',
                mapDealerToEditHydration({
                    ...flatDealerRecord,
                    userId: 'u-2',
                } as unknown as ApiDealerInformation),
            );
            fixture.componentRef.setInput('isVisible', true);
            fixture.detectChanges();
            await fixture.whenStable();

            expect(dealerService.getDealerChangePasswordCooldownTtl).toHaveBeenCalledWith('u-2');
        });

        it('starts the countdown from the ttl the send reports', async () => {
            await openHydrated();

            resetButton().click();
            fixture.detectChanges();
            await fixture.whenStable();

            expect(dealerService.changeDealerPasswordWithCooldown).toHaveBeenCalledWith('u-1');
            expect(resetButton().disabled).toBe(true);
            expect(hint()).toContain('Resend in 5 mins 0 secs');
        });

        it('falls back to the local minimum when the send reports no usable ttl', async () => {
            dealerService.changeDealerPasswordWithCooldown.mockReturnValue(of({ ttl: 0 }));
            await openHydrated();

            resetButton().click();
            fixture.detectChanges();
            await fixture.whenStable();

            expect(resetButton().disabled).toBe(true);
            expect(hint()).toContain('Resend in 5 mins 0 secs');
        });
    });

    describe('email address', () => {
        /** Opens the modal on the sample dealer and settles the hydration effect. */
        const openHydrated = async (): Promise<void> => {
            fixture.componentRef.setInput(
                'dealer',
                mapDealerToEditHydration(flatDealerRecord as unknown as ApiDealerInformation),
            );
            fixture.componentRef.setInput('isVisible', true);
            fixture.detectChanges();
            await fixture.whenStable();
        };

        /** Waits past the validator's 500ms debounce so its lookup can settle. */
        const settleAsyncValidator = async (): Promise<void> => {
            await new Promise((resolve) => setTimeout(resolve, 600));
            await fixture.whenStable();
        };

        it('leaves the control editable after hydration', async () => {
            await openHydrated();

            expect(component.dealerForm.get('emailAddress')?.enabled).toBe(true);
        });

        it('does not look up the address the form was hydrated with', async () => {
            await openHydrated();
            await settleAsyncValidator();

            expect(usersService.getAll).not.toHaveBeenCalled();
            expect(component.dealerForm.get('emailAddress')?.touched).toBe(false);
        });

        it('rejects an address already used by another account', async () => {
            await openHydrated();
            usersService.getAll.mockReturnValue(
                of(usersResponseWith('u-2', 'taken@example.com')) as never,
            );

            component.dealerForm.get('emailAddress')?.setValue('taken@example.com');
            await settleAsyncValidator();

            expect(component.dealerForm.get('emailAddress')?.errors?.['emailTaken']).toBe(true);
        });

        it('accepts an address that belongs to no other account', async () => {
            await openHydrated();

            component.dealerForm.get('emailAddress')?.setValue('fresh@example.com');
            await settleAsyncValidator();

            expect(usersService.getAll).toHaveBeenCalled();
            expect(component.dealerForm.get('emailAddress')?.valid).toBe(true);
        });

        it('accepts the dealer own address when the lookup matches itself', async () => {
            await openHydrated();
            usersService.getAll.mockReturnValue(
                of(usersResponseWith('u-1', 'renamed@example.com')) as never,
            );

            component.dealerForm.get('emailAddress')?.setValue('renamed@example.com');
            await settleAsyncValidator();

            expect(component.dealerForm.get('emailAddress')?.valid).toBe(true);
        });

        /** The inline validation message rendered under the email field. */
        const emailError = (): string =>
            fixture.nativeElement
                .querySelector('[data-testid="edit-dealer-email-error"]')
                ?.textContent?.trim() ?? '';

        /** Edits the field the way a keystroke does — `setValue` alone leaves it pristine. */
        const typeEmail = async (value: string): Promise<void> => {
            const control = component.dealerForm.get('emailAddress');
            control?.setValue(value);
            control?.markAsDirty();
            await settleAsyncValidator();
            fixture.detectChanges();
        };

        it('shows an inline message for a malformed address', async () => {
            await openHydrated();

            await typeEmail('princev2@dealer');

            expect(emailError()).toBe('Enter a valid email address');
        });

        it('shows an inline message when the address is taken', async () => {
            await openHydrated();
            usersService.getAll.mockReturnValue(
                of(usersResponseWith('u-2', 'taken@example.com')) as never,
            );

            await typeEmail('taken@example.com');

            expect(emailError()).toBe('Email Address is already taken');
        });

        it('shows no inline message for a valid address', async () => {
            await openHydrated();

            await typeEmail('fresh@example.com');

            expect(emailError()).toBe('');
        });

        it('carries the edited address into the update payload', async () => {
            await openHydrated();

            let emitted: {
                emailAddress: string;
                initialEmail: string;
            } | null = null;
            component.update.subscribe((payload) => (emitted = payload));

            component.dealerForm.get('emailAddress')?.setValue('renamed@example.com');
            component.dealerForm.markAsDirty();
            await settleAsyncValidator();
            (
                component as unknown as {
                    onUpdate: () => void;
                }
            ).onUpdate();

            expect(emitted!.emailAddress).toBe('renamed@example.com');
            expect(emitted!.initialEmail).toBe('dealer@example.com');
        });
    });

    describe('account status captions', () => {
        /** Opens the modal on the sample dealer plus the given account status fields. */
        const openWith = async (record: Record<string, unknown>): Promise<void> => {
            fixture.componentRef.setInput(
                'dealer',
                mapDealerToEditHydration({
                    ...flatDealerRecord,
                    ...record,
                } as unknown as ApiDealerInformation),
            );
            fixture.componentRef.setInput('isVisible', true);
            fixture.detectChanges();
            await fixture.whenStable();
        };

        const emailStatus = (): HTMLElement | null =>
            fixture.nativeElement.querySelector('[data-testid="edit-dealer-email-status"]');

        const passwordStatus = (): string =>
            fixture.nativeElement
                .querySelector('[data-testid="edit-dealer-password-status"]')
                ?.textContent?.trim() ?? '';

        it('captions a verified email address', async () => {
            await openWith({ emailVerified: true });

            expect(emailStatus()?.textContent?.trim()).toBe('Verified');
            expect(emailStatus()?.classList).toContain('edit-dealer__field-hint--verified');
        });

        it('flags an unverified email address', async () => {
            await openWith({ emailVerified: false });

            expect(emailStatus()?.textContent?.trim()).toBe('Not Verified');
            expect(emailStatus()?.classList).toContain('edit-dealer__field-hint--unverified');
        });

        it('reads a null verification state as unverified', async () => {
            await openWith({ emailVerified: null });

            expect(emailStatus()?.textContent?.trim()).toBe('Not Verified');
            expect(emailStatus()?.classList).toContain('edit-dealer__field-hint--unverified');
        });

        it('renders no email caption when the record omits the field entirely', async () => {
            await openWith({});

            expect(emailStatus()).toBeNull();
        });

        it('ages the last password reset under the Reset Password button', async () => {
            await openWith({
                lastPasswordReset: new Date(Date.now() - 94 * 86400000).toISOString(),
            });

            expect(passwordStatus()).toBe('Last changed 94 days ago');
        });

        it('renders no password caption for an account that was never reset', async () => {
            await openWith({ lastPasswordReset: null });

            expect(passwordStatus()).toBe('');
        });

        it('lets the parent override both captions', async () => {
            fixture.componentRef.setInput('emailStatusLabel', 'Pending verification');
            fixture.componentRef.setInput('passwordStatusLabel', 'Never changed');
            await openWith({ emailVerified: true, lastPasswordReset: null });

            expect(emailStatus()?.textContent?.trim()).toBe('Pending verification');
            expect(emailStatus()?.classList).not.toContain('edit-dealer__field-hint--verified');
            expect(passwordStatus()).toBe('Never changed');
        });
    });
});

describe('formatLastPasswordChange', () => {
    it('formats a reset earlier the same day as today', () => {
        expect(formatLastPasswordChange(new Date().toISOString())).toBe('Last changed today');
    });

    it('formats a reset one day back as yesterday', () => {
        const yesterday = new Date(Date.now() - 86400000 - 1000).toISOString();

        expect(formatLastPasswordChange(yesterday)).toBe('Last changed yesterday');
    });

    it('counts whole days for older resets', () => {
        const then = new Date(Date.now() - 94 * 86400000).toISOString();

        expect(formatLastPasswordChange(then)).toBe('Last changed 94 days ago');
    });

    it('returns empty for a missing or unparseable timestamp', () => {
        expect(formatLastPasswordChange(null)).toBe('');
        expect(formatLastPasswordChange(undefined)).toBe('');
        expect(formatLastPasswordChange('not-a-date')).toBe('');
    });
});

describe('mapDealerToEditHydration', () => {
    it('maps the flat `GET /api/users/:id` payload', () => {
        const hydration = mapDealerToEditHydration(
            flatDealerRecord as unknown as ApiDealerInformation,
        );

        expect(hydration.userId).toBe('u-1');
        expect(hydration.businessName).toBe('Blue Iguana');
        expect(hydration.initialEmail).toBe('dealer@example.com');
        expect(hydration.clientInformationId).toBe('ci-1');
    });

    it('maps the nested `GET /api/dealers` payload', () => {
        const { clientInformation, ...user } = flatDealerRecord;
        const hydration = mapDealerToEditHydration({
            user,
            clientInformation,
        } as unknown as ApiDealerInformation);

        expect(hydration.userId).toBe('u-1');
        expect(hydration.businessName).toBe('Blue Iguana');
        expect(hydration.initialEmail).toBe('dealer@example.com');
    });

    it('reads clientInformation off the first client assignment when not top level', () => {
        const { clientInformation, ...user } = flatDealerRecord;
        const hydration = mapDealerToEditHydration({
            ...user,
            userClientAssignments: [{ clientInformation }],
        } as unknown as ApiDealerInformation);

        expect(hydration.businessName).toBe('Blue Iguana');
        expect(hydration.dealerAlias).toBe('NCMPS-BLUEIGUANA-9921');
    });

    it('falls back to the owner full name when contactPerson metadata is missing', () => {
        const hydration = mapDealerToEditHydration({
            ...flatDealerRecord,
            clientInformation: { ...flatDealerRecord.clientInformation, metadata: null },
        } as unknown as ApiDealerInformation);

        expect(hydration.contactPerson).toBe('John Doe');
    });

    it('returns an empty payload for a null record', () => {
        expect(mapDealerToEditHydration(null).userId).toBe('');
    });
});
