/** Angular Imports */
import { TitleCasePipe } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    effect,
    inject,
    input,
    OnInit,
    output,
    signal,
    untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, finalize, forkJoin, map, Observable, of, switchMap, timer } from 'rxjs';

/** Core imports */
import {
    ApiDeviceTelemetry,
    ApiScreenInfo,
    LicensesService,
    TemplatesService,
    TemplateZonesService,
} from '@core';

/** Component imports */
import {
    Button,
    Card,
    GraphComponent,
    Skeleton,
    TruncatePipe,
} from '@ntv360/component-pantry';

/** Local Imports */
import { ApiTemplateZone } from '@core/services/template-zones/template-zones.interface';
import {
    BAR_GRAPH_CONFIG,
    DISPLAY_LABELS,
    LINE_GRAPH_CONFIG,
    LONG_VALUE_TRUNCATE_LIMIT,
    ONLINE_TELEMETRY_VALUES,
    STATUS_ICONS,
    SYSTEM_GROUPS,
    ZONE_GAP_PX,
} from '@features/licenses/constants';
import {
    StatusItem,
    UIScreenInfo,
    UIScreenInfoItem,
    UIScreenshot,
    ZoneFill,
    ZoneThumb,
} from '@features/licenses/interfaces';
import { CopyIconDirective } from '@shared';
import { ConfirmationModalComponent } from '@shared/components/modals/confirmation-modal/confirmation-modal.component';
import { SavingModalComponent } from '@shared/components/modals/saving-modal/saving-modal.component';
import { SVG_ICONS } from '@shared/constants';
import { formatFullTimestamp } from '@shared/utils';

/** How long the mock screenshot capture takes, in milliseconds. */
const SCREENSHOT_CAPTURE_MS = 1200;

@Component({
    selector: 'app-details-concept',
    imports: [
        Button,
        ConfirmationModalComponent,
        GraphComponent,
        Card,
        SavingModalComponent,
        Skeleton,
        TruncatePipe,
        CopyIconDirective,
        TitleCasePipe,
    ],
    templateUrl: './details-concept.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './details-concept.component.scss',
})
export class DetailsConceptComponent implements OnInit {
    /** Manages licenses data and API calls */
    private readonly licensesService = inject(LicensesService);

    /** Manages auto-unscription on component on destroy*/
    private readonly destroyRef = inject(DestroyRef);

    /** Fetches the screen template the license's screen uses. */
    private readonly templatesService = inject(TemplatesService);

    /** Fetches the zones of a screen template. */
    private readonly templateZonesService = inject(TemplateZonesService);

    /** Reference to navbar icon constants. */
    public icons = SVG_ICONS;

    /** Line graph configuration for analytics component */
    protected lineGraphConfig = LINE_GRAPH_CONFIG;

    /** Bar graph configuration for analytics component */
    protected barGraphConfig = BAR_GRAPH_CONFIG;

    /** One placeholder per System Info row, grouped by column, so the loading skeleton keeps the real shape. */
    protected readonly systemSkeletonGroups: readonly number[][] = SYSTEM_GROUPS.map((group) =>
        group.labels.map((_, index) => index),
    );

    /** Path to the SVG sprite file. */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /**
     * License id, bound by {@link SingleLicenseComponent}.
     *
     * @remarks Not filled by `withComponentInputBinding()` — that only binds route params on the
     * component the router renders, and this one is a child in the single-license template.
     */
    public readonly licenseId = input<string>('');

    /**
     * Latest `getTelemetry` reading from the parent — the page-load fetch, or a Check Status
     * (`gatherTelemetry`) refresh. Overrides the saved Pi/Player/TV/Display status, their
     * connection-derived fields, and the network/storage/RAM readings.
     */
    public readonly telemetry = input<ApiDeviceTelemetry | null>(null);

    /** True while the parent's Run Speedtest request is in flight; puts the button in its loading state. */
    public readonly isRunningSpeedtest = input<boolean>(false);

