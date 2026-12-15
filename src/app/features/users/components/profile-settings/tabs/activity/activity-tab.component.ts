/** Angular imports */
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, signal } from '@angular/core';

/** Component imports */
import {
    MOCK_USER_ACTIVITIES,
    UiUserActivity,
    USER_ACTIVITY_TABLE_COLUMNS,
    UserAppToolbarComponent,
} from '@features/users';
import { NtvTableCellDirective, TableComponent, ToolbarAction } from '@shared';

@Component({
    selector: 'app-activity-tab',
    standalone: true,
    imports: [TableComponent, DatePipe, NtvTableCellDirective, UserAppToolbarComponent],
    templateUrl: './activity-tab.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './activity-tab.component.scss',
})
export class ActivityTabComponent {
    /** Column definitions for the user activity table */
    protected readonly tableColumns = USER_ACTIVITY_TABLE_COLUMNS;
    /** Current search keyword applied to the activity list */
    protected readonly searchKey = signal('');
    /** Activity rows rendered in the table */
    protected readonly userActivities = signal<UiUserActivity[]>(MOCK_USER_ACTIVITIES);

    /**
     * @protected
     * @description Handles toolbar action emissions from the activity toolbar
     * @param action - Action emitted by the toolbar
     * @returns void
     */
    protected onToolbarAction(action: ToolbarAction): void {
        void action;
    }

    /**
     * @protected
     * @description Handles date range changes from the activity toolbar
     * @param dateRange - Selected start and end dates
     * @returns void
     */
    protected onDateRangeChange(dateRange: { start: Date; end: Date }): void {
        void dateRange;
    }

    /**
     * @protected
     * @description Filters activity rows by target or description matching the search keyword
     * @param value - Raw search input value
     * @returns void
     */
    protected onSearchValueChange(value: string): void {
        const keyword = value.trim().toLowerCase();
        this.searchKey.set(value);

        if (!keyword) {
            this.userActivities.set(MOCK_USER_ACTIVITIES);
            return;
        }

        this.userActivities.set(
            MOCK_USER_ACTIVITIES.filter(
                (activity) =>
                    activity.activityTarget.toLowerCase().includes(keyword) ||
                    activity.activityDescription.toLowerCase().includes(keyword),
            ),
        );
    }
}
