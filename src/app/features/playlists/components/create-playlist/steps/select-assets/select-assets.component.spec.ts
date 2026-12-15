import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SelectAssetsComponent } from './select-assets.component';

describe('SelectAssetsComponent', () => {
    let component: SelectAssetsComponent;
    let fixture: ComponentFixture<SelectAssetsComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [SelectAssetsComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(SelectAssetsComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
