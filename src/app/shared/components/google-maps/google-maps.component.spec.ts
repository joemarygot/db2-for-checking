import { ComponentFixture, TestBed } from '@angular/core/testing';

import { GoogleMapsComponent } from './google-maps.component';

describe('GoogleMapsComponent', () => {
    let component: GoogleMapsComponent;
    let fixture: ComponentFixture<GoogleMapsComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [GoogleMapsComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(GoogleMapsComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
