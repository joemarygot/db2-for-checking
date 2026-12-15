import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DealerSelectionBaseComponent } from './dealer-selection-base.component';

describe('DealerSelectionBaseComponent', () => {
    let component: DealerSelectionBaseComponent;
    let fixture: ComponentFixture<DealerSelectionBaseComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [DealerSelectionBaseComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(DealerSelectionBaseComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
