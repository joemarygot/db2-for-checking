import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ToggleCardComponent } from './toggle-card.component';

@Component({
    selector: 'app-toggle-card-host',
    standalone: true,
    imports: [ToggleCardComponent],
    template: `
        <app-toggle-card [(checked)]="enabled" [disabled]="locked()">
            <h3 data-testid="projected-title">Enable Speedtest</h3>
            <p data-testid="projected-text">Uses almost 200MB of data.</p>
        </app-toggle-card>
    `,
})
class ToggleCardHostComponent {
    public readonly enabled = signal<boolean>(false);
    public readonly locked = signal<boolean>(false);
}

describe('ToggleCardComponent', () => {
    let fixture: ComponentFixture<ToggleCardHostComponent>;
    let host: ToggleCardHostComponent;

    const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const card = (): ToggleCardComponent =>
        fixture.debugElement.children[0].componentInstance as ToggleCardComponent;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [ToggleCardHostComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(ToggleCardHostComponent);
        host = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('projects whatever content it is given into the card body', () => {
        const content = root().querySelector('[data-testid="toggle-card-content"]')!;

        expect(content.querySelector('[data-testid="projected-title"]')?.textContent).toContain(
            'Enable Speedtest',
        );
        expect(content.querySelector('[data-testid="projected-text"]')).not.toBeNull();
    });

    it('shows the toggle off until the parent turns it on', async () => {
        expect(card().checked()).toBe(false);

        host.enabled.set(true);
        await fixture.whenStable();

        expect(card().checked()).toBe(true);
    });

    it('writes a toggle change back to the parent', () => {
        card()['onToggle'](true);

        expect(host.enabled()).toBe(true);

        card()['onToggle'](false);

        expect(host.enabled()).toBe(false);
    });

    it('passes the disabled state on to the toggle', async () => {
        expect(card().disabled()).toBe(false);

        host.locked.set(true);
        await fixture.whenStable();

        expect(card().disabled()).toBe(true);
    });
});
