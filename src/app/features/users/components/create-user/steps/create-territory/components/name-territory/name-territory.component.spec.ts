import { ComponentFixture, TestBed } from '@angular/core/testing';

import { NameTerritoryComponent } from './name-territory.component';

describe('NameTerritoryComponent', () => {
    let component: NameTerritoryComponent;
    let fixture: ComponentFixture<NameTerritoryComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [NameTerritoryComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(NameTerritoryComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
