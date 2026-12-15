import { ComponentFixture, TestBed } from '@angular/core/testing';

import { FillInformationComponent } from './fill-information.component';

describe('FillInformationComponent', () => {
    let component: FillInformationComponent;
    let fixture: ComponentFixture<FillInformationComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [FillInformationComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(FillInformationComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
