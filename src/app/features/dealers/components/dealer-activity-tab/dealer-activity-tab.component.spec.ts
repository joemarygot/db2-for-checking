import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DEALER_ACTIVITY_NO_CHANGES } from '../../constants/single-dealer-activity.constants';
import { DealerActivityTabComponent } from './dealer-activity-tab.component';

describe('DealerActivityTabComponent', () => {
    let component: DealerActivityTabComponent;
    let fixture: ComponentFixture<DealerActivityTabComponent>;
    let el: HTMLElement;

    /** Lets the table's own render hops settle. */
    function settle(): void {
        fixture.detectChanges();
        TestBed.tick();
        fixture.detectChanges();
    }

    const q = (testId: string): HTMLElement | null => el.querySelector(`[data-testid="${testId}"]`);
    const qa = (testId: string): HTMLElement[] =>
        Array.from(el.querySelectorAll(`[data-testid="${testId}"]`));

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [DealerActivityTabComponent],
            providers: [provideZonelessChangeDetection()],
        }).compileComponents();

        fixture = TestBed.createComponent(DealerActivityTabComponent);
        component = fixture.componentInstance;
        el = fixture.nativeElement;
        settle();
    });

    it('[NTV-762 AC2] renders the activity columns in order', () => {
        expect(component.activityColumns.map((column) => column.header)).toEqual([
            'Activity Target',
            'User',
            'Role',
            'Module',
            'Action',
            'Date & Time',
        ]);
    });

    it('[NTV-762 AC2] shows role and action badges on every visible row', () => {
        expect(qa('dealer-activity-role-tag').length).toBe(10);
        expect(qa('dealer-activity-action-tag').length).toBe(10);
    });

    it('[NTV-762 AC2] formats Date & Time as MM/DD/YY hh:mm AM/PM', () => {
        component.activityData().forEach((row) => {
            expect(row.dateTime).toMatch(/^\d{2}\/\d{2}\/\d{2} \d{2}:\d{2} (AM|PM)$/);
        });
    });

    it('[NTV-762 AC3] every row has a chevron', () => {
        expect(qa('table-row-chevron').length).toBe(10);
    });

    it('[NTV-762 AC3] clicking a chevron expands Event, Session and Changes; clicking again collapses', () => {
        qa('table-row-chevron')[0].click();
        settle();

        expect(qa('dealer-activity-details').length).toBe(1);
        expect(q('dealer-activity-event-section')?.textContent).toContain('Log ID');
        expect(q('dealer-activity-event-section')?.textContent).toContain('Timestamp');
        expect(q('dealer-activity-session-section')?.textContent).toContain('IP Address');
        expect(q('dealer-activity-session-section')?.textContent).toContain('Device');
        expect(q('dealer-activity-changes-section')).not.toBeNull();

        qa('table-row-chevron')[0].click();
        settle();

        expect(q('dealer-activity-details')).toBeNull();
    });

    it('[NTV-762 AC3] opening another row closes the open one', () => {
        qa('table-row-chevron')[0].click();
        settle();
        qa('table-row-chevron')[1].click();
        settle();

        expect(qa('dealer-activity-details').length).toBe(1);
        expect(component.expandedId()).toBe(component.activityData()[1].id);
    });

    it('[NTV-762 AC4] shows the no-changes message when a row recorded none', () => {
        qa('table-row-chevron')[0].click();
        settle();

        expect(q('dealer-activity-changes-section')?.textContent).toContain(
            DEALER_ACTIVITY_NO_CHANGES,
        );
    });

    it('[NTV-762 AC4] shows each updated field with its previous and new value', () => {
        const updatedRow = component.activityData().find((row) => row.details.changes.length > 0);
        component.toggleRow(updatedRow!.id);
        settle();

        const text = q('dealer-activity-changes-section')?.textContent ?? '';
        updatedRow!.details.changes.forEach((change) => {
            expect(text).toContain(change);
        });
        expect(text).not.toContain(DEALER_ACTIVITY_NO_CHANGES);
    });

    it('[NTV-762 AC5] lists the most recent activity first', () => {
        const times = component.activityData().map((row) => new Date(row.createdAt).getTime());

        expect(times).toEqual([...times].sort((a, b) => b - a));
    });

    it('[NTV-762 AC6] shows 10 rows first and reports the total for the footer count', () => {
        expect(component.activityData().length).toBe(10);
        expect(component.totalCount()).toBe(component.activities().length);
    });

    it('[NTV-762 AC6] Show More loads the next page of rows', () => {
        component.onShowMore();
        settle();

        expect(component.activityData().length).toBe(Math.min(20, component.activities().length));
    });

    it('[NTV-762 AC7] has no search or filter controls', () => {
        expect(el.querySelector('app-filter-dropdown')).toBeNull();
        expect(el.querySelector('app-table-toolbar')).toBeNull();
    });

    it('[NTV-762 AC2] shows the # index column', () => {
        const headers = Array.from(el.querySelectorAll('th')).map((th) => th.textContent?.trim());

        expect(headers).toContain('#');
    });

    it('[NTV-762 AC6] footer reads "Showing 10 of Y items"', () => {
        const text = (el.textContent ?? '').replace(/\s+/g, ' ');

        expect(text).toContain(`Showing 10 of ${component.totalCount()} items`);
    });

    it('roleClass and actionClass fall back to default for unknown values', () => {
        expect(component.roleClass('Unknown')).toBe('dealer-activity__tag--default');
        expect(component.actionClass('Unknown')).toBe('dealer-activity__tag--default');
    });

    it('[NTV-762 E5] the detail row spans every column plus the # and chevron columns', () => {
        component.toggleRow(component.activityData()[0].id);
        settle();

        const cell = q('table-detail-row')?.querySelector('td');
        expect(cell?.getAttribute('colspan')).toBe(String(component.activityColumns.length + 2));
    });

    it('shows header dividers and a chevron header column', () => {
        expect(el.querySelector('table.table--header-dividers')).not.toBeNull();
        expect(el.querySelector('th.chevron-column')).not.toBeNull();
    });

    it('[NTV-762 E6] toggleRow opens a row, then closes it on the same id', () => {
        component.toggleRow('a');
        expect(component.expandedId()).toBe('a');

        component.toggleRow('a');
        expect(component.expandedId()).toBeNull();
    });

    it('[NTV-762 E7] Show More never reveals more rows than the total', () => {
        component.onShowMore();
        component.onShowMore();
        component.onShowMore();

        expect(component.activityData().length).toBe(component.totalCount());
    });

    it('[NTV-762 E8] eventFields and sessionFields map the row details', () => {
        const row = component.activityData()[0];

        expect(component.eventFields(row).map((field) => field.label)).toEqual([
            'Log ID',
            'Timestamp',
            'Module',
            'Target',
        ]);
        expect(component.eventFields(row)[0].value).toBe(row.details.logId);
        expect(component.sessionFields(row)).toEqual([
            { label: 'User', value: row.user },
            { label: 'Role', value: row.role },
            { label: 'IP Address', value: row.details.ipAddress },
            { label: 'Device', value: row.details.device },
        ]);
    });

    it('[NTV-762 E9] roleClass and actionClass map known values to their modifier', () => {
        expect(component.roleClass('Super Admin')).toBe('dealer-activity__tag--super-admin');
        expect(component.roleClass('Dealer')).toBe('dealer-activity__tag--dealer');
        expect(component.actionClass('Updated')).toBe('dealer-activity__tag--updated');
        expect(component.actionClass('Unassigned')).toBe('dealer-activity__tag--unassigned');
    });
});
