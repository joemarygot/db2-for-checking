import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { ChannelComponent } from './channel.component';

describe('ChannelComponent', () => {
    let component: ChannelComponent;
    let fixture: ComponentFixture<ChannelComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [ChannelComponent],
            providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
        }).compileComponents();

        fixture = TestBed.createComponent(ChannelComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
