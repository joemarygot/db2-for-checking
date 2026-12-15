/** Angular Imports */
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Observable, of } from 'rxjs';

/** Core Imports */
import { ExportService, ScreensService, TemplatesService } from '@core';
import { SubNavbarService } from '@layouts/main-layout/components';

/** Shared Imports */
import { SortOrder, TableFilter } from '@shared';

/** Local Imports */
import { EMPTY_SCREENS_STATS } from './constants';
import { ScreensComponent } from './screens.component';

describe('ScreensComponent', () => {
    let component: ScreensComponent;
    let fixture: ComponentFixture<ScreensComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [ScreensComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(ScreensComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});

describe('ScreensComponent header sort', () => {
    let component: ScreensComponent;
    let fixture: ComponentFixture<ScreensComponent>;
    let sorts: (TableFilter | null)[];
    let pages: number[];

    /** Builds the table state a header click reports. */
    const headerSort = (sortField: string, sortOrder: SortOrder): TableFilter => ({
        filters: {},
        page: 1,
        pageSize: 10,
        sortField,
        sortOrder,
    });

    beforeEach(async () => {
        sorts = [];
        pages = [];

        const screensService = {
            getStats: vi.fn().mockReturnValue(of(EMPTY_SCREENS_STATS)),
            getScreenTypes: vi.fn().mockReturnValue(of([])),
            getScreensStream: vi.fn(
                (config: { sort$: Observable<TableFilter | null>; page$: Observable<number> }) => {
                    config.sort$.subscribe((sort) => sorts.push(sort));
                    config.page$.subscribe((page) => pages.push(page));
                    return of({ data: [], total: 0, page: 1, pageSize: 10 });
                },
            ),
        } as unknown as ScreensService;

        await TestBed.configureTestingModule({
            imports: [ScreensComponent],
            providers: [
                { provide: ScreensService, useValue: screensService },
                {
                    provide: TemplatesService,
                    useValue: { getAll: vi.fn().mockReturnValue(of([])) },
                },
                { provide: ExportService, useValue: { exportToExcel: vi.fn() } },
                {
                    provide: SubNavbarService,
                    useValue: { setContent: vi.fn(), clearContent: vi.fn() },
                },
                { provide: Router, useValue: { navigate: vi.fn() } },
            ],
        })
            .overrideComponent(ScreensComponent, { set: { imports: [], template: '' } })
            .compileComponents();

        fixture = TestBed.createComponent(ScreensComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('[NTV-678 E33] resets to page 1 and sends the new sort when a header is clicked', async () => {
        component['page'].set(3);
        await fixture.whenStable();
        const sort = headerSort('screenName', SortOrder.ASC);

        component['onTableStateChange'](sort);
        await fixture.whenStable();

        expect(sorts.at(-1)).toEqual(sort);
        expect(pages.at(-1)).toBe(1);
        expect(component.isShowMoreLoading()).toBe(true);
    });

    it('[NTV-678 E34] ignores a table state with the same sort', async () => {
        component['onTableStateChange'](headerSort('dealer', SortOrder.DESC));
        await fixture.whenStable();
        const emitted = sorts.length;

        component.isShowMoreLoading.set(false);
        component['onTableStateChange'](headerSort('dealer', SortOrder.DESC));
        await fixture.whenStable();

        expect(sorts).toHaveLength(emitted);
        expect(component.isShowMoreLoading()).toBe(false);
    });
});
