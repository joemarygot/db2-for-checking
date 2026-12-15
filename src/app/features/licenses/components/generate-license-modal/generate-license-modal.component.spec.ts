import type { MockedObject } from 'vitest';
/** Angular Imports */
import { Component, input, model, output, provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

/** Third Party Imports */
import { of } from 'rxjs';

/** Core Imports */
import { ApiDealerInformation } from '@core/services/dealer/dealer.interface';
import { DealerService } from '@core/services/dealer/dealer.service';
import { ApiGetAllResponse } from '@core/services/interfaces/pagination.interface';

/** Shared Imports */
import { AutocompleteComponent } from '@shared/components/autocomplete/autocomplete.component';

/** Local Imports */
import { GenerateLicenseModalComponent } from './generate-license-modal.component';

/** A dealer option as the modal hands it to the autocomplete. */
interface DealerOption {
    label: string;
    value: string;
}

/**
 * Stand-in for `app-autocomplete`, so the spec drives the dealer pick through the same outputs the
 * real dropdown emits, without rendering its overlay.
 */
@Component({
    selector: 'app-autocomplete',
    standalone: true,
    template: '',
})
class AutocompleteStubComponent {
    public options = input<DealerOption[]>([]);
    public config = input<unknown>();
    public loading = input<boolean>(false);
    public loadingMore = input<boolean>(false);
    public selectedOptions = model<DealerOption[]>([]);
    public onSelect = output<DealerOption | null>();
    public onScrollEnd = output<void>();
    public onSearch = output<string>();
}

/**
 * The first page of `GET /api/dealers`, trimmed to the fields the modal reads — hence the cast
 * below, since a full `ApiDealerInformation` carries far more than the modal touches.
 */
const DEALERS_RESPONSE = {
    data: [
        { user: { userId: 'dealer-1' }, clientInformation: { businessName: 'Acme Signage' } },
        { user: { userId: 'dealer-2' }, clientInformation: { businessName: 'Brightview Media' } },
    ],
    meta: {
        pagination: {
            totalCount: 2,
            page: 1,
            limit: 100,
            totalPages: 1,
            hasNextPage: false,
            hasPreviousPage: false,
        },
    },
} as unknown as ApiGetAllResponse<ApiDealerInformation>;

/** Range message the modal shows under the license count field. */
const COUNT_RANGE_ERROR = 'Only 1-50 licenses are allowed.';

describe('GenerateLicenseModalComponent', () => {
    let fixture: ComponentFixture<GenerateLicenseModalComponent>;
    let dealerService: MockedObject<DealerService>;

    const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const countInput = (): HTMLInputElement =>
        host().querySelector('.generate-modal ntv-input input') as HTMLInputElement;
    const generateButton = (): HTMLButtonElement =>
        host().querySelector('.generate-modal__footer button') as HTMLButtonElement;
    const dealerDropdown = (): AutocompleteStubComponent =>
        fixture.debugElement.query(By.directive(AutocompleteStubComponent))
            .componentInstance as AutocompleteStubComponent;
    const text = (): string => (host().textContent ?? '').replace(/\s+/g, ' ').trim();

    /** Types a value into the license count field the way the browser reports it. */
    const typeCount = async (value: string): Promise<void> => {
        const field = countInput();
        field.value = value;
        field.dispatchEvent(new Event('input', { bubbles: true }));
        await fixture.whenStable();
    };

    /** Presses a key in the license count field and reports whether the modal blocked it. */
    const pressKey = (key: string): boolean => {
        const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
        countInput().dispatchEvent(event);
        return event.defaultPrevented;
    };

    /** Pastes text into the license count field and reports whether the modal blocked it. */
    const paste = (pasted: string): boolean => {
        const clipboardData = new DataTransfer();
        clipboardData.setData('text', pasted);
        const event = new ClipboardEvent('paste', {
            clipboardData,
            bubbles: true,
            cancelable: true,
        });
        countInput().dispatchEvent(event);
        return event.defaultPrevented;
    };

    /** Picks a dealer from the dropdown, or clears the pick with `null`. */
    const selectDealer = async (option: DealerOption | null): Promise<void> => {
        dealerDropdown().onSelect.emit(option);
        await fixture.whenStable();
    };

    beforeEach(async () => {
        dealerService = {
            getAll: vi.fn().mockName('DealerService.getAll'),
        } as unknown as MockedObject<DealerService>;
        dealerService.getAll.mockReturnValue(of(DEALERS_RESPONSE));

        await TestBed.configureTestingModule({
            imports: [GenerateLicenseModalComponent],
            providers: [
                provideZonelessChangeDetection(),
                { provide: DealerService, useValue: dealerService },
            ],
        })
            .overrideComponent(GenerateLicenseModalComponent, {
                remove: { imports: [AutocompleteComponent] },
                add: { imports: [AutocompleteStubComponent] },
            })
            .compileComponents();

        fixture = TestBed.createComponent(GenerateLicenseModalComponent);
        fixture.componentRef.setInput('isVisible', true);
        await fixture.whenStable();
    });

    describe('dealers', () => {
        it('loads the first page of dealers once the modal is shown', () => {
            expect(dealerService.getAll).toHaveBeenCalledTimes(1);
            expect(dealerService.getAll).toHaveBeenCalledWith({
                limit: 100,
                page: 1,
                search: undefined,
                searchFields: undefined,
            });
        });

        it('offers the loaded dealers by business name in the dropdown', () => {
            expect(dealerDropdown().options()).toEqual([
                { label: 'Acme Signage', value: 'dealer-1' },
                { label: 'Brightview Media', value: 'dealer-2' },
            ]);
            expect(dealerDropdown().loading()).toBe(false);
        });
    });

    describe('license count input', () => {
        it('blocks the minus sign, so a negative value cannot be typed', () => {
            expect(pressKey('-')).toBe(true);
        });

        it('blocks the letters a number field would otherwise accept, and other non-digits', () => {
            ['e', 'E', '+', '.', ','].forEach((key) => {
                expect(pressKey(key), `key "${key}"`).toBe(true);
            });
        });

        it('lets digits through', () => {
            ['0', '5', '9'].forEach((key) => {
                expect(pressKey(key), `key "${key}"`).toBe(false);
            });
        });

        it('rejects a paste that holds anything but digits', () => {
            expect(paste('-5')).toBe(true);
            expect(paste('abc')).toBe(true);
            expect(paste('1e5')).toBe(true);
            expect(paste('12')).toBe(false);
        });

        it('keeps a field holding letters empty and the form without a count', async () => {
            await typeCount('abc');

            expect(countInput().value).toBe('');
            expect(fixture.componentInstance.form().count).toBeNull();
        });
    });

    describe('range error', () => {
        it(`shows "${COUNT_RANGE_ERROR}" for 0`, async () => {
            await typeCount('0');

            expect(text()).toContain(COUNT_RANGE_ERROR);
        });

        it(`shows "${COUNT_RANGE_ERROR}" for more than 50`, async () => {
            await typeCount('51');

            expect(text()).toContain(COUNT_RANGE_ERROR);
        });

        it('shows no error for a value from 1 to 50', async () => {
            for (const value of ['1', '25', '50']) {
                await typeCount(value);
                expect(text(), `value ${value}`).not.toContain(COUNT_RANGE_ERROR);
            }
        });

        it('clears the error once an out-of-range value is corrected or erased', async () => {
            await typeCount('51');
            await typeCount('50');
            expect(text()).not.toContain(COUNT_RANGE_ERROR);

            await typeCount('0');
            await typeCount('');
            expect(text()).not.toContain(COUNT_RANGE_ERROR);
        });
    });

    describe('Generate License button', () => {
        it('is disabled while neither field is filled in', () => {
            expect(generateButton().disabled).toBe(true);
        });

        it('stays disabled with a valid count but no dealer', async () => {
            await typeCount('10');

            expect(generateButton().disabled).toBe(true);
        });

        it('stays disabled with a dealer but no count', async () => {
            await selectDealer({ label: 'Acme Signage', value: 'dealer-1' });

            expect(generateButton().disabled).toBe(true);
        });

        it('stays disabled with a dealer but an out-of-range count', async () => {
            await selectDealer({ label: 'Acme Signage', value: 'dealer-1' });

            for (const value of ['0', '51']) {
                await typeCount(value);
                expect(generateButton().disabled, `count ${value}`).toBe(true);
            }
        });

        it('goes back to disabled when the dealer is cleared', async () => {
            await selectDealer({ label: 'Acme Signage', value: 'dealer-1' });
            await typeCount('10');
            await selectDealer(null);

            expect(generateButton().disabled).toBe(true);
        });

        it('enables once a dealer is picked and the count is from 1 to 50', async () => {
            await selectDealer({ label: 'Acme Signage', value: 'dealer-1' });
            await typeCount('10');

            expect(generateButton().disabled).toBe(false);
        });
    });
});
