import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ZoneItemComponent } from './zone-item.component';

describe('ZoneItemComponent', () => {
    let component: ZoneItemComponent;
    let fixture: ComponentFixture<ZoneItemComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [ZoneItemComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(ZoneItemComponent);
        fixture.componentRef.setInput('name', 'Main');
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
