import { ComponentFixture, TestBed } from '@angular/core/testing';

import { BaseCustomControlComponent } from './base-custom-control.component';

describe('BaseCustomControlComponent', () => {
    let component: BaseCustomControlComponent;
    let fixture: ComponentFixture<BaseCustomControlComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [BaseCustomControlComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(BaseCustomControlComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
