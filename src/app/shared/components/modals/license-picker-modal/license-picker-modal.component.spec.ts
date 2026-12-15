/** Angular Imports */
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

/** Local Imports */
import { LicensePickerModalComponent } from './license-picker-modal.component';
import { UIAssignableLicense } from './license-picker-modal.interfaces';

describe('LicensePickerModalComponent', () => {
    let fixture: ComponentFixture<LicensePickerModalComponent>;
    let component: LicensePickerModalComponent;
    let host: HTMLElement;

    const licenses: UIAssignableLicense[] = [
        { id: 'l-1', label: 'License # 1' },
        { id: 'l-2', label: 'License # 2' },
        { id: 'l-3', label: 'License # 3' },
    ];

    const query = (testId: string): HTMLElement | null =>
        host.querySelector(`[data-testid="${testId}"]`);

    const queryAll = (testId: string): HTMLElement[] =>
        Array.from(host.querySelectorAll<HTMLElement>(`[data-testid="${testId}"]`));

    const submitButton = (): HTMLButtonElement =>
        host.querySelector('ntv-button.license-picker__submit button') as HTMLButtonElement;

    const render = async (inputs: Record<string, unknown> = {}): Promise<void> => {
        fixture.componentRef.setInput('title', 'Unassign License');
        fixture.componentRef.setInput('submitText', 'Unassign Licenses');
        fixture.componentRef.setInput('licenses', licenses);
        for (const [key, value] of Object.entries(inputs))
            fixture.componentRef.setInput(key, value);
        fixture.detectChanges();
        await fixture.whenStable();
    };

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [LicensePickerModalComponent],
            providers: [provideZonelessChangeDetection()],
        }).compileComponents();

        fixture = TestBed.createComponent(LicensePickerModalComponent);
        component = fixture.componentInstance;
        host = fixture.nativeElement;
    });

    it('renders the title, subtitle and one row per license', async () => {
        await render({ subtitle: 'Check the license you wish to unassign from this host.' });

        expect(query('license-picker-title')?.textContent).toContain('Unassign License');
        expect(query('license-picker-subtitle')?.textContent).toContain('unassign from this host');
        expect(queryAll('license-picker-label').map((el) => el.textContent?.trim())).toEqual([
            'License # 1',
            'License # 2',
            'License # 3',
        ]);
    });

    it('shows skeleton rows instead of the list while loading', async () => {
        await render({ isLoading: true });

        expect(queryAll('license-picker-skeleton').length).toBe(3);
        expect(
            host.querySelectorAll('[data-testid="license-picker-skeleton"] ntv-skeleton').length,
        ).toBe(6);
        expect(queryAll('license-picker-label').length).toBe(0);
        expect(query('license-picker-empty')).toBeNull();
    });

    it('swaps the skeleton rows for the list once loaded', async () => {
        await render({ isLoading: true });
        fixture.componentRef.setInput('isLoading', false);
        fixture.detectChanges();

        expect(queryAll('license-picker-skeleton').length).toBe(0);
        expect(queryAll('license-picker-label').length).toBe(3);
    });

    it('shows the empty text when there are no licenses', async () => {
        await render({ licenses: [], emptyText: 'No licenses are assigned to this host.' });

        expect(query('license-picker-empty')?.textContent).toContain(
            'No licenses are assigned to this host.',
        );
    });

    it('keeps submit disabled until a license is checked', async () => {
        await render();
        expect(submitButton().disabled).toBe(true);

        queryAll('license-picker-label')[0].click();
        fixture.detectChanges();

        expect(submitButton().disabled).toBe(false);
    });

    it('ignores clicks on a disabled license', async () => {
        await render({ licenses: [{ id: 'l-1', label: 'License # 1', disabled: true }] });

        queryAll('license-picker-label')[0].click();
        fixture.detectChanges();

        expect(submitButton().disabled).toBe(true);
    });

    it('emits the checked ids on submit, leaving unchecked ones out', async () => {
        const emitted: string[][] = [];
        component.submitted.subscribe((ids) => emitted.push(ids));
        await render();

        const labels = queryAll('license-picker-label');
        labels[0].click();
        labels[2].click();
        labels[2].click();
        labels[1].click();
        fixture.detectChanges();
        submitButton().click();

        expect(emitted).toEqual([['l-1', 'l-2']]);
    });

    it('drops checked ids that leave the list', async () => {
        const emitted: string[][] = [];
        component.submitted.subscribe((ids) => emitted.push(ids));
        await render();

        queryAll('license-picker-label')[0].click();
        queryAll('license-picker-label')[1].click();
        fixture.componentRef.setInput('licenses', licenses.slice(1));
        fixture.detectChanges();
        submitButton().click();

        expect(emitted).toEqual([['l-2']]);
    });

    it('locks the selection and close while submitting', async () => {
        let closed = 0;
        component.modalClose.subscribe(() => closed++);
        await render({ isSubmitting: true, submittingText: 'Unassigning...' });

        queryAll('license-picker-label')[0].click();
        (query('license-picker-cancel') as HTMLElement).click();
        fixture.detectChanges();

        expect(submitButton().disabled).toBe(true);
        expect(query('license-picker-submit')?.textContent).toContain('Unassigning...');
        expect(closed).toBe(0);
    });

    it('emits modalClose from Cancel', async () => {
        let closed = 0;
        component.modalClose.subscribe(() => closed++);
        await render();

        (query('license-picker-cancel') as HTMLElement).click();

        expect(closed).toBe(1);
    });

    it('shows the error message', async () => {
        await render({ errorMessage: 'Some licenses could not be unassigned. Please try again.' });

        expect(query('license-picker-error')?.textContent).toContain('could not be unassigned');
    });
});
