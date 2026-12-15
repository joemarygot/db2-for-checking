/** Angular Imports */
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

/** Component Imports */
import { TableStateEvent } from '@ntv360/component-pantry';

/** Local Imports */
import { TableColumn } from '@shared/interfaces/table.interface';
import { TableComponent } from './table.component';

describe('TableComponent', () => {
    let component: TableComponent;
    let fixture: ComponentFixture<TableComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [TableComponent],
            providers: [provideZonelessChangeDetection()],
        }).compileComponents();

        fixture = TestBed.createComponent(TableComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    describe('refresh button', () => {
        it("forwards the pantry table's resetClick with the cleared state", () => {
            const emitted: unknown[] = [];
            component.resetClick.subscribe((state) => emitted.push(state));
            const cleared: TableStateEvent = {
                filters: {},
                sortField: null,
                sortOrder: 'asc',
                page: 1,
                pageSize: 20,
            };

            component.onResetClick(cleared);

            expect(emitted).toEqual([cleared]);
        });
    });

    describe('refresh button, columns', () => {
        const cleared: TableStateEvent = {
            filters: {},
            sortField: null,
            sortOrder: 'asc',
            page: 1,
            pageSize: 20,
        };

        it('puts the column visibility back to the defaults', () => {
            const table = (component as any).ntvTable();
            const reset = vi.spyOn(table, 'resetColumns');

            component.onResetClick(cleared);

            expect(reset).toHaveBeenCalledTimes(1);
        });

        it('leaves the columns alone while a refresh is already running', () => {
            fixture.componentRef.setInput('loadingOverlay', true);
            fixture.detectChanges();
            const table = (component as any).ntvTable();
            const reset = vi.spyOn(table, 'resetColumns').mockImplementation(() => undefined);

            component.onResetClick(cleared);

            expect(reset).not.toHaveBeenCalled();
        });
    });

    describe('expandable rows', () => {
        it('[E1] isRowExpanded is false for every row while nothing is expanded', () => {
            expect(component.isRowExpanded({ id: 'r-1' })).toBe(false);
        });

        it('[E2] isRowExpanded is true only for the row whose id matches', () => {
            fixture.componentRef.setInput('expandedRowId', 'r-1');

            expect(component.isRowExpanded({ id: 'r-1' })).toBe(true);
            expect(component.isRowExpanded({ id: 'r-2' })).toBe(false);
        });

        it('[E3] isRowExpanded compares against the configured rowIdField', () => {
            fixture.componentRef.setInput('rowIdField', 'key');
            fixture.componentRef.setInput('expandedRowId', 'k-2');

            expect(component.isRowExpanded({ id: 'k-2', key: 'k-1' })).toBe(false);
            expect(component.isRowExpanded({ id: 'x', key: 'k-2' })).toBe(true);
        });

        it('[E4] renders no detail row when no rowDetailTemplate is given', async () => {
            fixture.componentRef.setInput('columns', [{ field: 'name', header: 'Name' }]);
            fixture.componentRef.setInput('data', [{ id: 'r-1', name: 'One' }]);
            fixture.componentRef.setInput('expandedRowId', 'r-1');
            fixture.detectChanges();
            await fixture.whenStable();
            fixture.detectChanges();

            expect(
                fixture.nativeElement.querySelector('[data-testid="table-detail-row"]'),
            ).toBeNull();
        });
    });

    describe('row actions', () => {
        const columns: TableColumn[] = [
            { field: 'playlistName', header: 'Name' },
            {
                field: 'actions',
                header: 'Actions',
                type: 'actions',
                actions: [
                    {
                        icon: 'upload',
                        name: 'Push Updates to All Licenses',
                        disabledWhenEmpty: 'assignedLicenses',
                        disabledTooltip: 'No licenses assigned to this playlist yet.',
                    },
                ],
            },
        ];

        const rows = [
            { id: 'p-1', playlistName: 'Empty', assignedLicenses: [] },
            { id: 'p-2', playlistName: 'Assigned', assignedLicenses: ['l-1'] },
        ];

        const pushButtons = (): HTMLButtonElement[] =>
            Array.from(
                fixture.nativeElement.querySelectorAll(
                    'button.icon-btn[aria-label="Push Updates to All Licenses"]',
                ),
            );

        beforeEach(async () => {
            fixture.componentRef.setInput('columns', columns);
            fixture.componentRef.setInput('data', rows);
            fixture.detectChanges();
            await fixture.whenStable();
            fixture.detectChanges();
        });

        it('disables the action, with its tooltip, on a row whose field is empty', () => {
            const [emptyRow] = pushButtons();

            expect(emptyRow.disabled).toBe(true);
            expect(emptyRow.getAttribute('title')).toBe(
                'No licenses assigned to this playlist yet.',
            );
        });

        it('keeps the action enabled, titled with its name, on a row with entries', () => {
            const [, assignedRow] = pushButtons();

            expect(assignedRow.disabled).toBe(false);
            expect(assignedRow.getAttribute('title')).toBe('Push Updates to All Licenses');
        });

        it('only emits the action from the enabled row', () => {
            const clicks: {
                action: string;
                row: object;
            }[] = [];
            component.actionClick.subscribe((event) => clicks.push(event));

            pushButtons().forEach((button) => button.click());

            expect(clicks).toEqual([{ action: 'Push Updates to All Licenses', row: rows[1] }]);
        });
    });

    describe('loading skeleton', () => {
        it('[NTV-686 E18] caps the skeleton at the table height while loading', () => {
            fixture.componentRef.setInput('tableHeight', '405px');
            fixture.componentRef.setInput('loading', true);
            fixture.detectChanges();

            const skeleton: HTMLElement | null = fixture.nativeElement.querySelector(
                '.table > div.bg-white.rounded-lg',
            );

            expect(component.showSkeleton()).toBe(true);
            expect(skeleton).not.toBeNull();
            expect(skeleton?.style.maxHeight).toBe('405px');
        });
    });
});
