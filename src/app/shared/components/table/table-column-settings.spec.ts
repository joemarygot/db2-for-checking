import { Component, provideZonelessChangeDetection, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { TableColumn } from '@shared/interfaces';
import { TableComponent } from './table.component';

/** Six data columns, A–F. */
const DATA_COLUMNS: TableColumn[] = ['a', 'b', 'c', 'd', 'e', 'f'].map((field) => ({
    field,
    header: field.toUpperCase(),
    width: '120px',
})) as TableColumn[];

/** The Actions column, rendered where it sits in `columns` but never listed in the panel. */
const ACTIONS_COLUMN = { field: 'actions', header: 'Actions', width: '100px' } as TableColumn;

/** Every way a page sets up the checkbox and # columns: both, one or neither. */
const SUPPORT_SETUPS: {
    name: string;
    hasCheckBox: boolean;
    hasIndex: boolean;
}[] = [
    { name: 'checkbox and #', hasCheckBox: true, hasIndex: true },
    { name: 'checkbox only', hasCheckBox: true, hasIndex: false },
    { name: '# only', hasCheckBox: false, hasIndex: true },
    { name: 'neither', hasCheckBox: false, hasIndex: false },
];

/** A 1200px-wide page holding the table, so there is leftover width to share out. */
@Component({
    standalone: true,
    imports: [TableComponent],
    template: `
        <div style="width: 1200px">
            <app-table
                [columns]="columns"
                [data]="rows"
                [hasCheckBox]="hasCheckBox"
                [hasIndex]="hasIndex"
                tableHeight="400px" />
        </div>
    `,
})
class TableHostComponent {
    public hasCheckBox = false;
    public hasIndex = true;
    public columns: TableColumn[] = [...DATA_COLUMNS];
    public rows = [{ id: 1, a: 'A', b: 'B', c: 'C', d: 'D', e: 'E', f: 'F' }];
    public table = viewChild.required(TableComponent);
}

/**
 * How `app-table` sets up pantry's Column Visibility for every page: the checkbox and # columns
 * stay out of the panel whichever of them a table uses, the panel follows the `columns` order,
 * at least 5 listed columns stay showing, and the `<colgroup>` keeps one width per rendered
 * column, handing the room a hidden column leaves to the rest.
 */
describe('TableComponent column settings', () => {
    let fixture: ComponentFixture<TableHostComponent>;

    const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const ntvTable = (): any => (fixture.componentInstance.table() as any).ntvTable();

    /** Widths the `<colgroup>` hands out, in px, in column order. */
    const colWidths = (): number[] =>
        Array.from(
            host().querySelectorAll<HTMLElement>('colgroup[data-app-table-colgroup] col'),
        ).map((col) => Number.parseFloat(col.style.width));

    /** Header cells pantry renders. */
    const headerCount = (): number => host().querySelectorAll('table.table thead th').length;

    /** Lets the colgroup sync (a microtask after render) and any re-measure settle. */
    const settle = async (): Promise<void> => {
        await fixture.whenStable();
        await new Promise((resolve) => setTimeout(resolve, 100));
        await fixture.whenStable();
    };

    const create = async (
        setup: Partial<Pick<TableHostComponent, 'hasCheckBox' | 'hasIndex' | 'columns'>> = {},
    ): Promise<void> => {
        try {
            localStorage.clear();
        } catch {
            /* storage unavailable */
        }
        fixture = TestBed.createComponent(TableHostComponent);
        Object.assign(fixture.componentInstance, setup);
        document.body.appendChild(fixture.nativeElement);
        await settle();
    };

    /** Opens the Column Visibility panel through its trigger. */
    const openSettings = async (): Promise<void> => {
        const triggers = host().querySelectorAll<HTMLElement>('.column-settings-trigger button');
        triggers[triggers.length - 1]!.click();
        await settle();
    };

    /** Labels the panel lists, in order. The popover may render outside the table's host. */
    const panelLabels = (): string[] =>
        Array.from(
            document.querySelectorAll<HTMLElement>('.column-settings-panel .column-option'),
        ).map((option) => (option.textContent ?? '').trim());

    const showingText = (): string =>
        (
            document.querySelector('.column-settings-panel .column-settings-showing')
                ?.textContent ?? ''
        )
            .replace(/\s+/g, ' ')
            .trim();

    const resetButton = (): HTMLButtonElement =>
        document.querySelector<HTMLButtonElement>(
            '.column-settings-panel .column-settings-btn--reset',
        )!;

    /** Shows or hides a column, as its panel checkbox does. */
    const toggle = async (field: string): Promise<void> => {
        ntvTable().toggleColumnVisibility(
            ntvTable()
                .allColumns()
                .find((col: TableColumn) => col.field === field),
        );
        await settle();
    };

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [TableHostComponent],
            providers: [provideZonelessChangeDetection(), provideRouter([])],
        }).compileComponents();
    });

    afterEach(() => {
        fixture?.nativeElement.remove();
        fixture?.destroy();
    });

    describe('settings panel', () => {
        SUPPORT_SETUPS.forEach(({ name, hasCheckBox, hasIndex }) => {
            describe(`with ${name}`, () => {
                const setup = { hasCheckBox, hasIndex, columns: [...DATA_COLUMNS, ACTIONS_COLUMN] };
                const supportCount = (hasCheckBox ? 1 : 0) + (hasIndex ? 1 : 0);

                it('leaves the checkbox, # and Actions columns out of the panel', async () => {
                    await create(setup);
                    await openSettings();

                    expect(panelLabels()).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
                });

                it('still renders the checkbox and # columns the page asks for', async () => {
                    await create(setup);

                    expect(ntvTable().checkboxColumnVisible()).toBe(hasCheckBox);
                    expect(ntvTable().indexColumnVisible()).toBe(hasIndex);
                    expect(headerCount()).toBe(7 + supportCount);
                    expect(colWidths().length).toBe(headerCount());
                });

                it('counts only what it lists in "Showing X of Y"', async () => {
                    await create(setup);
                    await openSettings();

                    expect(showingText()).toBe('Showing 6 of 6 columns');
                });
            });
        });

        it('never lists Actions, wherever the columns put it', async () => {
            await create({
                columns: [...DATA_COLUMNS.slice(0, 3), ACTIONS_COLUMN, ...DATA_COLUMNS.slice(3)],
            });
            await openSettings();

            expect(panelLabels()).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
        });

        it('turns Reset back off once a hidden column is shown again', async () => {
            await create();
            await openSettings();

            await toggle('b');
            expect(resetButton().disabled).toBe(false);

            await toggle('b');
            expect(resetButton().disabled).toBe(true);
        });
    });

    describe('minimum visible columns', () => {
        it('keeps 5 listed columns showing, not counting the checkbox and #', async () => {
            await create({ hasCheckBox: true, hasIndex: true });

            for (const field of ['a', 'b', 'c', 'd', 'e', 'f']) {
                await toggle(field);
            }

            expect(ntvTable().visibleColumns().length).toBe(5);
            expect(headerCount()).toBe(7);
            expect(colWidths().length).toBe(headerCount());
        });
    });

    describe('column widths', () => {
        it('writes one width per rendered column, sharing the leftover between the data columns', async () => {
            await create();

            const widths = colWidths();
            expect(widths.length).toBe(headerCount());
            expect(widths[0]).toBe(50);
            expect(new Set(widths.slice(1)).size).toBe(1);
            expect(widths[1]).toBeGreaterThan(120);
        });

        it('sizes only the checkbox and # columns a table renders', async () => {
            await create({ hasCheckBox: true, hasIndex: false });

            expect(colWidths()[0]).toBe(50);
            expect(colWidths().filter((width) => width === 50).length).toBe(1);
            expect(colWidths().length).toBe(headerCount());
        });

        it('widens the remaining data columns when the panel hides one', async () => {
            await create();
            const before = colWidths()[1]!;

            await toggle('b');

            const widths = colWidths();
            expect(widths.length).toBe(headerCount());
            expect(widths.length).toBe(6);
            expect(widths[1]).toBeGreaterThan(before);
        });
    });
});
