import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MediaDetailsModalComponent } from './media-details-modal.component';

describe('MediaDetailsModalComponent', () => {
    let component: MediaDetailsModalComponent;
    let fixture: ComponentFixture<MediaDetailsModalComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [MediaDetailsModalComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(MediaDetailsModalComponent);
        // `isVisible` and `item` are both `input.required`, so they have to be set before the
        // first change detection or the template read throws NG0950.
        fixture.componentRef.setInput('isVisible', false);
        fixture.componentRef.setInput('item', null);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
