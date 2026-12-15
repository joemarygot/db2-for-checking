/** Angular imports */
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    inject,
    input,
    signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

/** Core imports */
import { AddContentStepsService, PlaylistScreensService, UiPlaylistScreen } from '@core';
import { getContentType, withLoading } from '@shared/utils';

/** Component imports */
import { UiThumbnailContent } from '@features/media-library/interfaces';
import { PlaylistSettingsContentComponent } from '@features/playlists/components/ui/playlist-settings-content/playlist-settings-content.component';
import { PlaylistSettingsChannelInfo, PlaylistSettingsData } from '@features/playlists/interfaces';

/** Local imports */
import {
    ADD_CONTENT_SETTINGS_SUB_TAB,
    ADD_CONTENT_SETTINGS_TAB,
} from '@features/playlists/constants';

/** Shortest play duration either content type accepts, in seconds */
const MIN_DURATION = 5;

/** Longest play duration a block accepts, in seconds */
const MAX_BLOCK_DURATION: number = 3600;

@Component({
    selector: 'app-settings',
    imports: [PlaylistSettingsContentComponent],
    templateUrl: './settings.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './settings.component.scss',
})
export class SettingsComponent {
    /** Injected add content service to validate step and access steps draft data */
    private addContentStepsService = inject(AddContentStepsService);

    /** Fetches the playlist's hosts and licenses for the Play Where whitelist */
    private playlistScreensService = inject(PlaylistScreensService);

    /** Teardown for the whitelist fetch */
    private destroyRef = inject(DestroyRef);

    /**
     * Which Basics layout the settings form draws — handed straight to
     * `app-playlist-settings-content`.
     */
    public contentType = input<'single' | 'block'>('single');

    /** Playlist whose hosts and licenses the Play Where tab lists; null skips the fetch */
    public playlistId = input<string | null>(null);

    /**
     * The block's picked channel for the Basics tab's Channel card — loaded by the modal while
     * Select Assets is still open, so it is ready by the time this step opens.
     */
    public channelInfo = input<PlaylistSettingsChannelInfo | null>(null);

    /** Licenses the playlist plays on, listed on the Play Where tab's whitelist */
    protected whitelistScreens = signal<UiPlaylistScreen[]>([]);

    /**
     * Settings the form opens with — whatever the draft already holds, eg. an existing block's
     * settings in Modify Block, or what was entered before going back a step.
     */
    protected initialSettings: PlaylistSettingsData | null = this.buildInitialSettings();

    /**
     * The picks drafted in Select Assets — a channel pick (`type: 'feed'`) is excluded, since it
     * plays for the block's own duration and never goes through the media duration field.
     */
    private selectedMediaItems = computed<UiThumbnailContent[]>(() =>
        (this.addContentStepsService.getDraft().selectedContents?.selectedItems ?? []).filter(
            (item) => item.type !== 'feed',
        ),
    );

    /**
     * Whether every drafted pick is a video — a video keeps its own length (see
     * `buildContentEntries`), so the duration field would only mislead if left editable.
     */
    protected isDurationLocked = computed<boolean>(() => {
        const items = this.selectedMediaItems();
        return items.length > 0 && items.every((item) => getContentType(item.type) === 'video');
    });

    /** Whether the whitelist fetch is in flight */
    protected isWhitelistLoading = signal<boolean>(false);

    /** Whether the whitelist was already fetched, so revisiting the tab doesn't refetch */
    private hasFetchedWhitelist = false;

    /** Settings tabs for both content types — Figma's Basics / Play Where / Schedule */
    protected readonly settingsTabs: ('basics' | 'play-where' | 'content-schedule')[] = [
        'basics',
        'play-where',
        'content-schedule',
    ];

    /** Add content settings main tabs */
    protected readonly tabs = ADD_CONTENT_SETTINGS_TAB;

    /** Add content settings content schedule tab tabs */
    protected readonly subTabs = ADD_CONTENT_SETTINGS_SUB_TAB;

    public saveDataToDraft(): void {
        // Now handled by onSettingsChange
    }

    /**
     * Seeds the Settings form from the existing draft, falling back — for a fresh, all-video pick
     * — to that video's own duration instead of the form's generic default, since the field opens
     * locked and read-only for it.
     *
     * @returns The form's starting values, or null to let it use its own defaults.
     */
    private buildInitialSettings(): PlaylistSettingsData | null {
        const draftSettings = this.addContentStepsService.getDraft().settings;
        if (draftSettings) return draftSettings;

        const items = (
            this.addContentStepsService.getDraft().selectedContents?.selectedItems ?? []
        ).filter((item) => item.type !== 'feed');
        if (!items.length || !items.every((item) => getContentType(item.type) === 'video')) {
            return null;
        }

        // 20s mirrors the duration field's own default (see `app-playlist-settings-content`'s
        // `contentDurationFC`), used only if the picked video somehow carries no duration.
        return { duration: Number(items[0].duration) || 20, setFullscreen: false, licenses: [] };
    }

    /**
     * Fetches the playlist's hosts the first time the Play Where tab is opened.
     *
     * @param tab - Key of the tab the user switched to.
     */
    protected onTabChange(tab: 'basics' | 'play-where' | 'content-schedule'): void {
        const playlistId = this.playlistId();
        if (tab !== 'play-where' || !playlistId || this.hasFetchedWhitelist) return;

        this.hasFetchedWhitelist = true;
        this.playlistScreensService
            .getAssignedScreens(playlistId)
            .pipe(withLoading(this.isWhitelistLoading), takeUntilDestroyed(this.destroyRef))
            .subscribe((screens) => this.whitelistScreens.set(screens));
    }

    protected onSettingsChange(data: PlaylistSettingsData): void {
        this.addContentStepsService.updateDraft('settings', data);
        this.addContentStepsService.setStepValidity(2, this.isSettingsValid(data));
    }

    /**
     * Whether the step can be submitted — `block` gates on the block's own name and duration,
     * `single` on the content duration. A block's duration is never clamped on blur, so its upper
     * bound is checked here too.
     *
     * @param data - The settings the form last emitted.
     * @returns True when every field the current content type requires is filled in.
     */
    private isSettingsValid(data: PlaylistSettingsData): boolean {
        const schedule = data.schedule;
        if (schedule?.type === 'custom' && !(schedule.dateRange.start && schedule.dateRange.end)) {
            return false;
        }

        if (this.contentType() === 'block') {
            const block = data.block;
            return (
                !!block &&
                block.name.trim().length > 0 &&
                block.duration >= MIN_DURATION &&
                block.duration <= MAX_BLOCK_DURATION
            );
        }

        return data.duration >= MIN_DURATION;
    }
}
