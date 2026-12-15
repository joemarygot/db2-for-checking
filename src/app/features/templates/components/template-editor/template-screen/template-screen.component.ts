/** Angular Imports */
import { Component, computed, input } from '@angular/core';

/** Local Imports */
import {
    isBackgroundZone,
    isTickerZone,
    PREVIEW_SAMPLE_MEDIA,
    readableTextColor,
    ScreenTemplate,
    zonePercentRect,
    ZoneRenderMode,
    ZoneSampleMedia,
    ZoneView,
} from '..';

@Component({
    selector: 'app-template-screen',
    standalone: true,
    imports: [],
    templateUrl: './template-screen.component.html',
    styleUrl: './template-screen.component.scss',
})
export class TemplateScreenComponent {
    /** Template to draw. */
    public template = input.required<ScreenTemplate>();

    /** What each zone shows. */
    public mode = input<ZoneRenderMode>('label');

    /** Ticker text shown in ticker-shaped zones in sample mode. */
    public tickerText = input<string>(
        'WELCOME TO NTV360  •  Today’s special: 20% off all combos  •  Free Wi-Fi available  •  Follow us @ntv360  •',
    );

    /** Media played in sample mode; the stock clips when empty */
    public samples = input<readonly ZoneSampleMedia[]>([]);

    /** Whether sample mode shows media in ticker-shaped zones too; the background zone stays plain */
    public fillAllZones = input<boolean>(false);

    /** Whether sample mode shows the zone name and playlist caption over the media */
    public showCaptions = input<boolean>(true);

    /** Media the zones cycle through in sample mode */
    public sampleMedia = computed<readonly ZoneSampleMedia[]>(() =>
        this.samples().length ? this.samples() : PREVIEW_SAMPLE_MEDIA,
    );

    /** Screen aspect ratio as CSS. */
    public aspectRatio = computed<string>(
        () => `${this.template().width} / ${this.template().height}`,
    );

    /** Zones resolved to percentages and label tones. */
    public zones = computed<ZoneView[]>(() => {
        const template = this.template();
        return template.zones.map((zone) => ({
            zone,
            rect: zonePercentRect(zone, template),
            tone: readableTextColor(zone.color),
            isTicker: isTickerZone(zone),
            isBackground: isBackgroundZone(zone),
        }));
    });
}
