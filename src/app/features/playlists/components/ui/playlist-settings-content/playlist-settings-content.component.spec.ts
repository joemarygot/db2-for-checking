import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { ApiContentSchedule } from '@core/services/content-schedules/content-schedules.interfaces';
import { ContentSchedulesService } from '@core/services/content-schedules/content-schedules.service';
import { PlaylistSettingsData } from '@features/playlists/interfaces';
import { ToastService } from '@shared';

import { PlaylistSettingsContentComponent } from './playlist-settings-content.component';

/** A saved weekday schedule. */
const BUSINESS_HOURS: ApiContentSchedule = {
    contentScheduleId: 'sch-bh',
    name: 'Business Hours (Mon-Fri)',
    repeat: 'weekdays',
    startDate: '2026-12-10',
    endDate: '2026-12-10',
    startTime: '09:00',
    endTime: '17:00',
    createdAt: '2026-12-01T00:00:00.000Z',
};

/** An older custom schedule with picked days, as the API stores the times. */
const LEGACY_CUSTOM: PlaylistSettingsData = {
    duration: 20,
    setFullscreen: false,
    licenses: [],
    schedule: {
        type: 'custom',
        alternateWeeks: false,
        dateRange: { start: '2026-12-01T00:00:00', end: '2026-12-31T00:00:00' },
        playTime: { start: '16:00:00', end: '20:00:00', is24hours: false },
        daysToPlay: { selectedDays: ['Mon', 'Wed'], playAllDays: false },
    },
};

describe('PlaylistSettingsContentComponent', () => {
    let fixture: ComponentFixture<PlaylistSettingsContentComponent>;
    let cmp: any;
    let schedules: { getAll: ReturnType<typeof vi.fn>; create: ReturnType<typeof vi.fn> };
    let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
    let emitted: PlaylistSettingsData[];

    beforeEach(async () => {
        schedules = {
            getAll: vi.fn().mockReturnValue(of([BUSINESS_HOURS])),
            create: vi.fn(),
        };
        toast = { success: vi.fn(), error: vi.fn() };

        await TestBed.configureTestingModule({
            imports: [PlaylistSettingsContentComponent],
            providers: [
                provideZonelessChangeDetection(),
                { provide: ContentSchedulesService, useValue: schedules },
                { provide: ToastService, useValue: toast },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(PlaylistSettingsContentComponent);
        cmp = fixture.componentInstance;
        emitted = [];
        cmp.settingsChange.subscribe((data: PlaylistSettingsData) => emitted.push(data));
    });

    it('loads the saved schedules into the Content Schedule options', () => {
        cmp.ngOnInit();

        expect(cmp.scheduleOptions().map((o: { name: string }) => o.name)).toEqual([
            'No Schedule',
            'Do Not Play',
            'Business Hours (Mon-Fri)',
        ]);
    });

    it('opens an older custom schedule as Custom schedule and re-emits it unchanged', () => {
        fixture.componentRef.setInput('initialData', LEGACY_CUSTOM);
        cmp.ngOnInit();
        cmp.emitChanges();

        expect(cmp.pickerValue()).toBe('__custom');
        expect(cmp.scheduleWindow()?.repeat).toBe('range');
        expect(emitted.at(-1)?.schedule).toEqual(LEGACY_CUSTOM.schedule);
    });

    it('emits a picked saved schedule as a custom window with its repeat and id', () => {
        cmp.ngOnInit();
        cmp.onScheduleChange('sch-bh');

        const schedule = emitted.at(-1)?.schedule;
        expect(schedule?.type).toBe('custom');
        expect(schedule?.repeat).toBe('weekdays');
        expect(schedule?.contentScheduleId).toBe('sch-bh');
        expect(schedule?.daysToPlay.selectedDays).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
    });

    it('emits Do Not Play and No Schedule as their fixed modes', () => {
        cmp.ngOnInit();
        cmp.onScheduleChange('__off');
        expect(emitted.at(-1)?.schedule?.type).toBe('do-not-play');

        cmp.onScheduleChange('');
        expect(emitted.at(-1)?.schedule?.type).toBe('default');
    });

    it('blocks saving a new schedule without a name or with the end before the start', () => {
        cmp.ngOnInit();
        cmp.openNewSchedule();
        expect(cmp.canSaveNewSchedule()).toBe(false);

        cmp.newNameFC.setValue('Evening');
        expect(cmp.canSaveNewSchedule()).toBe(true);

        cmp.newEndTimeFC.setValue({ hours: 8, minutes: 0 });
        expect(cmp.newScheduleWindow()).toBeNull();
        expect(cmp.canSaveNewSchedule()).toBe(false);
    });

    it('saves a new schedule, picks it and confirms with a toast', () => {
        const saved: ApiContentSchedule = {
            ...BUSINESS_HOURS,
            contentScheduleId: 'sch-new',
            name: 'Evening',
        };
        schedules.create.mockReturnValue(of(saved));
        cmp.ngOnInit();
        cmp.openNewSchedule();
        cmp.newNameFC.setValue('Evening');

        cmp.saveNewSchedule();

        expect(schedules.create).toHaveBeenCalledWith(
            expect.objectContaining({
                name: 'Evening',
                repeat: 'none',
                startTime: '09:00',
                endTime: '17:00',
            }),
        );
        expect(cmp.scheduleId()).toBe('sch-new');
        expect(cmp.isNewScheduleOpen()).toBe(false);
        expect(toast.success).toHaveBeenCalledWith('“Evening” schedule saved');
    });

    describe('formatTime', () => {
        it('reads 12-hour and 24-hour times alike', () => {
            expect(PlaylistSettingsContentComponent.formatTime('4:00 PM', '00:00:00')).toBe(
                '16:00:00',
            );
            expect(PlaylistSettingsContentComponent.formatTime('16:00:00', '00:00:00')).toBe(
                '16:00:00',
            );
            expect(PlaylistSettingsContentComponent.formatTime('9:30', '00:00:00')).toBe(
                '09:30:00',
            );
        });
    });
});
