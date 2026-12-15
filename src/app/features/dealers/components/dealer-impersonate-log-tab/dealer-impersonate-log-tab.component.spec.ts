import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { ExportService } from '@core';
import { ApiDealerImpersonationLog } from '@core/services/dealer/dealer-admin-tabs.interfaces';
import { DealerAdminTabsService } from '@core/services/dealer/dealer-admin-tabs.service';
import { ToastService } from '@shared/components/toast/toast.service';

import { DealerImpersonateLogTabComponent } from './dealer-impersonate-log-tab.component';
import { mapImpersonationLogRow } from './dealer-impersonate-log-tab.utils';

/** Builds a session log. */
function log(id: string, name: string): ApiDealerImpersonationLog {
    return {
        impersonationLogId: id,
        dealerId: 'dealer-1',
        impersonatorName: name,
        note: 'Checked settings',
        activity: 'Login',
        startedAt: new Date(2026, 11, 1, 9, 0).toISOString(),
        endedAt: new Date(2026, 11, 1, 10, 0).toISOString(),
        durationSeconds: 3600,
        recordingUrl: null,
        actions: [],
    };
}

/** Two sessions as one page. */
const PAGE = {
    data: [log('a', 'Alex Admin'), log('b', 'Nora Support')],
    meta: {
        pagination: {
            totalCount: 2,
            page: 1,
            limit: 15,
            totalPages: 1,
            hasNextPage: false,
            hasPreviousPage: false,
        },
    },
};

describe('DealerImpersonateLogTabComponent', () => {
    let fixture: ComponentFixture<DealerImpersonateLogTabComponent>;
    let component: DealerImpersonateLogTabComponent;
    let service: {
        getImpersonationLogs: ReturnType<typeof vi.fn>;
        deleteImpersonationLog: ReturnType<typeof vi.fn>;
        bulkDeleteImpersonationLogs: ReturnType<typeof vi.fn>;
        clearCache: ReturnType<typeof vi.fn>;
    };
    let exportService: { exportToExcel: ReturnType<typeof vi.fn> };

    beforeEach(async () => {
        service = {
            getImpersonationLogs: vi.fn().mockReturnValue(of(PAGE)),
            deleteImpersonationLog: vi.fn().mockReturnValue(of(undefined)),
            bulkDeleteImpersonationLogs: vi.fn().mockReturnValue(of(undefined)),
            clearCache: vi.fn(),
        };
        exportService = { exportToExcel: vi.fn() };

        await TestBed.configureTestingModule({
            imports: [DealerImpersonateLogTabComponent],
            providers: [
                provideZonelessChangeDetection(),
                { provide: DealerAdminTabsService, useValue: service },
                { provide: ExportService, useValue: exportService },
                {
                    provide: ToastService,
                    useValue: { success: vi.fn(), error: vi.fn() } as unknown as ToastService,
                },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(DealerImpersonateLogTabComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('dealerId', 'dealer-1');
        fixture.componentRef.setInput('dealerAlias', '001-IBNLI');
        fixture.detectChanges();
        await fixture.whenStable();
    });

    it('loads the sessions of the dealer within the default date range', () => {
        const [dealerId, params] = service.getImpersonationLogs.mock.calls.at(-1) ?? [];
        expect(dealerId).toBe('dealer-1');
        expect(params.startDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(params.endDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(component.rows().map((row) => row.impersonator)).toEqual([
            'Alex Admin',
            'Nora Support',
        ]);
    });

    it('keeps Bulk Delete off until a row is ticked', () => {
        expect(component.toolbarButtons()[0].disabled).toBe(true);
        component.onSelectionChange([component.rows()[0]]);
        expect(component.toolbarButtons()[0].disabled).toBe(false);
    });

    it('opens the replay with the dealer alias in its title', () => {
        component.openSession(component.rows()[0]);
        expect(component.activeSession()?.title.startsWith('001-IBNLI_Session_')).toBe(true);
        component.closeSession();
        expect(component.activeSession()).toBeNull();
    });

    it('asks before deleting a session and names the impersonator', () => {
        component.askDelete(component.rows()[1]);
        expect(component.deleteTitle()).toBe('Delete Impersonate Log');
        expect(component.deleteMessage()).toContain('Nora Support');
        expect(service.deleteImpersonationLog).not.toHaveBeenCalled();
    });

    it('deletes one session after confirming, then loads the list again', () => {
        const calls = service.getImpersonationLogs.mock.calls.length;
        component.askDelete(component.rows()[0]);
        component.confirmDelete();
        expect(service.deleteImpersonationLog).toHaveBeenCalledWith('dealer-1', 'a');
        expect(component.pendingDelete()).toBeNull();
        TestBed.tick();
        expect(service.getImpersonationLogs.mock.calls.length).toBeGreaterThan(calls);
    });

    it('bulk deletes the ticked sessions after confirming', () => {
        component.onSelectionChange(component.rows());
        component.onToolbarAction('Bulk Delete');
        expect(component.deleteTitle()).toBe('Delete 2 Impersonate Logs');
        component.confirmDelete();
        expect(service.bulkDeleteImpersonationLogs).toHaveBeenCalledWith('dealer-1', {
            impersonationLogIds: ['a', 'b'],
        });
    });

    it('exports the loaded rows without the Actions column', () => {
        component.onToolbarAction('Export');
        const [rows, name, columns] = exportService.exportToExcel.mock.calls[0];
        expect(rows.length).toBe(2);
        expect(name).toBe('Impersonate Log');
        expect(columns.some((column: { field: string }) => column.field === 'actions')).toBe(false);
    });

    it('maps each row from the API log', () => {
        expect(component.rows()[0]).toEqual(mapImpersonationLogRow(PAGE.data[0]));
    });
});