    /** Inline note under the Run Speedtest button (cooldown or failure), or null when there is none. */
    public readonly speedtestMessage = input<string | null>(null);

    /** Emits when the user clicks Run Speedtest; {@link SingleLicenseComponent} runs it. */
    public readonly speedtestRequested = output<void>();

    /** Reference to player status data. */
    public playerStatus = signal<{ primary: StatusItem[]; secondary: StatusItem[] }>({
        primary: [],
        secondary: [],
    });

    /** Reference to screen info data, mapped for display by {@link mapScreenInfo}. */
    public screenInfo = signal<UIScreenInfo | null>(null);

    /** Reference to system info data. */
    public systemInfo = signal<StatusItem[]>([]);

    /** Zones of the license's screen template */
    public templateZones = signal<ApiTemplateZone[]>([]);

    /** System Info rows, gathered into the columns the card shows. */
    public systemGroups = computed(() =>
        SYSTEM_GROUPS.map((group) => ({
            title: group.title,
            items: group.labels
                .map((label) => this.systemInfo().find((item) => item.label === label))
                .filter((item): item is StatusItem => !!item),
        })),
    );

    /** How full the storage is, as a percentage, or null while the reading cannot be parsed. */
    public storageUsedPercent = computed<number | null>(() => {
        const text = String(this.systemInfo().find((item) => item.label === 'Storage')?.value);
        const [, free, total] = text.match(/([\d.]+)\D*free of\s*([\d.]+)/) ?? [];
        const totalValue = Number(total);
        if (!free || !totalValue) return null;

        return Math.min(100, Math.max(0, (1 - Number(free) / totalValue) * 100));
    });

    /**
     * Every template zone as a thumbnail placement, in template order. The screen extent is the
     * furthest edge the zones reach, so placements follow whatever size the template uses.
     */
    public thumbZoneList = computed<ZoneThumb[]>(() => {
        const zones = this.templateZones();
        const screenWidth = Math.max(0, ...zones.map((zone) => zone.xPos + zone.width));
        const screenHeight = Math.max(0, ...zones.map((zone) => zone.yPos + zone.height));
        const half = ZONE_GAP_PX / 2;

        return zones.map((zone) => {
            const key = zone.name.trim().toLowerCase();
            const left = this.toClampedPercent(zone.xPos, screenWidth);
            const right = this.toClampedPercent(zone.xPos + zone.width, screenWidth);
            const top = this.toClampedPercent(zone.yPos, screenHeight);
            const bottom = this.toClampedPercent(zone.yPos + zone.height, screenHeight);
            const background = key === 'background';
            const fill: ZoneFill = background
                ? { left: '0px', top: '0px', width: '100%', height: '100%' }
                : {
                      left: `calc(${left}% + ${half}px)`,
                      top: `calc(${top}% + ${half}px)`,
                      width: `max(0px, calc(${right - left}% - ${ZONE_GAP_PX}px))`,
                      height: `max(0px, calc(${bottom - top}% - ${ZONE_GAP_PX}px))`,
                  };

            return { key, background, current: false, fill };
        });
    });

    /** Whether the Anydesk password is shown rather than masked. */
    public showAnydeskPassword = signal<boolean>(false);

    /** The date of the last speedtest performed. */
    public lastSpeedtest = signal<string>('N/A');

    /** The last speedtest split into its date and its time (with zone), so the two can sit apart. */
    public lastSpeedtestParts = computed<{ date: string; time: string }>(() => {
        const [, date, time] =
            this.lastSpeedtest().match(/^(.*\d{4}) (\d{2}:\d{2}:\d{2}.*)$/) ?? [];

        return date ? { date, time } : { date: this.lastSpeedtest(), time: '' };
    });

    /** Controls the visibility of the graph section. */
    public showGraph = input<boolean>(false);

    /** Whether license details are still loading. */
    public isLoading = signal<boolean>(true);

    /** Screenshot thumbnails, oldest first. */
    public screenshots = signal<UIScreenshot[]>([]);

