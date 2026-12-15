/** Angular Imports */
import { Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, of, switchMap } from 'rxjs';

/** Third Party Imports */
import { Skeleton, ToggleButton } from '@ntv360/component-pantry';

/** Core Imports */
import {
    ApiDealerProgrammaticProvider,
    UpdateDealerProgrammaticDto,
} from '@core/services/dealer/dealer-admin-tabs.interfaces';
import { DealerAdminTabsService } from '@core/services/dealer/dealer-admin-tabs.service';

/** Shared Imports */
import { SearchbarComponent } from '@shared/components/searchbar/searchbar.component';
import { ToastService } from '@shared/components/toast/toast.service';
import { SVG_ICONS } from '@shared/constants';
import { withLoading } from '@shared/utils';

/** Local Imports */
import { UiProgrammaticProvider } from '../../interfaces';

/** Placeholder rows shown while the providers load. */
const SKELETON_ROWS: number[] = [1, 2, 3, 4, 5, 6];

/** Programmatic tab of the single-dealer page: providers and the hosts each one plays on. */
@Component({
    selector: 'app-dealer-programmatic-tab',
    standalone: true,
    imports: [SearchbarComponent, Skeleton, ToggleButton],
    templateUrl: './dealer-programmatic-tab.component.html',
    styleUrl: './dealer-programmatic-tab.component.scss',
})
export class DealerProgrammaticTabComponent {
    private adminTabsService = inject(DealerAdminTabsService);
    private toastService = inject(ToastService);
    private destroyRef = inject(DestroyRef);

    /** Id of the dealer whose providers are listed (the dealer's user id). */
    public dealerId = input.required<string>();

    /** Path to the shared SVG sprite. */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /** Sprite icon lookup. */
    public icons: typeof SVG_ICONS = SVG_ICONS;

    /** Placeholder rows shown while the providers load. */
    public readonly skeletonRows = SKELETON_ROWS;

    /** Providers as the API sent them. */
    public providers = signal<ApiDealerProgrammaticProvider[]>([]);

    /** Whether the providers are loading. */
    public isLoading = signal<boolean>(false);

    /** Search term typed in the search bar. */
    public searchTerm = signal<string>('');

    /** Ids of the expanded providers. */
    public expandedIds = signal<ReadonlySet<string>>(new Set());

    /** Providers shown: those whose name, or one of whose hosts, matches the search. */
    public visibleProviders = computed<UiProgrammaticProvider[]>(() => {
        const term = this.searchTerm().toLowerCase();
        return this.providers()
            .map((provider) => {
                const nameMatches = !term || provider.providerName.toLowerCase().includes(term);
                const hosts = provider.hosts
                    .filter((host) => nameMatches || host.hostName.toLowerCase().includes(term))
                    .map((host) => ({
                        id: host.hostId,
                        name: host.hostName,
                        enabled: host.enabled,
                    }));
                return {
                    id: provider.providerId,
                    name: provider.providerName,
                    enabled: provider.enabled,
                    hosts,
                    matches: nameMatches || hosts.length > 0,
                };
            })
            .filter((provider) => provider.matches)
            .map(({ matches: _matches, ...provider }) => provider);
    });

    /** Whether every provider is on. */
    public allEnabled = computed(
        () => this.providers().length > 0 && this.providers().every((provider) => provider.enabled),
    );

    constructor() {
        this.initProvidersStream();
    }

    /**
     * Applies the search, opening providers that match through one of their hosts.
     *
     * @param term - The typed term.
     */
    public onSearch(term: string): void {
        const value = term.trim();
        this.searchTerm.set(value);
        if (!value) return;
        const lower = value.toLowerCase();
        const open = this.providers()
            .filter(
                (provider) =>
                    !provider.providerName.toLowerCase().includes(lower) &&
                    provider.hosts.some((host) => host.hostName.toLowerCase().includes(lower)),
            )
            .map((provider) => provider.providerId);
        if (open.length) this.expandedIds.set(new Set([...this.expandedIds(), ...open]));
    }

    /**
     * Opens or closes a provider's host list.
     *
     * @param id - Provider id.
     */
    public toggleExpanded(id: string): void {
        const next = new Set(this.expandedIds());
        if (next.has(id)) next.delete(id);
        else next.add(id);
        this.expandedIds.set(next);
    }

    /**
     * Switches every provider and host.
     *
     * @param enabled - The new state.
     */
    public onToggleAll(enabled: boolean): void {
        this.save({ enabled });
    }

    /**
     * Switches a provider and its hosts.
     *
     * @param providerId - Provider id.
     * @param enabled - The new state.
     */
    public onToggleProvider(providerId: string, enabled: boolean): void {
        this.save({ enabled, providerId });
    }

    /**
     * Switches one host of a provider.
     *
     * @param providerId - Provider id.
     * @param hostId - Host id.
     * @param enabled - The new state.
     */
    public onToggleHost(providerId: string, hostId: string, enabled: boolean): void {
        this.save({ enabled, providerId, hostId });
    }

    /**
     * Shows a switch straight away and saves it, putting the list back if the save fails.
     *
     * @param dto - What to switch and to which state.
     */
    private save(dto: UpdateDealerProgrammaticDto): void {
        const before = this.providers();
        this.providers.set(applySwitch(before, dto));
        this.adminTabsService
            .updateProgrammatic(this.dealerId(), dto)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (providers) => this.providers.set(providers),
                error: () => {
                    this.providers.set(before);
                    this.toastService.error('The programmatic setting could not be saved');
                },
            });
    }

    /** Loads the providers whenever the dealer changes. */
    private initProvidersStream(): void {
        toObservable(this.dealerId)
            .pipe(
                switchMap((dealerId) =>
                    this.adminTabsService.getProgrammaticProviders(dealerId).pipe(
                        withLoading(this.isLoading),
                        catchError(() => of<ApiDealerProgrammaticProvider[]>([])),
                    ),
                ),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((providers) => {
                this.expandedIds.set(new Set());
                this.providers.set(providers);
            });
    }
}

/**
 * Applies a switch to the providers the same way the API does: every provider, one provider
 * and its hosts, or one host, with a provider on while any of its hosts is on.
 *
 * @param providers - Providers before the switch.
 * @param dto - What to switch and to which state.
 * @returns Providers after the switch.
 */
export function applySwitch(
    providers: ApiDealerProgrammaticProvider[],
    dto: UpdateDealerProgrammaticDto,
): ApiDealerProgrammaticProvider[] {
    return providers.map((provider) => {
        if (dto.providerId && dto.providerId !== provider.providerId) return provider;
        if (dto.hostId) {
            const hosts = provider.hosts.map((host) =>
                host.hostId === dto.hostId ? { ...host, enabled: dto.enabled } : host,
            );
            return { ...provider, hosts, enabled: hosts.some((host) => host.enabled) };
        }
        return {
            ...provider,
            enabled: dto.enabled,
            hosts: provider.hosts.map((host) => ({ ...host, enabled: dto.enabled })),
        };
    });
}
