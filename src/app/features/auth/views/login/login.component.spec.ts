import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MOCK_ROLE_OPTIONS } from '@core/mocks/auth.mock';
import { AuthService } from '@core/services/auth/auth.service';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
    let fixture: ComponentFixture<LoginComponent>;
    let authService: { login: ReturnType<typeof vi.fn> };

    beforeEach(async () => {
        authService = { login: vi.fn() };

        await TestBed.configureTestingModule({
            imports: [LoginComponent],
            providers: [
                provideZonelessChangeDetection(),
                { provide: AuthService, useValue: authService },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(LoginComponent);
        await fixture.whenStable();
    });

    it('renders one sign-in button per mock role', () => {
        const buttons = fixture.nativeElement.querySelectorAll('[data-testid^="login-role-"]');

        expect(buttons.length).toBe(MOCK_ROLE_OPTIONS.length);
    });

    it('signs in with the clicked role', () => {
        const button: HTMLButtonElement = fixture.nativeElement.querySelector(
            '[data-testid="login-role-dealer"]',
        );

        button.click();

        expect(authService.login).toHaveBeenCalledWith('dealer');
    });
});
