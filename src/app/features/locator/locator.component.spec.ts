import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { LocatorService } from '@core/services/locator/locator.service';
import { LocatorComponent } from './locator.component';

describe('LocatorComponent', () => {
    let component: LocatorComponent;
    let fixture: ComponentFixture<LocatorComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [LocatorComponent],
            providers: [
                provideZonelessChangeDetection(),
                provideRouter([]),
                {
                    provide: LocatorService,
                    useValue: {
                        getDealers: vi.fn().mockReturnValue(of([])),
                        getTerritories: vi.fn().mockReturnValue(of([])),
                    } as unknown as LocatorService,
                },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(LocatorComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('shows the empty dealer state once loaded', async () => {
        component.isPanelOpen.set(true);
        await fixture.whenStable();
        const empty = fixture.nativeElement.querySelector('[data-testid="locator-dealer-empty"]');
        expect(empty?.textContent).toContain('Select Dealers to get started');
    });
});
