import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CreateAdvertiserProfileComponent } from './create-advertiser-profile.component';

describe('CreateAdvertiserProfileComponent', () => {
    let component: CreateAdvertiserProfileComponent;
    let fixture: ComponentFixture<CreateAdvertiserProfileComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [CreateAdvertiserProfileComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(CreateAdvertiserProfileComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
