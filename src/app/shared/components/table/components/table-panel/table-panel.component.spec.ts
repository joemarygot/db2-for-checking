import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Table } from '@ntv360/component-pantry';

import { NtvTableCellDirective } from '@shared/components/table/directives/ntv-cell.directive';
import { TableComponent } from '@shared/components/table/table.component';
import { TablePanelComponent } from './table-panel.component';

@Component({
    standalone: true,
    imports: [TablePanelComponent, NtvTableCellDirective],
    template: `
        <app-table-panel [columns]="columns" [data]="data">
            <ng-template ntvTableCell="activate" let-row="row">
                <span class="custom-cell">{{ row.activate }}</span>
            </ng-template>
        </app-table-panel>
    `,
})
class CellTemplateHostComponent {
    public columns = [{ field: 'activate', header: 'Activate' }];
    public data = [{ id: '1', activate: true }];
}

describe('TablePanelComponent', () => {
    let component: TablePanelComponent;
    let fixture: ComponentFixture<TablePanelComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [TablePanelComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(TablePanelComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('forwards the inner table resetClick event', () => {
        const emitted: unknown[] = [];
        component.resetClick.subscribe((event) => emitted.push(event));
        const payload = { filters: {}, sortField: '', sortOrder: 'asc' };

        fixture.debugElement
            .query(By.directive(TableComponent))
            .triggerEventHandler('resetClick', payload);

        expect(emitted).toEqual([payload]);
    });

    describe('exportColumns', () => {
        /** Enough columns that hiding one stays above the table's minimum of visible columns. */
        const fields = ['alias', 'host', 'status', 'region', 'owner', 'plan', 'notes'];
        const columns = [
            ...fields.map((field) => ({ field, header: field })),
            { field: 'actions', header: 'Actions', type: 'actions' },
        ];

        beforeEach(() => {
            localStorage.clear();
            fixture.componentRef.setInput('columns', columns);
            fixture.detectChanges();
        });

        afterEach(() => localStorage.clear());

        it('lists the data columns the table shows, in order, without the actions column', () => {
            expect(component.exportColumns().map((column) => column.field)).toEqual(fields);
        });

        it('leaves a column out once the table hides it', async () => {
            const table = fixture.debugElement.query(By.directive(Table))
                .componentInstance as Table;

            table.toggleColumnVisibility(table.allColumns().find((col) => col.field === 'host')!);
            await fixture.whenStable();
            fixture.detectChanges();

            expect(component.exportColumns().map((column) => column.field)).toEqual(
                fields.filter((field) => field !== 'host'),
            );
        });

        it('lists the column again once the table is reset', async () => {
            const table = fixture.debugElement.query(By.directive(Table))
                .componentInstance as Table;
            table.toggleColumnVisibility(table.allColumns().find((col) => col.field === 'host')!);
            await fixture.whenStable();
            fixture.detectChanges();

            table.onResetClick();
            await fixture.whenStable();
            fixture.detectChanges();

            expect(component.exportColumns().map((column) => column.field)).toEqual(fields);
        });
    });

    it('clearSearch() empties the toolbar search box', () => {
        const toolbar = (component as any).toolbar();
        const spy = vi.spyOn(toolbar, 'clearSearch').mockImplementation(() => undefined);

        component.clearSearch();

        expect(spy).toHaveBeenCalledTimes(1);
    });

    // A content query never matches content declared for an outer component, so the panel
    // has to collect `ntvTableCell` templates itself and forward them to `<app-table>`.
    // Without that hop the cell silently falls back to the default renderer.
    it('forwards ntvTableCell templates to the inner table', async () => {
        await TestBed.resetTestingModule()
            .configureTestingModule({ imports: [CellTemplateHostComponent] })
            .compileComponents();

        const hostFixture = TestBed.createComponent(CellTemplateHostComponent);
        hostFixture.detectChanges();

        const table = hostFixture.debugElement.query(By.directive(TableComponent))
            .componentInstance as TableComponent;
        expect(table.getCustomTemplate('activate')).toBeDefined();

        await hostFixture.whenStable();
        hostFixture.detectChanges();

        const cell = hostFixture.nativeElement.querySelector('.custom-cell');
        expect(cell).not.toBeNull();
        expect(cell.textContent.trim()).toBe('true');
    });
});
