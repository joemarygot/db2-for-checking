import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TerritoryInfoPanelComponent } from './territory-info-panel.component';

describe('TerritoryInfoPanelComponent', () => {
    let component: TerritoryInfoPanelComponent;
    let fixture: ComponentFixture<TerritoryInfoPanelComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [TerritoryInfoPanelComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(TerritoryInfoPanelComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
