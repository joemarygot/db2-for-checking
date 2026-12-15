import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SelectHostsComponent } from './select-hosts.component';

describe('SelectHostsComponent', () => {
    let component: SelectHostsComponent;
    let fixture: ComponentFixture<SelectHostsComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [SelectHostsComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(SelectHostsComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
