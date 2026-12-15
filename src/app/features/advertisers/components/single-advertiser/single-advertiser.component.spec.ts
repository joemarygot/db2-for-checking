import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SingleAdvertiserComponent } from './single-advertiser.component';

describe('SingleAdvertiserComponent', () => {
    let component: SingleAdvertiserComponent;
    let fixture: ComponentFixture<SingleAdvertiserComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [SingleAdvertiserComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(SingleAdvertiserComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
