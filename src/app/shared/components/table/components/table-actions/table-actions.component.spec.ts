/** Angular Imports */
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

/** Local Imports */
import { TableAction } from '@shared/interfaces/table.interface';
import { TableActionsComponent } from './table-actions.component';
import { TableActionService } from './table-actions.service';

describe('TableActionsComponent', () => {
    let fixture: ComponentFixture<TableActionsComponent>;
    let emitted: {
        action: string;
        row: object;
    }[];

    const actions: TableAction[] = [
        { icon: 'copy', name: 'Clone', color: '#000' },
        {
            icon: 'upload',
            name: 'Push Updates to All Licenses',
            color: '#000',
            disabledWhenEmpty: 'assignedLicenses',
            disabledTooltip: 'No licenses assigned to this playlist yet.',
        },
    ];

    const render = async (row: object): Promise<void> => {
        fixture.componentRef.setInput('actions', actions);
        fixture.componentRef.setInput('rowData', row);
        fixture.detectChanges();
        await fixture.whenStable();

        (
            fixture.nativeElement.querySelector('.table-actions > button') as HTMLButtonElement
        ).click();
        fixture.detectChanges();
        await fixture.whenStable();
    };

    const item = (name: string): HTMLElement =>
        document.querySelector(`.action-item[name="${name}"]`) as HTMLElement;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [TableActionsComponent],
            providers: [provideZonelessChangeDetection()],
        }).compileComponents();

        emitted = [];
        TestBed.inject(TableActionService).actionClick.subscribe((event) => emitted.push(event));
        fixture = TestBed.createComponent(TableActionsComponent);
    });

    afterEach(() => fixture.destroy());

    it('disables an action whose field is empty, with its tooltip', async () => {
        await render({ assignedLicenses: [] });

        const push = item('Push Updates to All Licenses');
        expect(push.classList).toContain('action-item--disabled');
        expect(push.getAttribute('title')).toBe('No licenses assigned to this playlist yet.');
        expect(push.getAttribute('aria-disabled')).toBe('true');
    });

    it('does not emit a disabled action when clicked', async () => {
        await render({ assignedLicenses: [] });

        item('Push Updates to All Licenses').click();

        expect(emitted).toEqual([]);
    });

    it('keeps the action enabled, without a tooltip, when its field has entries', async () => {
        const row = { assignedLicenses: ['l-1'] };
        await render(row);

        const push = item('Push Updates to All Licenses');
        expect(push.classList).not.toContain('action-item--disabled');
        expect(push.getAttribute('title')).toBeNull();

        push.click();

        expect(emitted).toEqual([{ action: 'Push Updates to All Licenses', row }]);
    });

    it('leaves actions without disabledWhenEmpty alone', async () => {
        const row = { assignedLicenses: [] };
        await render(row);

        item('Clone').click();

        expect(item('Clone')?.classList.contains('action-item--disabled') ?? false).toBe(false);
        expect(emitted).toEqual([{ action: 'Clone', row }]);
    });
});
