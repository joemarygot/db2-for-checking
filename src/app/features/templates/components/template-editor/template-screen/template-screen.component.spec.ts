/** Angular Imports */
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

/** Local Imports */
import { blankTemplate, PREVIEW_SAMPLE_VIDEOS, ScreenTemplate, TemplateZone } from '..';
import { TemplateScreenComponent } from './template-screen.component';

describe('TemplateScreenComponent', () => {
    let fixture: ComponentFixture<TemplateScreenComponent>;

    /** Builds a zone at the given position */
    const zone = (id: string, x: number, height: number): TemplateZone => ({
        id,
        name: id,
        color: '#336699',
        x,
        y: 0,
        width: 640,
        height,
        isMainZone: false,
        isLocked: false,
    });

    /** A template with two media zones and one ticker strip */
    const template: ScreenTemplate = {
        ...blankTemplate(),
        zones: [zone('a', 0, 900), zone('b', 640, 900), zone('ticker', 0, 60)],
    };

    /** Video elements currently rendered */
    const videos = (): HTMLVideoElement[] =>
        Array.from(fixture.nativeElement.querySelectorAll('[data-testid="template-screen-video"]'));

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [TemplateScreenComponent],
            providers: [provideZonelessChangeDetection()],
        }).compileComponents();

        fixture = TestBed.createComponent(TemplateScreenComponent);
        fixture.componentRef.setInput('template', { ...template, width: 1920, height: 1080 });
    });

    it('[E1] plays a muted, looping sample video in each media zone in sample mode', () => {
        fixture.componentRef.setInput('mode', 'sample');
        fixture.detectChanges();

        const rendered = videos();
        expect(rendered.length).toBe(2);
        expect(rendered[0].getAttribute('src')).toBe(PREVIEW_SAMPLE_VIDEOS[0]);
        expect(rendered[1].getAttribute('src')).toBe(PREVIEW_SAMPLE_VIDEOS[1]);
        rendered.forEach((video) => {
            expect(video.muted).toBe(true);
            expect(video.loop).toBe(true);
            expect(video.autoplay).toBe(true);
        });
    });

    it('cycles the given samples through the zones, showing images as images', () => {
        fixture.componentRef.setInput('mode', 'sample');
        fixture.componentRef.setInput('samples', [
            { url: 'https://cdn.test/clip.mp4', type: 'video' },
            { url: 'https://cdn.test/photo.jpg', type: 'image' },
        ]);
        fixture.detectChanges();

        const image: HTMLImageElement | null = fixture.nativeElement.querySelector(
            '[data-testid="template-screen-image"]',
        );
        expect(videos().map((video) => video.getAttribute('src'))).toEqual([
            'https://cdn.test/clip.mp4',
        ]);
        expect(image?.getAttribute('src')).toBe('https://cdn.test/photo.jpg');
    });

    it('shows the sample in ticker-shaped zones too when filling all zones', () => {
        fixture.componentRef.setInput('mode', 'sample');
        fixture.componentRef.setInput('samples', [{ url: 'screen-template.png', type: 'image' }]);
        fixture.componentRef.setInput('fillAllZones', true);
        fixture.detectChanges();

        const images: HTMLImageElement[] = Array.from(
            fixture.nativeElement.querySelectorAll('[data-testid="template-screen-image"]'),
        );
        expect(images.length).toBe(3);
        expect(fixture.nativeElement.querySelector('.template-screen__ticker')).toBeNull();
    });

    it('shows no zone name or caption over the media when captions are off', () => {
        fixture.componentRef.setInput('mode', 'sample');
        fixture.componentRef.setInput('fillAllZones', true);
        fixture.componentRef.setInput('showCaptions', false);
        fixture.detectChanges();

        const zones: HTMLElement[] = Array.from(
            fixture.nativeElement.querySelectorAll('[data-testid="template-screen-zone"]'),
        );
        expect(fixture.nativeElement.querySelector('.template-screen__caption')).toBeNull();
        zones.forEach((el) => expect(el.textContent?.trim()).toBe(''));
    });

    it('keeps the background zone plain, with no sample image, when filling all zones', () => {
        fixture.componentRef.setInput('template', {
            ...template,
            width: 1920,
            height: 1080,
            zones: [{ ...zone('Background', 0, 1080), isBackground: true }, zone('a', 0, 900)],
        });
        fixture.componentRef.setInput('mode', 'sample');
        fixture.componentRef.setInput('samples', [{ url: 'screen-template.png', type: 'image' }]);
        fixture.componentRef.setInput('fillAllZones', true);
        fixture.componentRef.setInput('showCaptions', false);
        fixture.detectChanges();

        const zones: HTMLElement[] = Array.from(
            fixture.nativeElement.querySelectorAll('[data-testid="template-screen-zone"]'),
        );
        expect(zones[0].querySelector('[data-testid="template-screen-image"]')).toBeNull();
        expect(zones[0].textContent?.trim()).toBe('');
        expect(zones[1].querySelector('[data-testid="template-screen-image"]')).toBeTruthy();
    });

    it('[E2] loads no videos outside sample mode', () => {
        fixture.componentRef.setInput('mode', 'labelDims');
        fixture.detectChanges();

        expect(videos().length).toBe(0);
    });
});
