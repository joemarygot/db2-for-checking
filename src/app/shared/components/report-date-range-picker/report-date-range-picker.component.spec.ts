import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { ReportDateRangePickerComponent } from './report-date-range-picker.component';
import { CalendarDay, PickedDateRange } from './report-date-range-picker.interface';

describe('ReportDateRangePickerComponent', () => {
    let fixture: ComponentFixture<ReportDateRangePickerComponent>;
    let component: ReportDateRangePickerComponent;

    /** The element carrying that test id, if it is on the page. */
    const el = (testId: string): HTMLElement | null =>
        (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testId}"]`);

    /** The cell for that day of the month on show. */
    const day = (date: number): CalendarDay =>
        component.monthDays().find((cell) => cell.isCurrentMonth && cell.label === date)!;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [ReportDateRangePickerComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(ReportDateRangePickerComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('start', new Date(2025, 9, 6));
        fixture.componentRef.setInput('end', new Date(2025, 9, 16));
        fixture.detectChanges();
    });

    it('shows the applied window in the trigger', () => {
        expect(el('report-date-range-value')?.textContent?.trim()).toBe(
            'Oct 6, 2025 - Oct 16, 2025',
        );
    });

    it('shows the placeholder when no window is applied', () => {
        fixture.componentRef.setInput('start', null);
        fixture.componentRef.setInput('end', null);
        fixture.detectChanges();

        expect(el('report-date-range-value')).toBeNull();
        expect(el('report-date-range-trigger')?.textContent).toContain('Select date range');
    });

    it('opens on the applied month with the window highlighted', () => {
        el('report-date-range-trigger')!.click();
        fixture.detectChanges();

        expect(el('report-date-range-month')?.textContent?.trim()).toBe('October 2025');
        expect(day(6).isStart).toBe(true);
        expect(day(16).isEnd).toBe(true);
        expect(day(10).isInRange).toBe(true);
        expect(day(17).isInRange).toBe(false);
    });

    it('lays the month out as six weeks starting on Sunday', () => {
        component.toggle();
        const days = component.monthDays();

        expect(days.length).toBe(42);
        expect(days[0].date.getDay()).toBe(0);
        expect(component.weekdays).toEqual(['S', 'M', 'T', 'W', 'TH', 'F', 'S']);
    });

    it('counts the days in the window, both ends included', () => {
        component.toggle();

        expect(component.daysSelected()).toBe(11);
        fixture.detectChanges();
        expect(el('report-date-range-count')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
            '11 days selected',
        );
    });

    it('counts a one-day window as 1 day', () => {
        component.toggle();
        component.selectDay(day(20));
        component.selectDay(day(20));

        expect(component.daysSelected()).toBe(1);
    });

    it('starts a new window on the next click, and ends it on the one after', () => {
        component.toggle();

        component.selectDay(day(20));
        expect(component.draftStart()?.getDate()).toBe(20);
        expect(component.draftEnd()).toBeNull();
        expect(component.canApply()).toBe(false);

        component.selectDay(day(25));
        expect(component.draftEnd()?.getDate()).toBe(25);
        expect(component.canApply()).toBe(true);
    });

    it('moves the start back when an earlier day is clicked before the end', () => {
        component.toggle();
        component.selectDay(day(20));

        component.selectDay(day(12));

        expect(component.draftStart()?.getDate()).toBe(12);
        expect(component.draftEnd()).toBeNull();
    });

    it('emits the picked window on Apply and closes', () => {
        const emitted: PickedDateRange[] = [];
        component.dates.subscribe((range) => emitted.push(range));
        component.toggle();
        component.selectDay(day(20));
        component.selectDay(day(25));

        component.apply();

        expect(emitted.length).toBe(1);
        expect(emitted[0].start.getDate()).toBe(20);
        expect(emitted[0].end.getDate()).toBe(25);
        expect(component.isOpen()).toBe(false);
    });

    it('emits nothing on Apply while only one end is picked', () => {
        const emitted: PickedDateRange[] = [];
        component.dates.subscribe((range) => emitted.push(range));
        component.toggle();
        component.selectDay(day(20));

        component.apply();

        expect(emitted.length).toBe(0);
        expect(component.isOpen()).toBe(true);
    });

    it('drops an unapplied pick when closed and reopened', () => {
        component.toggle();
        component.selectDay(day(20));
        component.close();

        component.toggle();

        expect(component.draftStart()?.getDate()).toBe(6);
        expect(component.draftEnd()?.getDate()).toBe(16);
    });

    it('steps between months', () => {
        component.toggle();

        component.nextMonth();
        expect(component.viewMonth().getMonth()).toBe(10);

        component.previousMonth();
        component.previousMonth();
        expect(component.viewMonth().getMonth()).toBe(8);
    });

    it('has no clear button once a window is applied', () => {
        expect(el('report-date-range-value')).not.toBeNull();
        expect(el('report-date-range-clear')).toBeNull();
    });

    it('keeps the trigger in its default look while closed, and active only while open', () => {
        const trigger = el('report-date-range-trigger')!;
        expect(trigger.classList).not.toContain('report-date-range__trigger--active');

        trigger.click();
        fixture.detectChanges();
        expect(trigger.classList).toContain('report-date-range__trigger--active');

        trigger.click();
        fixture.detectChanges();
        expect(trigger.classList).not.toContain('report-date-range__trigger--active');
    });

    it('hangs the panel from the right edge when it would run off the window', () => {
        const host = fixture.nativeElement as HTMLElement;
        vi.spyOn(host, 'getBoundingClientRect').mockReturnValue({
            left: window.innerWidth - 100,
        } as DOMRect);

        component.toggle();
        fixture.detectChanges();

        expect(component.alignEnd()).toBe(true);
        expect(el('report-date-range-panel')?.classList).toContain('report-date-range__panel--end');
    });

    it('closes on a click outside the picker, but not inside it', () => {
        component.toggle();

        component.onDocumentClick({ target: el('report-date-range-trigger') } as MouseEvent);
        expect(component.isOpen()).toBe(true);

        component.onDocumentClick({ target: document.body } as unknown as MouseEvent);
        expect(component.isOpen()).toBe(false);
    });
});
