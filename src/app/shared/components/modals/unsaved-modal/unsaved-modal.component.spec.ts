import { ComponentFixture, TestBed } from '@angular/core/testing';

import { UnsavedModalComponent } from './unsaved-modal.component';

describe('UnsavedModalComponent', () => {
    let component: UnsavedModalComponent;
    let fixture: ComponentFixture<UnsavedModalComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [UnsavedModalComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(UnsavedModalComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
