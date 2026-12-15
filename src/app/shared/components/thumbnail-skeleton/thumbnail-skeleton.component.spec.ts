import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ThumbnailSkeletonComponent } from './thumbnail-skeleton.component';

describe('ThumbnailSkeletonComponent', () => {
    let component: ThumbnailSkeletonComponent;
    let fixture: ComponentFixture<ThumbnailSkeletonComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [ThumbnailSkeletonComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(ThumbnailSkeletonComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
