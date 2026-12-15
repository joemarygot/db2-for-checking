import { ComponentFixture, TestBed } from '@angular/core/testing';

import { HostLocationComponent } from './host-location.component';

describe('HostLocationComponent', () => {
    let component: HostLocationComponent;
    let fixture: ComponentFixture<HostLocationComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [HostLocationComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(HostLocationComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
