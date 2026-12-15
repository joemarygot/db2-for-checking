import { ComponentFixture, TestBed } from '@angular/core/testing';

import { NavbarComponent } from './navbar.component';

describe('NavbarComponent', () => {
    let component: NavbarComponent;
    let fixture: ComponentFixture<NavbarComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [NavbarComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(NavbarComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it("[E6] defaults the greeting to 'User' when there is no first name", () => {
        expect(component.userFirstName()).toBe('User');
    });

    it('[E7] shows the active sub-item label only on the matching parent', () => {
        const network = component.menuItems().find((item) => item.label === 'Network')!;

        component.currentUrl.set('/dashboard');
        expect(component.activeSubLabel(network)).toBeNull();

        component.currentUrl.set('/hosts');
        expect(component.activeSubLabel(network)).toBe('Hosts');
    });
});
