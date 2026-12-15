import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { CreateHostComponent } from './create-host.component';

describe('CreateHostComponent', () => {
    let component: CreateHostComponent;
    let fixture: ComponentFixture<CreateHostComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [CreateHostComponent],
            providers: [provideRouter([])],
        }).compileComponents();

        fixture = TestBed.createComponent(CreateHostComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
