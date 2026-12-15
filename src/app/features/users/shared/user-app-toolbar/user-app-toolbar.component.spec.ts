import { ComponentFixture, TestBed } from '@angular/core/testing';

import { UserAppToolbarComponent } from './user-app-toolbar.component';

describe('UserAppToolbarComponent', () => {
    let component: UserAppToolbarComponent;
    let fixture: ComponentFixture<UserAppToolbarComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [UserAppToolbarComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(UserAppToolbarComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