    /** Whether the license has a screenshot to show — drives the section's empty state. */
    public hasScreenshot = computed<boolean>(() => this.screenshots().length > 0);

    /** Whether the screenshotting modal is open. */
    public showScreenshotModal = signal<boolean>(false);

    /** Whether a screenshot is being taken. */
    public isCapturingScreenshot = signal<boolean>(false);

    constructor() {
        // A Check Status can land before or after the details load; mapDataToUI re-applies it
        // too, so whichever finishes last, the live reading wins.
        effect(() => {
            const telemetry = this.telemetry();
            if (telemetry) untracked(() => this.applyTelemetry(telemetry));
        });
    }

    /** Fetches license details, and screen info based on the given license id */
    ngOnInit(): void {
        this.fetchLicenseDetails();

        const licenseId = this.licenseId();
        if (licenseId) this.getScreenInfo(licenseId);
    }

    /**
     * Fetches all license-related details using forkJoin.
     */
    private fetchLicenseDetails(): void {
        const id = this.licenseId();
        if (!id) return;

        forkJoin({
            license: this.licensesService.getLicenseById(id),
            playerInfo: this.licensesService.getPlayerInfo(id),
            licenseTimestamp: this.licensesService.getTimestamp(id),
            internetMetrics: this.licensesService
                .getInternetMetrics(id)
                .pipe(catchError(() => of(null))),
        })
            .pipe(
                finalize(() => this.isLoading.set(false)),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (data: any) => {
                    this.mapDataToUI(data);
                },
            });
    }

    /**
     * Maps the fetched API response to the component's UI data structures.
     * @param data - The aggregated data from multiple API endpoints
     */
    private mapDataToUI(data: any): void {
        const { playerInfo, licenseTimestamp, internetMetrics, license } = data;
        const status = license?.deviceStatus;
        const deviceInfo = license?.deviceInfo;
        const latestInternet = internetMetrics;

        // Update Last Speedtest Signal
        this.lastSpeedtest.set(formatFullTimestamp(latestInternet?.dateCreated));

        const screenshotUrl = license?.screenshotUrl?.trim();
        this.screenshots.set(
            screenshotUrl ? [{ id: 'latest', url: screenshotUrl, capturedAt: '—' }] : [],
        );

        // Group them into groups
        this.playerStatus.set({
            primary: [
                { label: 'Pi Status', value: status?.piStatus ? 'ONLINE' : 'OFFLINE' },
                { label: 'Player Status', value: status?.playerStatus ? 'ONLINE' : 'OFFLINE' },
                { label: 'TV Status', value: status?.tvPowerStatus ? 'ONLINE' : 'OFFLINE' },
                { label: 'Display Status', value: status?.displayStatus ? 'ONLINE' : 'OFFLINE' },
            ],
            secondary: [
                { label: 'Last Startup', value: this.formatDate(licenseTimestamp?.updatedAt) },
                { label: 'Last Disconnect', value: this.formatDate(status?.updatedAt) },
                { label: 'Last Update', value: this.formatDate(deviceInfo?.updatedAt) },
                { label: 'TV Brand', value: deviceInfo?.tvBrand || 'N/A' },
                { label: 'Anydesk', value: deviceInfo?.anydeskId || 'N/A' },
                { label: 'Anydesk Password', value: license?.anyDesk?.password || 'N/A' },
            ],
        });

        // Map System & Connection Info
        this.systemInfo.set([
            { label: 'Connection Status', value: status?.piStatus ? 'GOOD' : 'BAD' },
            {
                label: 'Connection Type',
                value: latestInternet?.internetType?.toUpperCase() || 'N/A',
            },
            {
                label: 'Download Speed',
                value: latestInternet?.downloadMbps
                    ? `${Number(latestInternet.downloadMbps).toFixed(2)} Mbps`
                    : 'N/A',
            },
            {
                label: 'Upload Speed',
                value: latestInternet?.uploadMbps
                    ? `${Number(latestInternet.uploadMbps).toFixed(2)} Mbps`
                    : 'N/A',
            },
            {
                label: 'Storage',
                value: this.formatStorage(deviceInfo?.freeStorage, deviceInfo?.totalStorage),
            },
            { label: 'RAM/Memory', value: deviceInfo?.memory || 'N/A' },
            { label: 'Player Version', value: 'Version 2' },
            { label: 'Server Version', value: playerInfo?.serverVersion || 'N/A' },
            { label: 'UI Version', value: playerInfo?.uiVersion || 'N/A' },
            { label: 'Pi Version', value: deviceInfo?.rpiModel || 'N/A' },
            { label: 'Chromium Version', value: playerInfo?.chromiumVersion || 'N/A' },
            this.toClippableItem('Current IP', deviceInfo?.publicIp || 'N/A'),
            this.toClippableItem('Previous IP', deviceInfo?.prevPublicIp || 'N/A'),
            this.toClippableItem('Mac Address', deviceInfo?.macAddress || 'N/A'),
        ]);

        const telemetry = this.telemetry();
        if (telemetry) this.applyTelemetry(telemetry);
    }

    /**
     * @private
     * @description Replaces the Pi/Player/TV/Display status, their connection-derived fields,
     * and the network/storage/RAM readings with a fresh `getTelemetry` reading — fired on page
     * load and again once a Check Status (`gatherTelemetry`) dispatch's WS event reports `done`.
     * @param telemetry - The telemetry reading to apply.
     */
    private applyTelemetry(telemetry: ApiDeviceTelemetry): void {
        const piStatus = this.toOnlineOffline(telemetry.piStatus);
        const playerStatus = this.toOnlineOffline(telemetry.playerStatus?.value);
        const tvStatus = this.toOnlineOffline(telemetry.tvStatus?.value);
        const displayStatus = this.toOnlineOffline(telemetry.displayStatus?.state);

        this.playerStatus.update((groups) => ({
            primary: [
                { label: 'Pi Status', value: piStatus },
                { label: 'Player Status', value: playerStatus },
                { label: 'TV Status', value: tvStatus },
                { label: 'Display Status', value: displayStatus },
            ],

            secondary: groups.secondary.map((item) => {
                if (item.label === 'Last Startup')
                    return this.withTelemetryDate(item, telemetry.lastBootAt);
                if (item.label === 'Last Disconnect')
                    return this.withTelemetryDate(item, telemetry.lastDisconnectAt);
                if (item.label === 'Last Update')
                    return this.withTelemetryDate(item, telemetry.lastUpdatedAt);
                return item;
            }),
        }));

        this.systemInfo.update((items) =>
            items.map((item) => {
                switch (item.label) {
                    case 'Connection Status':
                        return { ...item, value: piStatus === 'ONLINE' ? 'GOOD' : 'BAD' };
                    case 'Connection Type':
                        return telemetry.connectionType?.value
                            ? { ...item, value: telemetry.connectionType.value.toUpperCase() }
                            : item;
                    case 'Download Speed':
                        return typeof telemetry.speedtest?.downloadMbps === 'number'
                            ? {
                                  ...item,
                                  value: `${telemetry.speedtest.downloadMbps.toFixed(2)} Mbps`,
                              }
                            : item;
                    case 'Upload Speed':
                        return typeof telemetry.speedtest?.uploadMbps === 'number'
                            ? {
                                  ...item,
                                  value: `${telemetry.speedtest.uploadMbps.toFixed(2)} Mbps`,
                              }
                            : item;
                    case 'Storage': {
                        const storage = this.formatTelemetryStorage(telemetry.storage);
                        return storage ? { ...item, value: storage } : item;
                    }
                    case 'RAM/Memory': {
                        const ram = this.formatTelemetryRam(telemetry.ram);
                        return ram ? { ...item, value: ram } : item;
                    }
                    case 'Pi Version':
                        return telemetry.piModel?.value
                            ? { ...item, value: telemetry.piModel.value }
                            : item;
                    case 'Current IP':
                        return telemetry.publicIp?.current
                            ? this.toClippableItem('Current IP', telemetry.publicIp.current)
                            : item;
                    case 'Mac Address':
                        return telemetry.macAddress?.value
                            ? this.toClippableItem('Mac Address', telemetry.macAddress.value)
                            : item;
                    default:
                        return item;
                }
            }),
        );

        if (telemetry.speedtest?.reportedAt)
            this.lastSpeedtest.set(formatFullTimestamp(telemetry.speedtest.reportedAt));
    }

    /**
     * Collapses one of telemetry's differently-worded status fields down to ONLINE/OFFLINE.
     *
     * @param value - The raw telemetry value (e.g. `'Online'`, `'running'`, `'on'`, `'connected'`),
     * or `undefined` when PulseCore didn't report this field at all this cycle.
     * @returns `'ONLINE'` or `'OFFLINE'`.
     */
    private toOnlineOffline(value: string | undefined): string {
        return ONLINE_TELEMETRY_VALUES.has((value ?? '').trim().toLowerCase())
            ? 'ONLINE'
            : 'OFFLINE';
    }

    /**
     * Swaps a Player Status timestamp for the reading's, when the reading carries a usable one.
     *
     * @param item - The timestamp row as last rendered.
     * @param date - The reading's timestamp for that row, if it reported one.
     * @returns The row with the reading's timestamp, or unchanged when there is none to apply.
     */
    private withTelemetryDate(item: StatusItem, date: string | null | undefined): StatusItem {
        const formatted = this.formatDate(date);
        return formatted === 'N/A' ? item : { ...item, value: formatted };
    }

    /**
     * Renders the Storage row from a telemetry reading's used/total capacity.
     *
     * @param storage - The telemetry reading's storage field, if it reported one.
     * @returns The Storage row's display value converted to GB, or null when the reading lacks
     * a usable capacity — the row then keeps the value saved on the license.
     */
    private formatTelemetryStorage(storage: ApiDeviceTelemetry['storage'] | null): string | null {
        const totalGb = Number(storage?.totalGb);
        const usedGb = Number(storage?.usedGb);
        if (!storage || !Number.isFinite(totalGb) || !Number.isFinite(usedGb) || totalGb <= 0) {
            return null;
        }

        return `${(totalGb - usedGb).toFixed(1)} GB free of ${totalGb.toFixed(1)} GB`;
    }

    /**
     * Renders the RAM/Memory row from a telemetry reading's used percentage and total capacity.
     *
     * @param ram - The telemetry reading's ram field, if it reported one.
     * @returns The RAM/Memory row's display value converted from MB to GB, or null when the
     * reading lacks a usable capacity — the row then keeps the value saved on the license.
     */
    private formatTelemetryRam(ram: ApiDeviceTelemetry['ram'] | null): string | null {
        const totalMb = Number(ram?.totalMb);
        const usedPercent = Number(ram?.usedPercent);
        if (!ram || !Number.isFinite(totalMb) || !Number.isFinite(usedPercent) || totalMb <= 0) {
            return null;
        }

        const totalGb = totalMb / 1024;
        const freeGb = totalGb * (1 - usedPercent / 100);
        return `${freeGb.toFixed(1)} GB free of ${totalGb.toFixed(1)} GB`;
    }

    /**
     * Builds a System Info entry for a value that may overrun its column.
     *
     * @remarks `truncate` is armed only when the value is actually longer than
     * {@link LONG_VALUE_TRUNCATE_LIMIT}. A value that fits comes back without it and so renders
     * as plain text — no ellipsis, no copy icon.
     *
     * @param label - Field name shown above the value.
     * @param value - The value to render.
     * @returns The status item, with truncation armed only where it is needed.
     */
    private toClippableItem(label: string, value: string): StatusItem {
        return value.length > LONG_VALUE_TRUNCATE_LIMIT
            ? { label, value, truncate: LONG_VALUE_TRUNCATE_LIMIT }
            : { label, value };
    }

    /**
     * Renders the Storage row from the device's capacity and its free-space percentage.
     *
     * @param freeStorage - Free space as the API reports it, usually a percentage.
     * @param totalStorage - Total capacity, carrying the unit the result is rendered in.
     * @returns The Storage row's display value, or `'N/A'` when either side is missing.
     */
    private formatStorage(freeStorage?: string | null, totalStorage?: string | null): string {
        const free = (freeStorage ?? '').trim();
        const total = (totalStorage ?? '').trim();

        if (!free || !total) return 'N/A';
        if (!free.includes('%')) return `${free} free of ${total}`;

        const percent = Number.parseFloat(free);
        const capacity = Number.parseFloat(total);
        if (!Number.isFinite(percent) || !Number.isFinite(capacity)) {
            return `${free} free of ${total}`;
        }

        const amount = (capacity * percent) / 100;
        const rendered = Number.isInteger(amount) ? String(amount) : amount.toFixed(1);
        // `totalStorage` carries its own unit ('64 GB', '64GB'); reuse it so the two sides match.
        const unit = total.replace(/^[\d.,\s]+/, '').trim();

        return `${rendered}${unit ? ` ${unit}` : ''} free of ${total}`;
    }

    /**
     * Opens the page a Screen Info value points to, when it has one.
     *
     * @remarks Items without a `url` are inert — the template only marks the linkable ones with
     * the `redirect` class, so a click on anything else is a no-op rather than a broken navigation.
     *
     * @param item - The clicked Screen Info entry.
     * @returns {void}
     */
    protected onScreenInfoClick(item: UIScreenInfoItem | undefined): void {
        if (!item?.url) return;
        if (item?.url === 'none') {
            alert('This page is yet to be implemented');
            return;
        }

        window.open(item.url, '_blank');
    }

    /**
     * Maps the raw screens payload into the Screen Info card model.
     *
     * @remarks Only playlist entries carry an id, so only they resolve to a `url`. Screen name and
     * template render as plain text until the endpoint returns ids for them.
     *
     * @param screenInfo - Raw screen info from the license screens endpoint.
     * @returns The mapped card model.
     */
    private mapScreenInfo(screenInfo: ApiScreenInfo | null): UIScreenInfo {
        return {
            screenName: { label: 'Screen Name', value: screenInfo?.screenName || '—', url: 'none' },
            screenTemplate: { label: 'Screen Template', value: screenInfo?.screenTemplate || '—' },
            screenPlaylists: (screenInfo?.screenPlaylists ?? []).map((playlist) => ({
                label: playlist.zone || '—',
                value: playlist.playlistName || '—',
                url: playlist.playlistId ? `/playlists/${playlist.playlistId}` : undefined,
                id: playlist.playlistId || undefined,
            })),
        };
    }

    /**
     * Formats a date string or object into a human-readable format.
     * @param date - The date value to format
     */
    private formatDate(date: any): string {
        if (!date) return 'N/A';
        const parsed = new Date(date);
        if (Number.isNaN(parsed.getTime())) return 'N/A';
        return parsed.toLocaleString('en-US', {
            month: 'short',
            day: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
        });
    }

    /** Opens the screenshotting modal. */
    protected onTakeScreenshot(): void {
        this.showScreenshotModal.set(true);
    }

    /** Closes the screenshotting modal, unless a screenshot is still being taken. */
    protected onCloseScreenshotModal(): void {
        if (this.isCapturingScreenshot()) return;
        this.showScreenshotModal.set(false);
    }

    /** Takes the screenshot, adds its thumbnail to the row and closes the modal. */
    protected onConfirmScreenshot(): void {
        if (this.isCapturingScreenshot()) return;
        this.isCapturingScreenshot.set(true);

        timer(SCREENSHOT_CAPTURE_MS)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(() => {
                const id = `screenshot-${Date.now()}`;
                const capturedAt = new Date().toLocaleString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit',
                });
                this.screenshots.update((list) => [
                    ...list,
                    { id, url: `https://picsum.photos/seed/${id}/204/108`, capturedAt },
                ]);
                this.isCapturingScreenshot.set(false);
                this.showScreenshotModal.set(false);
            });
    }

    /**
     * Removes one screenshot from the row.
     *
     * @param id - The id of the screenshot to remove.
     */
    protected onRemoveScreenshot(id: string): void {
        this.screenshots.update((list) => list.filter((shot) => shot.id !== id));
    }

    /**
     * Handles a click on the delete-screenshot action.
     *
     * @remarks Removes the oldest screenshot. No-ops while the row is empty.
     */
    protected onDeleteScreenshot(): void {
        if (!this.hasScreenshot()) return;
        this.screenshots.update((list) => list.slice(1));
    }

    /**
     * Label the Details tab shows for a row.
     *
     * @param label - The label the data carries.
     * @returns The shorter display label, or the label itself when it has none.
     */
    protected displayLabel(label: string): string {
        return DISPLAY_LABELS[label] ?? label;
    }

    /**
     * Sprite icon of a Pi and Player Status card.
     *
     * @param label - The status's label.
     * @returns The sprite icon name.
     */
    protected statusIconOf(label: string): string {
        return STATUS_ICONS[label] ?? SVG_ICONS.screens;
    }

    /**
     * Every template zone for a playlist row's thumbnail, with the row's own zone marked current.
     *
     * @param zone - The row's zone name, e.g. `Main`.
     * @returns The thumbnail's zones, in template order.
     */
    protected thumbZonesOf(zone: string): ZoneThumb[] {
        const current = zone.trim().toLowerCase();
        return this.thumbZoneList().map((entry) => ({ ...entry, current: entry.key === current }));
    }

    /**
     * Masks a value with dots.
     *
     * @param value - The value to hide.
     * @returns One dot per character.
     */
    protected mask(value: string): string {
        return '•'.repeat(value.length);
    }

    /** Converts a zone measurement to a percentage of the screen extent, clamped to the thumbnail box.
     *
     * @param value - The zone's offset or size on the screen
     * @param extent - The screen's full width or height
     * @returns The value as a percentage between 0 and 100
     */
    private toClampedPercent(value: number, extent: number): number {
        if (extent <= 0) return 0;
        return Math.min(100, Math.max(0, (value / extent) * 100));
    }

    /** ====================================== API Calls ================================== */

    /**
     * Retrieves the screen info (name, template and playlist per zone) of the license, then the
     * zones of the template the screen uses so each zone row can show its real placement.
     *
     * @param id - The license id.
     */
    private getScreenInfo(id: string): void {
        this.licensesService
            .getPlaylistScreensByLicenseId(id)
            .pipe(
                switchMap((res) => {
                    this.screenInfo.set(this.mapScreenInfo(res.data));
                    return this.getTemplateZones(res.data?.screenTemplate);
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({ next: (zones) => this.templateZones.set(zones) });
    }

    /**
     * Retrieves the live zones of the template with the given name.
     *
     * @param templateName - The screen template name, as the screen info reports it.
     * @returns Observable of the template's zones, or an empty list when it cannot be resolved.
     */
    private getTemplateZones(templateName: string | undefined): Observable<ApiTemplateZone[]> {
        if (!templateName) return of([]);

        return this.templatesService.getAll({ filters: { name: { _eq: templateName } } }).pipe(
            map((templates) => templates[0]?.templateId),
            switchMap((templateId) =>
                templateId
                    ? this.templateZonesService.getAll({
                          filters: { templateId: { _eq: templateId } },
                      })
                    : of([]),
            ),
            map((zones: ApiTemplateZone[]) => zones.filter((zone) => !zone.deletedAt)),
            catchError(() => of([])),
        );
    }
}
