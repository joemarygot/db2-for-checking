import { Injectable, signal, TemplateRef } from '@angular/core';

/**
 * A service to manage the content of the sub-navbar component.
 * This service is used to dynamically append content to the sub-navbar component.
 */
@Injectable({
    providedIn: 'root',
})
export class SubNavbarService {
    /** Template projected into the sub-navbar, or null when the page supplies none */
    private _content = signal<TemplateRef<any> | null>(null);

    /** Read-only view of the projected sub-navbar template */
    public content = this._content.asReadonly();

    /** Whether the sub-navbar's date is hidden */
    private _hideDate = signal<boolean>(false);

    /** Read-only view of whether the sub-navbar's date is hidden */
    public hideDate = this._hideDate.asReadonly();

    /** Whether the whole sub-navbar is hidden — see {@link setHidden} */
    private _hidden = signal<boolean>(false);

    /** Read-only view of whether the whole sub-navbar is hidden */
    public hidden = this._hidden.asReadonly();

    /**
     * Sets the content of the sub-navbar component.
     * @param content The template reference to be displayed in the sub-navbar component.
     */
    public setContent<T>(content: TemplateRef<T>) {
        this._content.set(content);
    }

    /**
     * Clears the content of the sub-navbar component.
     */
    public clearContent() {
        this._content.set(null);
    }

    /**
     * Sets whether to hide the date in the sub-navbar.
     * @param hide Boolean flag to hide or show the date
     */
    public setHideDate(hide: boolean) {
        this._hideDate.set(hide);
    }

    /**
     * Sets whether the sub-navbar itself is rendered.
     *
     * @remarks
     * Pages that carry their own header — the create-channel wizard, for one — turn the bar off
     * so the breadcrumb row does not sit above a second title. A page that hides it owns turning
     * it back on in `ngOnDestroy`; the bar is shared, so a page that leaves it hidden takes it
     * away from every page navigated to next.
     *
     * @param hidden Boolean flag to hide or show the whole sub-navbar
     */
    public setHidden(hidden: boolean) {
        this._hidden.set(hidden);
    }
}
