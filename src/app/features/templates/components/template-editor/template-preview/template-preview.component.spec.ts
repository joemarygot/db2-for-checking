import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { blankTemplate } from '..';
import { TemplatePreviewComponent } from './template-preview.component';

describe('TemplatePreviewComponent', () => {
    let fixture: ComponentFixture<TemplatePreviewComponent>;
    let cmp: TemplatePreviewComponent;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [TemplatePreviewComponent],
            providers: [provideZonelessChangeDetection()],
        }).compileComponents();

        fixture = TestBed.createComponent(TemplatePreviewComponent);
        cmp = fixture.componentInstance;
        fixture.componentRef.setInput('templates', [blankTemplate()]);
        fixture.detectChanges();
    });

    it('[E14] shows the zone names toggle as off while sample content is on', () => {
        expect(cmp.activeToggles()).toEqual({
            showLabels: true,
            showSample: false,
            hideFrame: false,
        });

        cmp.options.set({ showLabels: true, showSample: true, hideFrame: false });

        expect(cmp.activeToggles()).toEqual({
            showLabels: false,
            showSample: true,
            hideFrame: false,
        });
    });

    it('[E15] fills the display edge to edge while in browser full screen', () => {
        const overlay = (): HTMLElement =>
            fixture.nativeElement.querySelector('[data-testid="template-preview"]');
        expect(cmp.isEdgeToEdge()).toBe(false);
        expect(cmp.frameWidth()).toContain('16px');

        cmp.isFullscreen.set(true);
        fixture.detectChanges();

        expect(cmp.isEdgeToEdge()).toBe(true);
        expect(cmp.frameWidth()).toContain('0px');
        expect(overlay().classList).toContain('template-preview--edge');
    });
});
