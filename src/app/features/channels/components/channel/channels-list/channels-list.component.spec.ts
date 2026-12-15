import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { ChannelsListComponent } from './channels-list.component';

describe('ChannelsListComponent', () => {
    let component: ChannelsListComponent;
    let fixture: ComponentFixture<ChannelsListComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [ChannelsListComponent],
            providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
        }).compileComponents();

        fixture = TestBed.createComponent(ChannelsListComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
