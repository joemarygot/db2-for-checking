import { provideHttpClient } from '@angular/common/http';
import {
    HttpTestingController,
    provideHttpClientTesting,
    TestRequest,
} from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';

import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { ToastService } from '@shared/components/toast/toast.service';

import { InstallationComponent } from './installation.component';

/** Lets the resources' async loaders run without waiting on pending HTTP requests. */
const nextTick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('InstallationComponent', () => {
    let component: InstallationComponent;
    let fixture: ComponentFixture<InstallationComponent>;
    let initialRequests: TestRequest[];

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [InstallationComponent],
            providers: [
                provideZonelessChangeDetection(),
                provideHttpClient(),
                provideHttpClientTesting(),
                {
                    provide: ActivatedRoute,
                    useValue: { snapshot: { paramMap: convertToParamMap({ id: 'license-1' }) } },
                },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(InstallationComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
        await nextTick();

        const http = TestBed.inject(HttpTestingController);
        initialRequests = http.match(() => true);
        initialRequests.forEach((request) => request.flush({ data: [] }));
        await nextTick();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    describe('Loading checklists', () => {
        it('fetches the checklist definitions and the entity checklists once on creation', () => {
            const urls = initialRequests.map((request) => request.request.url);

            expect(urls.filter((url) => url.startsWith('/api/checklists'))).toHaveLength(1);
            expect(urls.filter((url) => url.startsWith('/api/entity-checklists'))).toHaveLength(1);
        });

        it('is not loading once both lists have answered', () => {
            expect(component['isLoading']()).toBe(false);
        });

        it('starts with no sections', () => {
            expect(component['combinedChecklists']()).toEqual([]);
        });

        it('shows an empty state that offers a template or a new section', () => {
            component['manualLoading'].set(false);
            fixture.detectChanges();
            const root: HTMLElement = fixture.nativeElement;
            const empty = root.querySelector('[data-testid="installation-empty-state"]');

            expect(empty?.textContent).toContain('No Installation Checklist Yet');
            expect(
                root.querySelector('[data-testid="installation-empty-state-template-btn"]'),
            ).not.toBeNull();
            expect(
                root.querySelector('[data-testid="installation-empty-state-section-btn"]'),
            ).not.toBeNull();
        });

        it('opens the template picker from the empty state', () => {
            component['manualLoading'].set(false);
            fixture.detectChanges();
            component['showInsertModal'].set(false);
            const button = fixture.nativeElement.querySelector(
                '[data-testid="installation-empty-state-template-btn"] button',
            ) as HTMLButtonElement;

            button.click();

            expect(component['showInsertModal']()).toBe(true);
        });

        it('puts the cursor in the Add section box from the empty state', () => {
            component['manualLoading'].set(false);
            fixture.detectChanges();
            const button = fixture.nativeElement.querySelector(
                '[data-testid="installation-empty-state-section-btn"] button',
            ) as HTMLButtonElement;

            button.click();

            expect(document.activeElement).toBe(
                fixture.nativeElement.querySelector(
                    '[data-testid="installation-add-section-input"]',
                ),
            );
        });

        it('shows no sections and stops loading when a fetch fails', async () => {
            const http = TestBed.inject(HttpTestingController);

            component['entityChecklistsResource'].reload();
            fixture.detectChanges();
            await nextTick();
            http.match((r) => r.url.startsWith('/api/entity-checklists')).forEach((r) =>
                r.flush('fail', { status: 500, statusText: 'Server Error' }),
            );
            await nextTick();

            expect(component['combinedChecklists']()).toEqual([]);
            expect(component['isLoading']()).toBe(false);
        });

        it('reloads the entity checklists after a task is added without showing the skeleton', async () => {
            const http = TestBed.inject(HttpTestingController);
            component['entityChecklistsResource'].set([
                {
                    entityChecklistId: 'ec-1',
                    targetId: 'license-1',
                    checklistId: 'c-1',
                    items: [] as never,
                } as never,
            ]);

            component['onAddInlineTask']('ec-1', 'Check HDMI');
            http.match((r) => r.method === 'PATCH').forEach((r) => r.flush({ data: {} }));
            fixture.detectChanges();
            await nextTick();

            expect(component['isLoading']()).toBe(false);
            expect(
                http.match((r) => r.method === 'GET' && r.url.startsWith('/api/entity-checklists')),
            ).toHaveLength(1);
        });
    });

    describe('Save task', () => {
        it('is off until the Add Task form is open', () => {
            component['selectedTitle'].set('Pre-Install TV');
            component['taskDescriptions'].set(['Check HDMI']);

            expect(component['canSaveTask']()).toBe(false);
        });

        it('stays off while the title or a task is still empty', () => {
            component['toggleAddTask']();

            expect(component['canSaveTask']()).toBe(false);

            component['selectedTitle'].set('Pre-Install TV');

            expect(component['canSaveTask']()).toBe(false);

            component['taskDescriptions'].set(['Check HDMI']);

            expect(component['canSaveTask']()).toBe(true);
        });

        it('turns off again once the form is closed', () => {
            component['toggleAddTask']();
            component['selectedTitle'].set('Pre-Install TV');
            component['taskDescriptions'].set(['Check HDMI']);

            component['toggleAddTask']();

            expect(component['canSaveTask']()).toBe(false);
        });
    });
    describe('Inline task editing', () => {
        const seedTasks = (): void => {
            component['entityChecklistsResource'].set([
                {
                    entityChecklistId: 'ec-1',
                    targetId: 'license-1',
                    checklistId: 'c-1',
                    items: [
                        { label: 'Task A', completed: false },
                        { label: 'Task B', completed: false },
                        { label: 'Task C', completed: false },
                    ] as never,
                } as never,
            ]);
        };

        const labelsOf = (): string[] =>
            (component['entityChecklistsData']()[0].items as unknown as { label: string }[]).map(
                (item) => item.label,
            );

        it('opens the text box only for the chosen task', () => {
            seedTasks();

            component['startTaskEdit']('ec-1', 1);

            expect(component['isEditingTask']('ec-1', 1)).toBe(true);
            expect(component['isEditingTask']('ec-1', 0)).toBe(false);
        });

        it('closes the text box without saving on cancel', () => {
            const http = TestBed.inject(HttpTestingController);
            seedTasks();

            component['startTaskEdit']('ec-1', 0);
            component['cancelTaskEdit']();

            expect(component['isEditingTask']('ec-1', 0)).toBe(false);
            expect(http.match(() => true)).toHaveLength(0);
        });

        it('saves the new label and sends it to the API', () => {
            const http = TestBed.inject(HttpTestingController);
            seedTasks();

            component['startTaskEdit']('ec-1', 0);
            component['saveTaskEdit']('ec-1', 0, '  Task A renamed  ');

            expect(labelsOf()[0]).toBe('Task A renamed');
            const requests = http.match(() => true);
            expect(requests).toHaveLength(1);
            expect(requests[0].request.body.items).toContain('Task A renamed');
            requests[0].flush({ data: {} });
        });

        it('ignores a blank label and simply closes the text box', () => {
            const http = TestBed.inject(HttpTestingController);
            seedTasks();

            component['startTaskEdit']('ec-1', 0);
            component['saveTaskEdit']('ec-1', 0, '   ');

            expect(component['isEditingTask']('ec-1', 0)).toBe(false);
            expect(labelsOf()[0]).toBe('Task A');
            expect(http.match(() => true)).toHaveLength(0);
        });
    });

    describe('Task reordering', () => {
        it('moves a dragged task and saves the new order', () => {
            const http = TestBed.inject(HttpTestingController);
            component['entityChecklistsResource'].set([
                {
                    entityChecklistId: 'ec-1',
                    targetId: 'license-1',
                    checklistId: 'c-1',
                    items: [
                        { label: 'Task A', completed: false },
                        { label: 'Task B', completed: false },
                        { label: 'Task C', completed: false },
                    ] as never,
                } as never,
            ]);

            component['onTaskDrop']('ec-1', {
                previousIndex: 0,
                currentIndex: 2,
            } as CdkDragDrop<unknown>);

            const labels = (
                component['entityChecklistsData']()[0].items as unknown as { label: string }[]
            ).map((item) => item.label);
            expect(labels).toEqual(['Task B', 'Task C', 'Task A']);
            const requests = http.match(() => true);
            expect(requests).toHaveLength(1);
            requests[0].flush({ data: {} });
        });

        it('keeps the creator and date on dropped tasks without reloading', () => {
            const http = TestBed.inject(HttpTestingController);
            component['entityChecklistsResource'].set([
                {
                    entityChecklistId: 'ec-1',
                    targetId: 'license-1',
                    checklistId: 'c-1',
                    items: [
                        {
                            label: 'Task A',
                            completed: false,
                            createdByName: 'Ann',
                            createdAt: '2026-01-01T00:00:00.000Z',
                        },
                        {
                            label: 'Task B',
                            completed: false,
                            createdByName: 'Bob',
                            createdAt: '2026-01-02T00:00:00.000Z',
                        },
                    ] as never,
                } as never,
            ]);

            component['onTaskDrop']('ec-1', {
                previousIndex: 0,
                currentIndex: 1,
            } as CdkDragDrop<unknown>);

            const requests = http.match(() => true);
            requests[0].flush({ data: {} });
            const items = component['entityChecklistsData']()[0].items as unknown as {
                label: string;
                createdByName?: string;
                createdAt?: string;
            }[];
            expect(items.map((i) => i.createdByName)).toEqual(['Bob', 'Ann']);
            expect(items.every((i) => !!i.createdAt)).toBe(true);
            expect(http.match(() => true)).toHaveLength(0);
        });
    });

    describe('New tasks', () => {
        it('stamps new tasks with a creation time and an unchecked state', () => {
            const item = component['buildTaskItem']('Check HDMI');

            expect(item.label).toBe('Check HDMI');
            expect(item.completed).toBe(false);
            expect(Number.isNaN(Date.parse(item.createdAt ?? ''))).toBe(false);
        });
    });

    describe('Task date', () => {
        it('toggles one task between the short date and the full date with time', () => {
            expect(component['isTaskDateExpanded']('ec-1', 'Task A')).toBe(false);

            component['toggleTaskDate']('ec-1', 'Task A');
            expect(component['isTaskDateExpanded']('ec-1', 'Task A')).toBe(true);
            expect(component['isTaskDateExpanded']('ec-1', 'Task B')).toBe(false);

            component['toggleTaskDate']('ec-1', 'Task A');
            expect(component['isTaskDateExpanded']('ec-1', 'Task A')).toBe(false);
        });
    });

    describe('Delete task', () => {
        it('asks for confirmation before anything is deleted', () => {
            const http = TestBed.inject(HttpTestingController);

            component['onDeleteTask']('ec-1', 0, 'Task A');

            expect(component['showDeleteTaskModal']()).toBe(true);
            expect(http.match(() => true)).toHaveLength(0);
        });

        it('shows loading while deleting, then a success toast once it is deleted', () => {
            const http = TestBed.inject(HttpTestingController);
            const toast = TestBed.inject(ToastService);
            component['entityChecklistsResource'].set([
                {
                    entityChecklistId: 'ec-1',
                    targetId: 'license-1',
                    checklistId: 'c-1',
                    items: [{ label: 'Task A', completed: false }] as never,
                } as never,
            ]);
            component['onDeleteTask']('ec-1', 0, 'Task A');

            component['onDeleteTaskConfirm']();

            expect(component['isSavingTask']()).toBe(true);
            expect(toast.toasts().some((t) => t.severity === 'success')).toBe(false);

            http.match(() => true).forEach((r) => r.flush({ data: {} }));

            expect(component['isSavingTask']()).toBe(false);
            expect(toast.toasts().some((t) => t.severity === 'success')).toBe(true);
            http.match(() => true).forEach((r) => r.flush({ data: [] }));
        });
    });

    describe('Optimistic checklist toggle', () => {
        const seed = (): void => {
            component['entityChecklistsResource'].set([
                {
                    entityChecklistId: 'ec-1',
                    targetId: 't-1',
                    checklistId: 'c-1',
                    items: [{ label: 'Task A', completed: false }] as never,
                } as never,
            ]);
        };

        const itemsOf = (): { completed: boolean }[] =>
            component['entityChecklistsData']()[0].items as never;

        it('flips the item before the request returns', () => {
            const http = TestBed.inject(HttpTestingController);
            seed();

            component['toggleChecklistItem']('ec-1', 0, true);

            expect(itemsOf()[0].completed).toBe(true);
            http.match(() => true).forEach((r) => r.flush({ data: {} }));
        });

        it('restores the previous state when the request fails', () => {
            const http = TestBed.inject(HttpTestingController);
            seed();

            component['toggleChecklistItem']('ec-1', 0, true);
            http.match(() => true).forEach((r) =>
                r.flush('fail', { status: 500, statusText: 'Server Error' }),
            );

            expect(itemsOf()[0].completed).toBe(false);
        });
    });

    describe('Installation Progress', () => {
        const seedItems = (items: { label: string; completed: boolean }[]): void => {
            component['entityChecklistsResource'].set([
                {
                    entityChecklistId: 'ec-1',
                    targetId: 'license-1',
                    checklistId: 'c-1',
                    items: items as never,
                } as never,
            ]);
            component['checklistsResource'].set([
                { checklistId: 'c-1', title: 'Pre-Install TV' } as never,
            ]);
        };

        it('reports Not Started when nothing is done', () => {
            seedItems([{ label: 'A', completed: false }]);

            expect(component['overallProgress']()).toEqual({
                total: 1,
                done: 0,
                percent: 0,
                status: 'Not Started',
            });
        });

        it('reports the completed share while work is under way', () => {
            seedItems([
                { label: 'A', completed: true },
                { label: 'B', completed: false },
            ]);

            expect(component['overallProgress']()).toEqual({
                total: 2,
                done: 1,
                percent: 50,
                status: 'In Progress',
            });
        });

        it('reports Completed once every task is done', () => {
            seedItems([{ label: 'A', completed: true }]);

            expect(component['overallProgress']().status).toBe('Completed');
        });
    });

    describe('Inline add task', () => {
        const seed = (): void => {
            component['entityChecklistsResource'].set([
                {
                    entityChecklistId: 'ec-1',
                    targetId: 'license-1',
                    checklistId: 'c-1',
                    items: [{ label: 'Task A', completed: false }] as never,
                } as never,
            ]);
        };

        const labelsOf = (): string[] =>
            (component['entityChecklistsData']()[0].items as never as { label: string }[]).map(
                (item) => item.label,
            );

        it('shows the new task before the request returns', () => {
            const http = TestBed.inject(HttpTestingController);
            seed();

            component['onAddInlineTask']('ec-1', '  Check HDMI  ');

            expect(labelsOf()).toEqual(['Task A', 'Check HDMI']);
            http.match(() => true).forEach((r) => r.flush({ data: {} }));
        });

        it('ignores an empty task', () => {
            const http = TestBed.inject(HttpTestingController);
            seed();

            component['onAddInlineTask']('ec-1', '   ');

            expect(labelsOf()).toEqual(['Task A']);
            expect(http.match(() => true).length).toBe(0);
        });

        it('removes the task again when the request fails', () => {
            const http = TestBed.inject(HttpTestingController);
            seed();

            component['onAddInlineTask']('ec-1', 'Check HDMI');
            http.match(() => true).forEach((r) =>
                r.flush('fail', { status: 500, statusText: 'Server Error' }),
            );

            expect(labelsOf()).toEqual(['Task A']);
        });
    });
});
