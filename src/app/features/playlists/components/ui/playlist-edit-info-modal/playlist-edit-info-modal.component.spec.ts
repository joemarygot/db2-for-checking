import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PlaylistEditInfoModalComponent } from './playlist-edit-info-modal.component';

describe('PlaylistEditInfoModalComponent', () => {
    let component: PlaylistEditInfoModalComponent;
    let fixture: ComponentFixture<PlaylistEditInfoModalComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [PlaylistEditInfoModalComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(PlaylistEditInfoModalComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('isVisible', false);
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
