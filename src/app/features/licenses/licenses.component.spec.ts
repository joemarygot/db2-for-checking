import type { Mock } from 'vitest';
/** Angular Imports */
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { combineLatest, map, NEVER, Observable, of, Subject, throwError } from 'rxjs';

/** Core/Shared Imports */
import { AuthService, ExportService, LicensesService, TimezoneService } from '@core';
import { SubNavbarService } from '@layouts/main-layout';
import { ConfirmationModalComponent } from '@shared/components/modals/confirmation-modal/confirmation-modal.component';

/** Local Imports */
import { UILicense } from './interfaces';
import { LicensesComponent } from './licenses.component';

/** One request the fake licenses stream answered. */
interface StreamFetch {
    search: string;
    page: number;
}

/**
 * Builds a license row carrying only what the delete flow reads.
 *
 * @param id - Id and key of the license.
 * @returns A license row.
 */
function buildLicense(id: string): UILicense {
    return { id, licenseKey: id } as UILicense;
}

describe('LicensesComponent delete flow', () => {
    let fixture: ComponentFixture<LicensesComponent>;
    let component: LicensesComponent;
    let dataset: UILicense[];
    let fetches: StreamFetch[];
    let deleteRequest$: Observable<void>;
    let bulkDeleteRequest$: Observable<void>;
    let deleteSpy: Mock;
    let bulkDeleteSpy: Mock;

    /**
     * Lets the stream's signal-to-observable hops settle.
     */
    function settle(): void {
        fixture.detectChanges();
        TestBed.tick();
        fixture.detectChanges();
    }

    /**
     * Opens the bulk delete confirmation with the given licenses ticked.
     *
     * @param ids - Ids of the licenses to tick.
     */
    function tick(ids: string[]): void {
        component.onSelectionChange(dataset.filter((license) => ids.includes(license.id)));
        component.onToolbarAction('Bulk Delete');
        settle();
    }

    /**
     * Finds the confirmation modals currently rendered.
     *
     * @returns Their component instances.
     */
    function modals(): ConfirmationModalComponent[] {
        return fixture.debugElement
            .queryAll(By.directive(ConfirmationModalComponent))
            .map((element) => element.componentInstance as ConfirmationModalComponent);
    }

    /**
     * Finds a rendered confirmation modal by its title.
     *
     * @param title - Title the modal shows.
     * @returns The modal, or undefined when it is not rendered.
     */
    function modalTitled(title: string): ConfirmationModalComponent | undefined {
        return modals().find((modal) => modal.title() === title);
    }

    beforeEach(async () => {
        dataset = ['acme-1', 'acme-2', 'acme-3', 'acme-4', 'other-1', 'other-2'].map(buildLicense);
        fetches = [];
        deleteRequest$ = of(undefined as void);
        bulkDeleteRequest$ = of(undefined as void);

        deleteSpy = vi.fn().mockImplementation((id: string) => {
            dataset = dataset.filter((license) => license.id !== id);
            return deleteRequest$;
        });
        bulkDeleteSpy = vi.fn().mockImplementation((ids: string[]) => {
            dataset = dataset.filter((license) => !ids.includes(license.id));
            return bulkDeleteRequest$;
        });

        const licensesService = {
            getStats: vi.fn().mockReturnValue(NEVER),
            delete: deleteSpy,
            bulkDelete: bulkDeleteSpy,
            getLicensesStream: (config: {
                searchTerm$: Observable<string>;
                refreshTrigger$: Observable<number>;
                page$: Observable<number>;
            }) =>
                combineLatest([config.searchTerm$, config.refreshTrigger$, config.page$]).pipe(
                    map(([search, , page]) => {
                        fetches.push({ search, page });
                        const matching = dataset.filter(
                            (license) => !search || license.licenseKey.includes(search),
                        );
                        return {
                            data: matching.slice((page - 1) * 15, page * 15),
                            total: matching.length,
                            page,
                            pageSize: 15,
                        };
                    }),
                ),
        };

        await TestBed.configureTestingModule({
            imports: [LicensesComponent],
            providers: [
                { provide: LicensesService, useValue: licensesService },
                { provide: TimezoneService, useValue: { getAll: () => NEVER } },
                { provide: ExportService, useValue: { exportToExcel: () => undefined } },
                { provide: AuthService, useValue: { userTraits: () => null } },
                { provide: Router, useValue: { navigate: () => Promise.resolve(true) } },
                {
                    provide: SubNavbarService,
                    useValue: { setContent: () => undefined, clearContent: () => undefined },
                },
            ],
        })
            .overrideComponent(LicensesComponent, {
                set: { imports: [ConfirmationModalComponent], schemas: [NO_ERRORS_SCHEMA] },
            })
            .compileComponents();

        fixture = TestBed.createComponent(LicensesComponent);
        component = fixture.componentInstance;
        settle();
    });

    describe('bulk delete confirmation modal', () => {
        it('uses the primary confirm button', () => {
            tick(['acme-1', 'acme-2']);

            expect(modalTitled('Confirm Bulk Deleting Licenses')?.primaryConfirm()).toBe(true);
        });

        it('is not loading before the deletion is confirmed', () => {
            tick(['acme-1', 'acme-2']);

            expect(modalTitled('Confirm Bulk Deleting Licenses')?.isLoading()).toBe(false);
        });

        it('shows the loading indicator while the deletion is underway', () => {
            const pending = new Subject<void>();
            bulkDeleteRequest$ = pending;
            tick(['acme-1', 'acme-2']);

            component.onConfirmBulkDelete();
            settle();

            expect(modalTitled('Confirm Bulk Deleting Licenses')?.isLoading()).toBe(true);
        });

        it('does not put the table into its loading state while deleting', () => {
            bulkDeleteRequest$ = new Subject<void>();
            tick(['acme-1', 'acme-2']);

            component.onConfirmBulkDelete();

            expect(component.isLoading()).toBe(false);
        });

        it('stops loading and swaps for the success modal once the deletion completes', () => {
            tick(['acme-1', 'acme-2']);

            component.onConfirmBulkDelete();
            settle();

            expect(component['isBulkDeleting']()).toBe(false);
            expect(modalTitled('Confirm Bulk Deleting Licenses')).toBeUndefined();
            expect(modalTitled('Bulk Deletion Success')).toBeDefined();
        });

        it('stays open and stops loading when the deletion fails', () => {
            bulkDeleteRequest$ = throwError(() => new Error('boom'));
            tick(['acme-1', 'acme-2']);

            component.onConfirmBulkDelete();
            settle();

            expect(component['isBulkDeleting']()).toBe(false);
            expect(component.showDeleteModal()).toBe(true);
            expect(component.showSuccessModal()).toBe(false);
        });

        it('ignores a second confirm while the first is in flight', () => {
            bulkDeleteRequest$ = new Subject<void>();
            tick(['acme-1', 'acme-2']);

            component.onConfirmBulkDelete();
            component.onConfirmBulkDelete();

            expect(bulkDeleteSpy).toHaveBeenCalledTimes(1);
        });

        it('sends nothing when no license is ticked', () => {
            component.onConfirmBulkDelete();

            expect(bulkDeleteSpy).not.toHaveBeenCalled();
        });

        it('sends the ids of the ticked licenses', () => {
            tick(['acme-2', 'acme-4']);

            component.onConfirmBulkDelete();

            expect(bulkDeleteSpy).toHaveBeenCalledExactlyOnceWith(['acme-2', 'acme-4']);
        });

        it('deletes nothing when cancelled', () => {
            tick(['acme-1', 'acme-2']);

            component.closeDeleteModal();
            settle();

            expect(bulkDeleteSpy).not.toHaveBeenCalled();
            expect(component.showDeleteModal()).toBe(false);
        });

        it('clears the selection after a successful deletion', () => {
            tick(['acme-1', 'acme-2']);

            component.onConfirmBulkDelete();

            expect(component.selectedRows()).toEqual([]);
        });
    });

    describe('single delete confirmation modal', () => {
        it('keeps the primary confirm button and loading indicator', () => {
            component['handleDeleteAction'](dataset[0]);
            settle();

            const modal = modalTitled('Delete License');
            expect(modal?.primaryConfirm()).toBe(true);
            expect(modal?.isLoading()).toBe(false);
        });

        it('shows the loading indicator while the deletion is underway', () => {
            deleteRequest$ = new Subject<void>();
            component['handleDeleteAction'](dataset[0]);
            component.onConfirmSingleDelete();
            settle();

            expect(modalTitled('Delete License')?.isLoading()).toBe(true);
        });
    });

    describe('refreshing after a deletion', () => {
        it('does not refetch while the success modal is still open (bulk)', () => {
            tick(['acme-1', 'acme-2']);
            const before = fetches.length;

            component.onConfirmBulkDelete();
            settle();

            expect(component.showSuccessModal()).toBe(true);
            expect(fetches.length).toBe(before);
        });

        it('does not refetch while the success modal is still open (single)', () => {
            component['handleDeleteAction'](dataset[0]);
            const before = fetches.length;

            component.onConfirmSingleDelete();
            settle();

            expect(component.showSingleDeleteSuccessModal()).toBe(true);
            expect(fetches.length).toBe(before);
        });

        it('refetches only once the bulk success modal is closed', () => {
            tick(['acme-1', 'acme-2']);
            component.onConfirmBulkDelete();
            settle();
            const before = fetches.length;

            component['onBulkDeleteSuccessModalClose']();
            settle();

            expect(fetches.length).toBeGreaterThan(before);
            expect(component.showSuccessModal()).toBe(false);
        });

        it('refetches only once the single success modal is closed', () => {
            component['handleDeleteAction'](dataset[0]);
            component.onConfirmSingleDelete();
            settle();
            const before = fetches.length;

            component['onSingleDeleteSuccessModalClose']();
            settle();

            expect(fetches.length).toBeGreaterThan(before);
            expect(component.showSingleDeleteSuccessModal()).toBe(false);
        });

        it('shows the remaining licenses after a bulk delete with no search', () => {
            expect(component['licenseData']().length).toBe(6);
            tick(['acme-1', 'other-1']);

            component.onConfirmBulkDelete();
            component['onBulkDeleteSuccessModalClose']();
            settle();

            expect(component['licenseData']().length).toBe(4);
        });
    });

    describe('with a search applied', () => {
        beforeEach(() => {
            component.onSearch('acme');
            settle();
        });

        it('starts from the licenses matching the search', () => {
            expect(component['licenseData']().length).toBe(4);
        });

        it('keeps the search after a bulk delete, showing only what is left of the matches', () => {
            tick(['acme-1', 'acme-2']);

            component.onConfirmBulkDelete();
            component['onBulkDeleteSuccessModalClose']();
            settle();

            expect(component.searchTerm()).toBe('acme');
            expect(fetches[fetches.length - 1].search).toBe('acme');
            expect(component['licenseData']().map((license) => license.id)).toEqual([
                'acme-3',
                'acme-4',
            ]);
            expect(component.totalCount()).toBe(2);
        });

        it('keeps the search after a single delete, showing only what is left of the matches', () => {
            component['handleDeleteAction'](dataset[0]);

            component.onConfirmSingleDelete();
            component['onSingleDeleteSuccessModalClose']();
            settle();

            expect(component.searchTerm()).toBe('acme');
            expect(fetches[fetches.length - 1].search).toBe('acme');
            expect(component['licenseData']().length).toBe(3);
        });

        it('never brings back licenses outside the search', () => {
            tick(['acme-1', 'acme-2']);

            component.onConfirmBulkDelete();
            component['onBulkDeleteSuccessModalClose']();
            settle();

            const ids = component['licenseData']().map((license) => license.id);
            expect(ids.some((id) => id.startsWith('other'))).toBe(false);
        });

        it('shows nothing when every match is deleted, and still keeps the search', () => {
            tick(['acme-1', 'acme-2', 'acme-3', 'acme-4']);

            component.onConfirmBulkDelete();
            component['onBulkDeleteSuccessModalClose']();
            settle();

            expect(component['licenseData']()).toEqual([]);
            expect(component.searchTerm()).toBe('acme');
        });
    });

    describe('after loading more pages', () => {
        beforeEach(() => {
            dataset = Array.from({ length: 40 }, (_, index) => buildLicense(`lic-${index + 1}`));
            component.onSearch('lic');
            settle();
            component.onShowMore();
            settle();
        });

        it('has loaded the second page on top of the first', () => {
            expect(component['licenseData']().length).toBe(30);
        });

        it('goes back to the first page when the success modal closes', () => {
            tick(['lic-1']);
            component.onConfirmBulkDelete();

            component['onBulkDeleteSuccessModalClose']();
            settle();

            expect(component['page']()).toBe(1);
            expect(fetches[fetches.length - 1]).toEqual({ search: 'lic', page: 1 });
            expect(component['licenseData']().length).toBe(15);
        });
    });

    describe('single delete of a ticked license', () => {
        it('drops it from the selection', () => {
            component.onSelectionChange([dataset[0], dataset[1]]);
            component['handleDeleteAction'](dataset[0]);

            component.onConfirmSingleDelete();

            expect(component.selectedRows().map((license) => license.id)).toEqual(['acme-2']);
        });
    });
});
