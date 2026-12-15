import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { ChannelsComponent } from './channels.component';

describe('ChannelsComponent', () => {
    let component: ChannelsComponent;
    let fixture: ComponentFixture<ChannelsComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [ChannelsComponent],
            providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
        }).compileComponents();

        fixture = TestBed.createComponent(ChannelsComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
