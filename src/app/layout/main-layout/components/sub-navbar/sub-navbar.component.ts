import { CommonModule, DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BreadcrumbItem, Breadcrumbs } from '@ntv360/component-pantry';
import { fromEvent } from 'rxjs';
import { SubNavbarService } from './sub-navbar.service';

@Component({
    selector: 'app-sub-navbar',
    standalone: true,
    imports: [CommonModule, Breadcrumbs],
    templateUrl: './sub-navbar.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './sub-navbar.component.scss',
})
export class SubNavbarComponent {
    /**
     * Service to dynamically append content on the sub-navbar component
     * since we can either display the time (default) or some content e.g button
     */
    protected subNavbarService = inject(SubNavbarService);

    /**
     * Signal to track if the page has been scrolled.
     */
    public scrolled = signal(false);

    /** Watches scrolling of the page area below the navbar, which does not bubble. */
    constructor() {
        fromEvent(inject(DOCUMENT), 'scroll', { capture: true })
            .pipe(takeUntilDestroyed())
            .subscribe((event) => this.onContentScroll(event.target));
    }

    /**
     * Updates the 'scrolled' signal when the page area scrolls.
     *
     * @param target - Whatever was scrolled.
     */
    onContentScroll(target: EventTarget | null): void {
        if (
            !(target instanceof HTMLElement) ||
            !target.classList.contains('main-layout__content')
        ) {
            return;
        }

        if (target.scrollTop > 50) {
            this.scrolled.set(true);
        } else if (target.scrollTop < 10) {
            this.scrolled.set(false);
        }
    }

    /**
     * The title of the current page or section.
     */
    public title = input<string>('');

    /**
     * The parent section or module for breadcrumb navigation.
     */
    public parent = input<string>('');

    /**
     * The url to navigate back to when click the breadcrumb
     */
    public url = input<string>('');

    /**
     * The current date used for display in the sub-navbar.
     */
    public today: Date = new Date();

    /**
     * Dynamically generates the list of breadcrumb items based on the current parent and title signals.
     * @returns An array of BreadcrumbItem objects for the ntv-breadcrumbs component.
     */
    public get breadcrumbItems(): BreadcrumbItem[] {
        const items: BreadcrumbItem[] = [];

        if (this.parent()) {
            items.push({
                label: this.parent(),
                url: this.url(),
            });
        }

        items.push({ label: this.title() });

        return items;
    }
}
