import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CreateHostStateService, CreateHostStepsService } from '@core';
import { CreateScreenComponent } from './create-screen.component';

describe('CreateScreenComponent', () => {
    let component: CreateScreenComponent;
    let fixture: ComponentFixture<CreateScreenComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [CreateScreenComponent],
            providers: [
                CreateHostStateService,
                CreateHostStepsService,
                provideHttpClient(),
                provideHttpClientTesting(),
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(CreateScreenComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
