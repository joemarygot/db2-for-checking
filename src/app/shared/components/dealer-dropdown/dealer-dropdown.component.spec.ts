import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DealerDropdownComponent } from './dealer-dropdown.component';

describe('DealerDropdownComponent', () => {
    let component: DealerDropdownComponent;
    let fixture: ComponentFixture<DealerDropdownComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [DealerDropdownComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(DealerDropdownComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
