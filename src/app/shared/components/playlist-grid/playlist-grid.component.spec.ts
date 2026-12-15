import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PlaylistGridComponent } from './playlist-grid.component';

describe('PlaylistGridComponent', () => {
    let component: PlaylistGridComponent;
    let fixture: ComponentFixture<PlaylistGridComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [PlaylistGridComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(PlaylistGridComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
