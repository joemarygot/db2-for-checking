import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { ApiUserAssignedDealer, UsersService } from '@core';
import { DealerService } from '@core/services/dealer/dealer.service';
import { ToastService } from '@shared/components/toast/toast.service';

import { DealersComponent } from './dealers.component';

/** Builds an assigned dealer row with made-up values. */
function makeDealer(index: number): ApiUserAssignedDealer {
    return {
        dealerId: `dealer-${index}`,
        businessName: `Sample Dealer ${index}`,
        alias: `sample-${index}`,
        hostCount: index,
        licenseCount: index * 2,
        dateAdded: '2026-12-01T10:00:00.000Z',
    };
}

describe('DealersComponent', () => {
    let fixture: ComponentFixture<DealersComponent>;
    let getAssignedDealers: ReturnType<typeof vi.fn>;
    let unassignDealer: ReturnType<typeof vi.fn>;
    const dealers = Array.from({ length: 12 }, (_, index) => makeDealer(index + 1));

    /** Reads the rows handed to the table. */
    function rows(): ApiUserAssignedDealer[] {
        return (
            fixture.componentInstance as unknown as { visibleDealers(): ApiUserAssignedDealer[] }
        ).visibleDealers();
    }

    beforeEach(async () => {
        getAssignedDealers = vi.fn().mockReturnValue(of({ data: dealers }));
        unassignDealer = vi.fn().mockReturnValue(of({ data: dealers.slice(1) }));

        await TestBed.configureTestingModule({
            imports: [DealersComponent],
            providers: [
                provideZonelessChangeDetection(),
                {
                    provide: UsersService,
                    useValue: {
                        getAssignedDealers,
                        unassignDealer,
                        assignDealers: vi.fn(),
                    } as unknown as UsersService,
                },
                {
                    provide: DealerService,
                    useValue: { getAll: vi.fn() } as unknown as DealerService,
                },
                {
                    provide: ToastService,
                    useValue: { success: vi.fn(), error: vi.fn() } as unknown as ToastService,
                },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(DealersComponent);
        fixture.componentRef.setInput('userId', 'admin-1');
        await fixture.whenStable();
    });

    it('loads the dealers of the given Dealer Admin', () => {
        expect(getAssignedDealers).toHaveBeenCalledWith('admin-1');
    });

    it('shows 10 rows and the Showing text, then more after Show More', async () => {
        expect(rows().length).toBe(10);
        expect(
            fixture.nativeElement.querySelector('[data-testid="single-user-dealers-showing"]')
                .textContent,
        ).toContain('Showing 10 of 12 dealers');

        (fixture.componentInstance as unknown as { onShowMore(): void }).onShowMore();
        await fixture.whenStable();

        expect(rows().length).toBe(12);
    });

    it('filters the rows by the search text', async () => {
        const input: HTMLInputElement = fixture.nativeElement.querySelector(
            '[data-testid="single-user-dealers-search"]',
        );
        input.value = 'Dealer 12';
        input.dispatchEvent(new Event('input'));
        await fixture.whenStable();

        expect(rows().length).toBe(1);
    });

    it('removes a dealer only after the confirmation', async () => {
        (
            fixture.componentInstance as unknown as {
                onActionClick(event: { action: string; row: ApiUserAssignedDealer }): void;
            }
        ).onActionClick({ action: 'Delete', row: dealers[0] });
        await fixture.whenStable();
        expect(unassignDealer).not.toHaveBeenCalled();

        (fixture.componentInstance as unknown as { confirmRemove(): void }).confirmRemove();
        await fixture.whenStable();

        expect(unassignDealer).toHaveBeenCalledWith('admin-1', 'dealer-1');
    });
});
