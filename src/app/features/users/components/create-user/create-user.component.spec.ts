import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { firstValueFrom, of, throwError } from 'rxjs';

import { CreateUserStepsService } from '@core';
import { CreateUserDTO } from '@core/dto';
import { TerritoryService } from '@core/services/territory/territory.service';

import { CreateUserComponent } from './create-user.component';

/** Private members reached by the territory tests. */
interface CreateUserInternals {
    selectedUserType: () => { id: string } | null;
    preparePayload(): CreateUserDTO;
    saveTerritoryShape(userId: string, payload: CreateUserDTO): ReturnType<typeof of>;
}

/** Three drawn corners as `[lat, lng]`. */
const TRIANGLE = [
    [40.85, -74.17],
    [40.8, -74.1],
    [40.75, -74.2],
];

/** Territory part of a dealer payload. */
const PAYLOAD_TERRITORY = {
    territoryName: 'Bisayuh',
    region: 'Region 2',
    state: 'CA',
    statusId: 1,
    metadata: '{"mapColor":"#FFEECC"}',
};

/** A saved territory as the API returns it. */
const SAVED_TERRITORY = { territoryId: 't-1', territoryName: 'Bisayuh' };

describe('CreateUserComponent', () => {
    let component: CreateUserComponent;
    let fixture: ComponentFixture<CreateUserComponent>;
    let territoryService: {
        getByOwnerId: ReturnType<typeof vi.fn>;
        create: ReturnType<typeof vi.fn>;
        createBoundary: ReturnType<typeof vi.fn>;
    };

    const internals = (): CreateUserInternals => component as unknown as CreateUserInternals;

    /** Makes the steps service return the given dealer draft. */
    function useDraft(draft: Record<string, unknown>): void {
        vi.spyOn(TestBed.inject(CreateUserStepsService), 'getDraft').mockReturnValue(
            draft as never,
        );
    }

    beforeEach(async () => {
        territoryService = {
            getByOwnerId: vi.fn().mockReturnValue(of(SAVED_TERRITORY)),
            create: vi.fn().mockReturnValue(of(SAVED_TERRITORY)),
            createBoundary: vi.fn().mockReturnValue(of({ boundaryId: 'b-1' })),
        };

        await TestBed.configureTestingModule({
            imports: [CreateUserComponent],
            providers: [{ provide: TerritoryService, useValue: territoryService }],
        }).compileComponents();

        fixture = TestBed.createComponent(CreateUserComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    describe('saveTerritoryShape', () => {
        const payload = (territory?: typeof PAYLOAD_TERRITORY): CreateUserDTO =>
            ({ territory }) as unknown as CreateUserDTO;

        it('[NTV-519 E17] skips the territory calls when the payload has no territory', async () => {
            useDraft({ 'create-territory': { coordinates: TRIANGLE } });

            const result = await firstValueFrom(
                internals().saveTerritoryShape('u-1', payload(undefined)),
            );

            expect(result).toBeNull();
            expect(territoryService.getByOwnerId).not.toHaveBeenCalled();
            expect(territoryService.createBoundary).not.toHaveBeenCalled();
        });

        it('[NTV-519 E18] skips the territory calls when fewer than 3 corners were drawn', async () => {
            useDraft({ 'create-territory': { coordinates: TRIANGLE.slice(0, 2) } });

            const result = await firstValueFrom(
                internals().saveTerritoryShape('u-1', payload(PAYLOAD_TERRITORY)),
            );

            expect(result).toBeNull();
            expect(territoryService.getByOwnerId).not.toHaveBeenCalled();
        });

        it('[NTV-519 E19] saves the shape on the territory the account call created', async () => {
            useDraft({ 'create-territory': { coordinates: TRIANGLE } });

            await firstValueFrom(internals().saveTerritoryShape('u-1', payload(PAYLOAD_TERRITORY)));

            expect(territoryService.getByOwnerId).toHaveBeenCalledWith('u-1');
            expect(territoryService.create).not.toHaveBeenCalled();
            expect(territoryService.createBoundary).toHaveBeenCalledTimes(1);

            const body = territoryService.createBoundary.mock.calls[0][0];
            expect(body.territoryId).toBe('t-1');
            expect(body.label).toBe('Bisayuh');
            expect(JSON.parse(body.boundaryGeo)).toEqual({
                type: 'Polygon',
                coordinates: [
                    [
                        [-74.17, 40.85],
                        [-74.1, 40.8],
                        [-74.2, 40.75],
                        [-74.17, 40.85],
                    ],
                ],
            });
        });

        it('[NTV-519 E20] creates the territory first when the account call did not', async () => {
            useDraft({ 'create-territory': { coordinates: TRIANGLE } });
            territoryService.getByOwnerId.mockReturnValue(of(null));

            await firstValueFrom(internals().saveTerritoryShape('u-1', payload(PAYLOAD_TERRITORY)));

            expect(territoryService.create).toHaveBeenCalledWith({
                territoryName: 'Bisayuh',
                ownerId: 'u-1',
                region: 'Region 2',
                state: 'CA',
                statusId: 1,
                metadata: '{"mapColor":"#FFEECC"}',
            });
            expect(territoryService.createBoundary.mock.calls[0][0].territoryId).toBe('t-1');
        });

        it('[NTV-519 E21] still completes with null when the shape save fails', async () => {
            useDraft({ 'create-territory': { coordinates: TRIANGLE } });
            territoryService.createBoundary.mockReturnValue(throwError(() => new Error('boom')));

            const result = await firstValueFrom(
                internals().saveTerritoryShape('u-1', payload(PAYLOAD_TERRITORY)),
            );

            expect(result).toBeNull();
        });
    });

    describe('preparePayload', () => {
        beforeEach(() => {
            (component as unknown as { selectedUserType: unknown }).selectedUserType = signal({
                id: 'dealer',
            });
        });

        const draft = (territory: Record<string, unknown>) => ({
            'input-information': { emailAddress: 'a@b.c', region: 'Region 2', state: 'NY' },
            'create-territory': territory,
        });

        it('[NTV-519 E22] adds the trimmed territory with its colour as JSON metadata', () => {
            useDraft(draft({ territoryName: '  Bisayuh  ', state: 'CA', color: '#FFEECC' }));

            expect(internals().preparePayload().territory).toEqual({
                territoryName: 'Bisayuh',
                region: 'Region 2',
                state: 'CA',
                statusId: 1,
                metadata: '{"mapColor":"#FFEECC"}',
            });
        });

        it('[NTV-519 E22] falls back to the dealer state and leaves out metadata without a colour', () => {
            useDraft(draft({ territoryName: 'Bisayuh' }));

            const territory = internals().preparePayload().territory;

            expect(territory?.state).toBe('NY');
            expect(territory && 'metadata' in territory).toBe(false);
        });

        it('[NTV-519 E22] adds no territory when no territory name was entered', () => {
            useDraft(draft({ territoryName: '' }));

            expect(internals().preparePayload().territory).toBeUndefined();
        });
    });
});
