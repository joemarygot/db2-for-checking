import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ContentGridComponent } from './content-grid.component';

describe('ContentGridComponent', () => {
    let component: ContentGridComponent;
    let fixture: ComponentFixture<ContentGridComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [ContentGridComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(ContentGridComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
