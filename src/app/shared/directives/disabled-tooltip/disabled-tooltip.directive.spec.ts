/** Angular Imports */
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

/** Local Imports */
import { DisabledTooltipDirective } from './disabled-tooltip.directive';

/** Host that applies the directive to a wrapper around a button. */
@Component({
    standalone: true,
    imports: [DisabledTooltipDirective],
    template: `
        <span
            data-testid="wrap"
            [appDisabledTooltip]="message()"
            [disabledTooltipActive]="active()">
            <button [disabled]="active()">Export</button>
        </span>
    `,
})
class HostComponent {
    message = signal<string | null | undefined>('No license to export');
    active = signal<boolean>(true);
}

describe('DisabledTooltipDirective', () => {
    let fixture: ComponentFixture<HostComponent>;
    let host: HostComponent;

    const wrap = (): HTMLElement =>
        fixture.nativeElement.querySelector('[data-testid="wrap"]') as HTMLElement;

    beforeEach(async () => {
        await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
        fixture = TestBed.createComponent(HostComponent);
        host = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('shows the message as the title while the control is disabled', () => {
        expect(wrap().getAttribute('title')).toBe('No license to export');
    });

    it('marks the wrapper aria-disabled while the control is disabled', () => {
        expect(wrap().getAttribute('aria-disabled')).toBe('true');
    });

    it('carries no title or aria-disabled once the control is enabled', () => {
        host.active.set(false);
        fixture.detectChanges();

        expect(wrap().hasAttribute('title')).toBe(false);
        expect(wrap().hasAttribute('aria-disabled')).toBe(false);
    });

    it('brings the tooltip back when the control is disabled again', () => {
        host.active.set(false);
        fixture.detectChanges();
        host.active.set(true);
        fixture.detectChanges();

        expect(wrap().getAttribute('title')).toBe('No license to export');
    });

    it('follows a changed message', () => {
        host.message.set('Nothing to export');
        fixture.detectChanges();

        expect(wrap().getAttribute('title')).toBe('Nothing to export');
    });

    ['', null, undefined].forEach((message) => {
        it(`sets no title for an empty message (${String(message)}) even when disabled`, () => {
            host.message.set(message);
            fixture.detectChanges();

            expect(wrap().hasAttribute('title')).toBe(false);
        });
    });
});
