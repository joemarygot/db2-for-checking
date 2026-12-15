/** Angular Imports */
import { Component, computed, signal } from '@angular/core';

/** Shared Imports */
import { NtvTableCellDirective, TableComponent } from '@shared';

/** Local Imports */
import {
    DEALER_ACTIVITY_ACTION_MODIFIERS,
    DEALER_ACTIVITY_DATA,
    DEALER_ACTIVITY_NO_CHANGES,
    DEALER_ACTIVITY_PAGE_SIZE,
    DEALER_ACTIVITY_ROLE_MODIFIERS,
    DEALER_ACTIVITY_TABLE_COLUMNS,
} from '../../constants/single-dealer-activity.constants';
import {
    DealerActivityDetailField,
    DealerActivityRow,
    UiDealerActivity,
} from './dealer-activity-tab.interfaces';
import { formatActivityDateTime, formatActivityTimestamp } from './dealer-activity-tab.utils';

@Component({
    selector: 'app-dealer-activity-tab',
    standalone: true,
    imports: [NtvTableCellDirective, TableComponent],
    templateUrl: './dealer-activity-tab.component.html',
    styleUrl: './dealer-activity-tab.component.scss',
})
export class DealerActivityTabComponent {
    /** Column definitions for the activity table */
    public activityColumns = DEALER_ACTIVITY_TABLE_COLUMNS;

    /** Placeholder when an activity has no field changes */
    public noChangesText: string = DEALER_ACTIVITY_NO_CHANGES;

    /** All activity entries, newest first */
    public activities = signal<UiDealerActivity[]>(DEALER_ACTIVITY_DATA);

    /** Number of rows currently shown */
    public visibleCount = signal<number>(DEALER_ACTIVITY_PAGE_SIZE);

    /** Id of the expanded row, or null when all are collapsed */
    public expandedId = signal<string | null>(null);

    /** Rows shown in the table */
    public activityData = computed<DealerActivityRow[]>(() =>
        this.activities()
            .slice(0, this.visibleCount())
            .map((activity) => ({
                id: activity.id,
                activityTarget: activity.activityTarget,
                user: activity.user,
                role: activity.role,
                module: activity.module,
                action: activity.action,
                dateTime: formatActivityDateTime(activity.createdAt),
                details: activity.details,
                createdAt: activity.createdAt,
            })),
    );

    /** Total activities, shown as Y in "Showing X of Y items" */
    public totalCount = computed<number>(() => this.activities().length);

    /**
     * Expands the clicked row, or collapses it when already open.
     *
     * @param id - Row id emitted by the table's chevron.
     */
    public toggleRow(id: unknown): void {
        const rowId = String(id);
        this.expandedId.update((current) => (current === rowId ? null : rowId));
    }

    /** Reveals the next page of rows. */
    public onShowMore(): void {
        this.visibleCount.update((count) => count + DEALER_ACTIVITY_PAGE_SIZE);
    }

    /**
     * Resolves the role badge modifier class.
     *
     * @param role - User role
     * @returns BEM modifier class
     */
    public roleClass(role: string): string {
        return `dealer-activity__tag--${DEALER_ACTIVITY_ROLE_MODIFIERS[role] ?? 'default'}`;
    }

    /**
     * Resolves the action badge modifier class.
     *
     * @param action - Activity action
     * @returns BEM modifier class
     */
    public actionClass(action: string): string {
        return `dealer-activity__tag--${DEALER_ACTIVITY_ACTION_MODIFIERS[action] ?? 'default'}`;
    }

    /**
     * Builds the Event section fields of an expanded row.
     *
     * @param row - Activity row
     * @returns Label and value pairs
     */
    public eventFields(row: DealerActivityRow): DealerActivityDetailField[] {
        const { logId, module, target } = row.details;
        return [
            { label: 'Log ID', value: logId },
            { label: 'Timestamp', value: formatActivityTimestamp(row.createdAt) },
            { label: 'Module', value: module },
            { label: 'Target', value: target },
        ];
    }

    /**
     * Builds the Session section fields of an expanded row.
     *
     * @param row - Activity row
     * @returns Label and value pairs
     */
    public sessionFields(row: DealerActivityRow): DealerActivityDetailField[] {
        const { ipAddress, device } = row.details;
        return [
            { label: 'User', value: row.user },
            { label: 'Role', value: row.role },
            { label: 'IP Address', value: ipAddress },
            { label: 'Device', value: device },
        ];
    }
}
