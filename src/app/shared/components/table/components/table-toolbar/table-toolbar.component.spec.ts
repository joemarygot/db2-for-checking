import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TableToolbarComponent } from './table-toolbar.component';

describe('TableToolbarComponent', () => {
    let component: TableToolbarComponent;
    let fixture: ComponentFixture<TableToolbarComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [TableToolbarComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(TableToolbarComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    describe('disabled button tooltip', () => {
        const wraps = (): HTMLElement[] =>
            Array.from(fixture.nativeElement.querySelectorAll('.table-toolbar__btn-wrap'));

        it('puts the tooltip on the wrapper of a disabled button that has one', () => {
            fixture.componentRef.setInput('buttons', [
                {
                    buttonName: 'Export',
                    icon: 'export',
                    disabled: true,
                    disabledTooltip: 'No license to export',
                },
            ]);
            fixture.detectChanges();

            expect(wraps()[0].getAttribute('title')).toBe('No license to export');
            expect(wraps()[0].getAttribute('aria-disabled')).toBe('true');
        });

        it('adds no tooltip once the button is enabled', () => {
            fixture.componentRef.setInput('buttons', [
                {
                    buttonName: 'Export',
                    icon: 'export',
                    disabledTooltip: 'No license to export',
                },
            ]);
            fixture.detectChanges();

            expect(wraps()[0].hasAttribute('title')).toBe(false);
        });

        it('adds no tooltip to a disabled button that gave none', () => {
            fixture.componentRef.setInput('buttons', [
                { buttonName: 'Bulk Delete', icon: 'delete', disabled: true },
            ]);
            fixture.detectChanges();

            expect(wraps()[0].hasAttribute('title')).toBe(false);
        });

        it('does not emit actionClick from a disabled button in the mobile popover', () => {
            const emitted: string[] = [];
            component.actionClick.subscribe((name) => emitted.push(name));
            fixture.componentRef.setInput('buttons', [
                { buttonName: 'Export', icon: 'export', disabled: true },
            ]);
            fixture.detectChanges();

            const item = fixture.nativeElement.querySelector(
                '.table-toolbar__popover-item',
            ) as HTMLElement | null;
            item?.click();

            expect(emitted).toEqual([]);
        });
    });
});
