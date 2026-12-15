import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { CreateUserStepsService } from '@core';
import { DealerService } from '@core/services/dealer/dealer.service';
import { ToastService } from '@shared/components/toast/toast.service';

import { SelectDealerComponent } from './select-dealer.component';

/** Builds a dealer record the way `/api/dealers` returns it. */
function apiDealer(id: string, name: string, alias: string, hosts: number, licenses: number) {
    return {
        clientInformation: { businessName: name, ownerId: id, alias },
        hosts: { total: hosts },
        licenses: { total: licenses },
    };
}

describe('SelectDealerComponent', () => {
    let fixture: ComponentFixture<SelectDealerComponent>;
    let element: HTMLElement;
    let stepsService: {
        selectedUserType: ReturnType<typeof signal>;
        currentStepIndex: ReturnType<typeof signal>;
        getDraft: ReturnType<typeof vi.fn>;
        patchDraftStep: ReturnType<typeof vi.fn>;
        setValidStep: ReturnType<typeof vi.fn>;
        setInvalidStep: ReturnType<typeof vi.fn>;
        updateStep: ReturnType<typeof vi.fn>;
    };
    let toast: { success: ReturnType<typeof vi.fn> };

    const query = (testId: string): HTMLElement | null =>
        element.querySelector(`[data-testid="${testId}"]`);
    const queryAll = (testId: string): HTMLElement[] =>
        Array.from(element.querySelectorAll(`[data-testid="${testId}"]`));
    const click = async (target: HTMLElement | null): Promise<void> => {
        (target?.querySelector('button') ?? target)?.click();
        fixture.detectChanges();
        await fixture.whenStable();
    };

    beforeEach(async () => {
        stepsService = {
            selectedUserType: signal({ id: 'dealerAdmin', label: 'Dealer Admin' }),
            currentStepIndex: signal(2),
            getDraft: vi.fn().mockReturnValue({}),
            patchDraftStep: vi.fn(),
            setValidStep: vi.fn(),
            setInvalidStep: vi.fn(),
            updateStep: vi.fn(),
        };
        toast = { success: vi.fn() };

        await TestBed.configureTestingModule({
            imports: [SelectDealerComponent],
            providers: [
                provideZonelessChangeDetection(),
                { provide: CreateUserStepsService, useValue: stepsService },
                { provide: ToastService, useValue: toast },
                {
                    provide: DealerService,
                    useValue: {
                        getAll: vi.fn().mockReturnValue(
                            of({
                                data: [
                                    apiDealer('d1', 'Lone Star Signage', 'lonestar', 3, 15),
                                    apiDealer('d2', 'Sunbelt Media', 'sunbelt', 2, 11),
                                    apiDealer('d3', 'Pacific Screens', 'pacific', 1, 4),
                                ],
                                meta: { pagination: { totalCount: 3 } },
                            }),
                        ),
                    },
                },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(SelectDealerComponent);
        element = fixture.nativeElement;
        fixture.detectChanges();
        await fixture.whenStable();
    });

    it('shows the empty state before any dealer is added', () => {
        expect(query('select-dealer-empty')?.textContent).toContain('No dealers assigned yet');
        expect(query('select-dealer-table')).toBeNull();
    });

    it('adds the ticked dealers, saves them and shows a toast', async () => {
        await click(query('select-dealer-add'));
        const items = queryAll('add-dealers-item');
        expect(items.length).toBe(3);

        await click(items[0]);
        await click(items[1]);
        expect(query('add-dealers-count')?.textContent?.trim()).toBe('2 selected');

        await click(query('add-dealers-confirm'));

        const rows = queryAll('select-dealer-row');
        expect(rows.length).toBe(2);
        expect(rows[0].textContent).toContain('Lone Star Signage');
        expect(rows[0].textContent).toContain('lonestar');
        expect(rows[0].textContent).toContain('15');
        expect(query('select-dealer-note')?.textContent?.trim()).toBe('Showing 2 of 2 dealers');
        expect(toast.success).toHaveBeenCalledWith('2 dealers assigned');
        expect(stepsService.patchDraftStep).toHaveBeenLastCalledWith(
            'dealerAdmin',
            'select-dealer',
            expect.objectContaining({ selectedDealers: expect.any(Array) }),
        );
        expect(query('add-dealers-dialog')).toBeNull();
    });

    it('leaves already assigned dealers out of the dialog', async () => {
        await click(query('select-dealer-add'));
        await click(queryAll('add-dealers-item')[0]);
        await click(query('add-dealers-confirm'));

        await click(query('select-dealer-add'));
        const names = queryAll('add-dealers-item').map((item) => item.textContent ?? '');
        expect(names.length).toBe(2);
        expect(names.some((name) => name.includes('Lone Star Signage'))).toBe(false);
    });

    it('removes a dealer and locks the next steps when none are left', async () => {
        await click(query('select-dealer-add'));
        await click(queryAll('add-dealers-item')[0]);
        await click(query('add-dealers-confirm'));

        await click(query('select-dealer-remove'));

        expect(query('select-dealer-empty')).not.toBeNull();
        expect(stepsService.setInvalidStep).toHaveBeenCalledWith(2);
    });

    it('says when no assigned dealer matches the search', async () => {
        await click(query('select-dealer-add'));
        await click(queryAll('add-dealers-item')[0]);
        await click(query('add-dealers-confirm'));

        const search = query('select-dealer-search') as HTMLInputElement;
        search.value = 'zzz';
        search.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        await fixture.whenStable();

        expect(element.textContent).toContain('No assigned dealers match your search.');
        expect(query('select-dealer-note')?.textContent?.trim()).toBe('Showing 0 of 1 dealer');
    });
});
