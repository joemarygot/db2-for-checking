import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TerritorySummaryComponent } from './territory-summary.component';

describe('TerritorySummaryComponent', () => {
    let component: TerritorySummaryComponent;
    let fixture: ComponentFixture<TerritorySummaryComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [TerritorySummaryComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(TerritorySummaryComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
