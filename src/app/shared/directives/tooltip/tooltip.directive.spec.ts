import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TooltipDirective } from './tooltip.directive';

/** Host with a narrow box, so a long label is cut off and a short one fits. */
@Component({
    standalone: true,
    imports: [TooltipDirective],
    template: `
        <div style="width: 80px">
            <span
                data-testid="tooltip-host"
                style="display: block; white-space: nowrap; overflow: hidden"
                [appTooltip]="text()"
                [tooltipDelay]="20"
                >{{ label() }}</span
            >
        </div>
    `,
})
class TooltipHostComponent {
    /** Text the tooltip shows. */
    public text = signal<string>('A very long dealer name that cannot fit');

    /** Text rendered in the host. */
    public label = signal<string>('A very long dealer name that cannot fit');
}

/** Resolves after the given number of milliseconds, to wait out the open delay. */
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

describe('TooltipDirective', () => {
    let fixture: ComponentFixture<TooltipHostComponent>;

    /** The element the directive sits on. */
    const host = (): HTMLElement =>
        fixture.nativeElement.querySelector('[data-testid="tooltip-host"]');

    /** The open tooltip panel, if any. */
    const panel = (): HTMLElement | null =>
        document.body.querySelector('[data-testid="tooltip-panel"]');

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [TooltipHostComponent],
            providers: [provideZonelessChangeDetection()],
        }).compileComponents();

        fixture = TestBed.createComponent(TooltipHostComponent);
        fixture.detectChanges();
        await fixture.whenStable();
    });

    it('[NTV-644 E13] shows the text after the delay when the label is cut off', async () => {
        host().dispatchEvent(new MouseEvent('mouseenter'));
        expect(panel()).toBeNull();

        await sleep(60);
        fixture.detectChanges();

        expect(panel()?.textContent?.trim()).toBe('A very long dealer name that cannot fit');

        host().dispatchEvent(new MouseEvent('mouseleave'));
        expect(panel()).toBeNull();
    });

    it('[NTV-644 E13] shows nothing when the label fits', async () => {
        fixture.componentInstance.label.set('Short');
        fixture.componentInstance.text.set('Short');
        fixture.detectChanges();

        host().dispatchEvent(new MouseEvent('mouseenter'));
        await sleep(60);

        expect(panel()).toBeNull();
    });

    it('[NTV-644 E13] shows nothing when the tooltip text is empty', async () => {
        fixture.componentInstance.text.set('');
        fixture.detectChanges();

        host().dispatchEvent(new MouseEvent('mouseenter'));
        await sleep(60);

        expect(panel()).toBeNull();
    });
});
