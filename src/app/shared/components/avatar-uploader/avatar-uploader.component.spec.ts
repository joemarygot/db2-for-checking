import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AvatarUploaderComponent } from './avatar-uploader.component';

describe('AvatarUploaderComponent', () => {
    let component: AvatarUploaderComponent;
    let fixture: ComponentFixture<AvatarUploaderComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [AvatarUploaderComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(AvatarUploaderComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
