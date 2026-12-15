/** Angular Imports */
import { Component, inject } from '@angular/core';

/** Core Imports */
import { MOCK_ROLE_OPTIONS, MockRoleKey, MockRoleOption } from '@core/mocks/auth.mock';
import { AuthService } from '@core/services/auth/auth.service';

/** Mock sign-in screen: pick a preset role and enter the dashboard. */
@Component({
    selector: 'app-login',
    imports: [],
    templateUrl: './login.component.html',
    styleUrl: './login.component.scss',
    standalone: true,
})
export class LoginComponent {
    /** Auth service used to start the mock session. */
    private readonly _authService = inject(AuthService);

    /** Role options rendered as sign-in buttons. */
    protected readonly roleOptions: MockRoleOption[] = MOCK_ROLE_OPTIONS;

    /**
     * Signs in as the selected mock role.
     *
     * @param roleKey - Role to sign in as.
     */
    protected signIn(roleKey: MockRoleKey): void {
        this._authService.login(roleKey);
    }
}
