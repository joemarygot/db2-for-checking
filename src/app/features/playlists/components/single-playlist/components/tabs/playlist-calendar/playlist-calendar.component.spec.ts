import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { ContentSchedulesService } from '@core/services/content-schedules/content-schedules.service';
import {
    ApiPlaylistContent,
    ApiPlaylistContentSchedule,
} from '@core/services/playlists/playlists.interface';
import { PlaylistsService } from '@core/services/playlists/playlists.service';

import { PlaylistCalendarComponent } from './playlist-calendar.component';

/** Thursday, Dec 10 2026, 10:00 AM. */
const NOW: Date = new Date(2026, 11, 10, 10, 0);

/**
 * Builds a playlist content with one media entry.
 *
 * @param id - Playlist-content id.
 * @param name - Media name.
 * @param schedule - Its schedule, if any.
 * @returns The playlist content.
 */
function content(
    id: string,
    name: string,
    schedule?: Partial<ApiPlaylistContentSchedule>,
): ApiPlaylistContent {
    return {
        playlistContentId: id,
        contentType: 'image',
        contents: [{ contentId: `c-${id}`, fileName: name, title: name, thumbnail: '' }],
        schedules: schedule ? [schedule] : [],
    } as unknown as ApiPlaylistContent;
}

/** Plays weekdays 9 AM – 5 PM from Dec 7, picked from a saved schedule. */
const WEEKDAYS: Partial<ApiPlaylistContentSchedule> = {
    isCustomSchedule: true,
    doNotPlay: false,
    startDatetime: new Date(2026, 11, 7, 9).toISOString(),
    endDatetime: new Date(2031, 11, 7).toISOString(),
    startTime: '09:00',
    endTime: '17:00',
    daysOfWeek: [1, 2, 3, 4, 5],
    metadata: { repeat: 'weekdays', contentScheduleId: 'sch-bh' },
};

describe('PlaylistCalendarComponent', () => {
    let fixture: ComponentFixture<PlaylistCalendarComponent>;
    let cmp: PlaylistCalendarComponent;

    beforeEach(async () => {
        const playlists = {
            getPlaylistContents: vi.fn().mockReturnValue(
                of({
                    data: {
                        playlistContents: [
                            content('pc-1', 'Menu Board'),
                            content('pc-2', 'Lunch Promo', WEEKDAYS),
                            content('pc-3', 'Old Ad', { isCustomSchedule: false, doNotPlay: true }),
                        ],
                    },
                }),
            ),
        };
        const schedules = {
            getAll: vi
                .fn()
                .mockReturnValue(
                    of([{ contentScheduleId: 'sch-bh', name: 'Business Hours (Mon-Fri)' }]),
                ),
        };

        await TestBed.configureTestingModule({
            imports: [PlaylistCalendarComponent],
            providers: [
                provideZonelessChangeDetection(),
                { provide: PlaylistsService, useValue: playlists },
                { provide: ContentSchedulesService, useValue: schedules },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(PlaylistCalendarComponent);
        cmp = fixture.componentInstance;
        fixture.componentRef.setInput('playlistId', 'pl-1');
        cmp.now.set(NOW);
        cmp.anchor.set(new Date(2026, 11, 10));
        cmp.ngOnInit();
    });

    it('lists every content in play order with its schedule caption', () => {
        expect(cmp.rows().map((r) => r.caption)).toEqual([
            'No Schedule · always in rotation',
            'Business Hours (Mon-Fri) · Mon–Fri, 9 AM – 5 PM',
            'Do Not Play · never plays',
        ]);
    });

    it('counts what is playing now', () => {
        expect(cmp.playingCount()).toBe(2);
    });

    it('draws the week from Sunday with a bar on weekdays only', () => {
        expect(cmp.rangeLabel()).toBe('Dec 6 - Dec 12, 2026');
        const kinds = cmp.weekGrid()[1].tracks.map((t) => t.kind);
        expect(kinds).toEqual(['none', 'bar', 'bar', 'bar', 'bar', 'bar', 'none']);
        expect(cmp.weekGrid()[1].tracks[1].label).toBe('9 AM - 5 PM');
    });

    it('moves a month at a time in the month view and counts recurring and all-day contents', () => {
        cmp.onViewChange('month');
        cmp.onStep(1);
        expect(cmp.rangeLabel()).toBe('January 2027');

        const monday = cmp.monthDays().find((d) => d.key === '2027-01-04');
        expect(monday?.summary).toBe('1 recurring · 1 all day');
    });
});

describe('PlaylistCalendarComponent — blocks', () => {
    let fixture: ComponentFixture<PlaylistCalendarComponent>;
    let cmp: PlaylistCalendarComponent;

    /** A made-up block on the weekday schedule: one channel, then one image. */
    const block = {
        playlistContentId: 'pc-block',
        contentType: 'block',
        blockId: 'block-1',
        metadata: { name: 'Example Block' },
        contents: [
            { channelId: 'ch-1', channelName: 'Example Channel', title: 'Example Channel' },
            { contentId: 'c-1', fileName: 'Example.jpg', title: 'Example.jpg', thumbnail: '' },
        ],
        schedules: [WEEKDAYS],
    } as unknown as ApiPlaylistContent;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [PlaylistCalendarComponent],
            providers: [
                provideZonelessChangeDetection(),
                {
                    provide: PlaylistsService,
                    useValue: {
                        getPlaylistContents: vi.fn().mockReturnValue(
                            of({
                                data: { playlistContents: [content('pc-1', 'Menu Board'), block] },
                            }),
                        ),
                    },
                },
                {
                    provide: ContentSchedulesService,
                    useValue: { getAll: vi.fn().mockReturnValue(of([])) },
                },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(PlaylistCalendarComponent);
        cmp = fixture.componentInstance;
        fixture.componentRef.setInput('playlistId', 'pl-1');
        cmp.now.set(NOW);
        cmp.anchor.set(new Date(2026, 11, 10));
        cmp.ngOnInit();
        await fixture.whenStable();
    });

    const all = (testId: string): HTMLElement[] => [
        ...fixture.nativeElement.querySelectorAll(`[data-testid="${testId}"]`),
    ];

    it('marks a block with its content count', () => {
        const row = cmp.rows()[1];

        expect(row.isBlock).toBe(true);
        expect(row.itemCount).toBe(2);
        expect(all('playlist-calendar-block-tag')[0].textContent?.trim()).toBe('Block · 2');
    });

    it('shows the block as one row, without rows for its contents', async () => {
        expect(all('playlist-calendar-row').length).toBe(2);

        cmp.onViewChange('day');
        await fixture.whenStable();
        expect(all('playlist-calendar-row').length).toBe(2);
    });
});
