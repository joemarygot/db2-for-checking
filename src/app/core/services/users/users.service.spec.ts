import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { UpdateUserDto } from '@core/dto';
import { UsersService } from './users.service';

describe('UsersService', () => {
    let service: UsersService;
    let httpMock: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [provideHttpClient(), provideHttpClientTesting()],
        });
        service = TestBed.inject(UsersService);
        httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => httpMock.verify());

    it('should be created', () => {
        expect(service).toBeTruthy();
    });

    describe('update', () => {
        const userId = '550e8400-e29b-41d4-a716-446655440000';
        const url = `/api/users/${userId}`;

        it('sends the documented PATCH body', () => {
            const body: UpdateUserDto = {
                username: 'newuser123',
                emailAddress: 'newuser@example.com',
                firstName: 'Jane',
                lastName: 'Smith',
                contactNumber: '1234567890',
                profilePicture: 'https://example.com/avatar.png',
                auth0UserId: 'auth0|1234567890',
                statusId: 1,
                organizationIdSignin: 'b3dc2519-719b-4e1c-a1ec-0ad2fd023153',
                metadata: '{ "theme": "dark", "language": "en" }',
                userClientAssignment: {
                    clientTypeId: 'cc187a38-1a8c-497a-b101-dcafbb12606b',
                    clientInformationId: '91f87e6f-3857-45a1-b52d-5f7bb2f51d60',
                    userId: 'de7f576b-28c2-4063-b7ad-64b2b279b664',
                    organizationId: 'e7551ee8-fc91-49c7-9e6b-c94a88598251',
                    roleId: 'ad06ef67-1ca3-40c9-90ca-3921e88706ad',
                    updatedBy: 'be08f3ed-03b8-487f-b1ad-c8c25a0ef9df',
                },
            };

            service.update(userId, body).subscribe();

            const req = httpMock.expectOne(url);
            expect(req.request.method).toBe('PATCH');
            expect(req.request.body).toEqual(body);
            req.flush({ userId });
        });

        it('sends only the fields that changed', () => {
            service.update(userId, { firstName: 'Jane' }).subscribe();

            const req = httpMock.expectOne(url);
            expect(req.request.body).toEqual({ firstName: 'Jane' });
            req.flush({ userId });
        });

        it('drops the cached record so the next read refetches', () => {
            service.getUserById(userId).subscribe();
            httpMock.expectOne(url).flush({ data: { userId } });

            // Cached: no second request.
            service.getUserById(userId).subscribe();
            httpMock.expectNone(url);

            service.update(userId, { firstName: 'Jane' }).subscribe();
            httpMock.expectOne(url).flush({ userId });

            service.getUserById(userId).subscribe();
            httpMock.expectOne(url).flush({ data: { userId } });
        });
    });
});
