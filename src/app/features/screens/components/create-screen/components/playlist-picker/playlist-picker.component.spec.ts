import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PlaylistPickerComponent } from './playlist-picker.component';

describe('PlaylistPickerComponent', () => {
    let component: PlaylistPickerComponent;
    let fixture: ComponentFixture<PlaylistPickerComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [PlaylistPickerComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(PlaylistPickerComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
