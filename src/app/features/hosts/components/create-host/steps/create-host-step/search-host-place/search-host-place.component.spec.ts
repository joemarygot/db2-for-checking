import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CreateHostLicensesService, CreateHostStateService } from '@core';
import { SearchHostPlaceComponent } from './search-host-place.component';

describe('SearchHostPlaceComponent', () => {
    let component: SearchHostPlaceComponent;
    let fixture: ComponentFixture<SearchHostPlaceComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [SearchHostPlaceComponent],
            providers: [
                CreateHostStateService,
                CreateHostLicensesService,
                provideHttpClient(),
                provideHttpClientTesting(),
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(SearchHostPlaceComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
