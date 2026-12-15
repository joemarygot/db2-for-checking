/** Angular Imports */
import {
    AfterViewInit,
    Component,
    DestroyRef,
    OnDestroy,
    OnInit,
    TemplateRef,
    computed,
    inject,
    signal,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { ModalActionsComponent } from '@shared/components/modal-actions/modal-actions.component';
import { ModalHeadingComponent } from '@shared/components/modal-heading/modal-heading.component';
import { Observable, catchError, forkJoin, of, tap } from 'rxjs';

/** Third Party Imports */
import { Button, Dropdown, DropdownOption, Input, Modal } from '@ntv360/component-pantry';

/** Core Imports */
import {
    ApiGlobalSettings,
    ApiPlayerSummary,
    ApiReferenceItem,
    ReferenceKind,
    ReferenceLists,
    SaveGlobalSettingsDto,
} from '@core/services/admin-tools/admin-tools.interfaces';
import { AdminToolsService } from '@core/services/admin-tools/admin-tools.service';

/** Layout Imports */
import { SubNavbarService } from '@layouts/main-layout/components';

/** Shared Imports */
import {
    ConfirmationModalComponent,
    PaginationInfoComponent,
    StatsCardComponent,
    TableComponent,
    TableToolbarComponent,
    TabsComponent,
    ToastService,
} from '@shared/components';
import { NtvTableCellDirective } from '@shared/components/table/directives';
import { STAT_ICON_COLORS, SVG_ICONS, SVG_SPRITE_PATH, StatIconColor } from '@shared/constants';
import { StatsData, TableToolbarButton } from '@shared/interfaces';
import { Logger, createStatItem, formatDateTime, withLoading } from '@shared/utils';

/** Local Imports */
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';
import { GlobalSettingsModalComponent } from './components/global-settings-modal/global-settings-modal.component';
import {
    FLEET_ACTIONS,
    REFERENCE_CONFIGS,
    ReferenceConfig,
    TOOLS_PAGE_SIZE,
    TOOLS_TABS,
} from './constants/tools.constants';
import { toFieldMap, toReferenceValues } from './utils/reference.util';

/** A change waiting for confirmation. */
interface PendingChange {
    /** Dialog title. */
    title: string;
    /** Dialog message. */
    message: string;
    /** Confirm button text. */
    confirmText: string;
    /** Message shown after success. */
    success: string;
    /** Request to send. */
    request: Observable<unknown>;
    /** Runs after success. */
    done?: () => void;
}

/** The reference record open in the form. */
interface ReferenceDraft {
    /** Record id, absent for a new record. */
    itemId?: string;
    /** Field values. */
    values: Record<string, string>;
}

/** Administrative Tools: fleet controls, global settings and reference data. */
@Component({
    selector: 'app-tools',
    standalone: true,
    imports: [
        ModalCloseComponent,
        Button,
        Dropdown,
        FormsModule,
        Input,
        ConfirmationModalComponent,
        GlobalSettingsModalComponent,
        Modal,
        NtvTableCellDirective,
        PaginationInfoComponent,
        StatsCardComponent,
        TableComponent,
        TableToolbarComponent,
        TabsComponent,
        ModalHeadingComponent,
        ModalActionsComponent,
        FormFieldComponent,
    ],
    templateUrl: './tools.component.html',
    styleUrl: './tools.component.scss',
})
export class ToolsComponent implements OnInit, AfterViewInit, OnDestroy {
    /** Button looks shared by the modal footers. */
    public modalButtons = MODAL_BUTTONS;

    private toolsService = inject(AdminToolsService);
    private subNavbarService = inject(SubNavbarService);
    private toastService = inject(ToastService);
    private destroyRef = inject(DestroyRef);

    /** Danger badge and settings button projected into the sub-navbar. */
    private readonly subNavBarContent = viewChild<TemplateRef<unknown>>('subNavBarContent');

    /** Player counts. */
    public players = signal<ApiPlayerSummary | null>(null);

    /** Global settings. */
    public settings = signal<ApiGlobalSettings | null>(null);

    /** Records of each reference list. */
    public reference = signal<ReferenceLists>({
        xml: [],
        codes: [],
        cities: [],
    });

    /** Whether data is loading. */
    public isLoading = signal<boolean>(false);

    /** Whether a change is being sent. */
    public isSaving = signal<boolean>(false);

    /** Selected tab. */
    public tabIndex = signal<number>(0);

    /** Search text. */
    public searchTerm = signal<string>('');

    /** Selected filter values keyed by field. */
    public filters = signal<Record<string, string>>({});

    /** Ids of the ticked rows. */
    public selectedIds = signal<string[]>([]);

    /** Rows visible. */
    public limit = signal<number>(TOOLS_PAGE_SIZE);

    /** Terminal text. */
    public script = signal<string>('');

    /** Record open in the form, or null when closed. */
    public draft = signal<ReferenceDraft | null>(null);

    /** Whether Global Settings is open. */
    public showSettings = signal<boolean>(false);

    /** Change waiting for confirmation. */
    public pendingChange = signal<PendingChange | null>(null);

    /** Tabs of the page. */
    public readonly tabs = TOOLS_TABS;

    /** Admin actions. */
    public readonly actions = FLEET_ACTIONS;

    /** Path of the SVG sprite. */
    public readonly spritePath = SVG_SPRITE_PATH;

    /** The reference list of the selected tab, or null on the console tab. */
    public config = computed<ReferenceConfig | null>(
        () => REFERENCE_CONFIGS[this.tabIndex() - 1] ?? null,
    );

    /** Fields the current table can be filtered by. */
    public filterFields = computed(
        () => this.config()?.fields.filter((field) => field.filterable) ?? [],
    );

    /** Overview cards. */
    public statCards = computed<StatsData[]>(() => {
        const players = this.players();
        const reference = this.reference();
        const settings = this.settings();
        const card = (
            title: string,
            description: string,
            iconKey: string,
            total: number,
            stats: Array<[string, string]>,
            color: StatIconColor,
        ): StatsData =>
            createStatItem({
                title,
                description,
                iconKey,
                total,
                ...color,
                stats: stats.map(([label, value]) => ({
                    label,
                    value,
                    colorClass: 'text-accent-main',
                })),
            });

        return [
            card(
                'Total Players',
                'Receive fleet actions',
                'tv',
                players?.total ?? 0,
                [
                    ['Online', `${players?.online ?? 0}`],
                    ['Inactive', `${players?.inactive ?? 0}`],
                ],
                STAT_ICON_COLORS.accent,
            ),
            card(
                'Reference Data',
                'Activity codes, XML tags and cities',
                'list-lines',
                reference.codes.length + reference.xml.length + reference.cities.length,
                [
                    ['Codes', `${reference.codes.length}`],
                    ['Tags', `${reference.xml.length}`],
                    ['Cities', `${reference.cities.length}`],
                ],
                STAT_ICON_COLORS.information,
            ),
            card(
                'Global Settings',
                settings ? `Last updated ${formatDateTime(settings.updatedAt)}` : 'Loading',
                SVG_ICONS.clockRegular,
                [settings?.vistarNetworkId, settings?.hasApiKey].filter(Boolean).length,
                [
                    ['Network ID', settings?.vistarNetworkId || 'Not set'],
                    ['API Key', settings?.hasApiKey ? 'Saved' : 'Not set'],
                ],
                STAT_ICON_COLORS.infoAlert,
            ),
        ];
    });

    /** Records matching the search and filters. */
    public filteredRows = computed<Array<Record<string, string>>>(() => {
        const config = this.config();
        if (!config) return [];
        const term = this.searchTerm().trim().toLowerCase();
        const filters = this.filters();

        const items: ApiReferenceItem[] = this.reference()[config.kind];

        return items
            .map((item) => ({ ...item, fields: toFieldMap(item.values) }))
            .filter(
                (item) =>
                    Object.entries(filters).every(
                        ([key, value]) => !value || item.fields[key] === value,
                    ) && Object.values(item.fields).join(' ').toLowerCase().includes(term),
            )
            .map((item) => ({
                ...item.fields,
                id: item.itemId,
                date: formatDateTime(item.createdAt),
            }));
    });

    /** Rows shown. */
    public rows = computed(() => this.filteredRows().slice(0, this.limit()));

    /** Toolbar buttons of the reference tabs. */
    public toolbarButtons = computed<TableToolbarButton[]>(() => [
        { buttonName: 'Bulk Delete', icon: 'trash', disabled: this.selectedIds().length === 0 },
        { buttonName: 'Add', icon: 'plus' },
    ]);

    /** Whether the open form has every field filled. */
    public canSaveDraft = computed<boolean>(() => {
        const draft = this.draft();
        return (
            !!draft &&
            !this.isSaving() &&
            !!this.config()?.fields.every((field) => draft.values[field.key]?.trim())
        );
    });

    public ngOnInit(): void {
        this.loadData();
    }

    public ngAfterViewInit(): void {
        this.subNavbarService.setContent(this.subNavBarContent()!);
    }

    public ngOnDestroy(): void {
        this.subNavbarService.clearContent();
    }

    /** Loads players, settings and reference data. */
    public loadData(): void {
        forkJoin({
            players: this.toolsService.getPlayers(),
            settings: this.toolsService.getSettings(),
            xml: this.toolsService.getReference('xml'),
            codes: this.toolsService.getReference('codes'),
            cities: this.toolsService.getReference('cities'),
        })
            .pipe(
                withLoading(this.isLoading),
                catchError((err: unknown) => {
                    Logger.error('ToolsComponent', 'Error loading tools:', err);
                    this.toastService.error('Tools could not be loaded. Please try again.');
                    return of(null);
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((result) => {
                if (!result) return;
                const { players, settings, xml, codes, cities } = result;
                this.players.set(players);
                this.settings.set(settings);
                this.reference.set({ xml, codes, cities });
                this.selectedIds.set([]);
            });
    }

    /**
     * Switches tabs and clears search, filters and selection.
     *
     * @param index - Selected tab.
     */
    public onTabChange(index: number): void {
        this.tabIndex.set(index);
        this.searchTerm.set('');
        this.filters.set({});
        this.selectedIds.set([]);
        this.limit.set(TOOLS_PAGE_SIZE);
    }

    /**
     * Applies the search text.
     *
     * @param term - Typed text.
     */
    public onSearch(term: string): void {
        this.searchTerm.set(term);
        this.selectedIds.set([]);
    }

    /**
     * Applies one filter.
     *
     * @param key - Filtered field.
     * @param event - Change event of the filter list.
     */
    public onFilter(key: string, event: Event): void {
        const value = (event.target as HTMLSelectElement).value;
        this.filters.update((filters) => ({ ...filters, [key]: value }));
        this.selectedIds.set([]);
    }

    /**
     * Records the ticked rows.
     *
     * @param rows - Selected table rows.
     */
    public onSelection(rows: Array<{ id: string }>): void {
        this.selectedIds.set(rows.map((row) => row.id));
    }

    /** Shows more rows. */
    public showMore(): void {
        this.limit.update((limit) => limit + TOOLS_PAGE_SIZE);
    }

    /**
     * Runs a toolbar button.
     *
     * @param action - Button name.
     */
    public onToolbarAction(action: string): void {
        if (action === 'Add') this.draft.set({ values: {} });
        if (action === 'Bulk Delete') this.askDelete(this.selectedIds());
    }

    /**
     * Opens a record in the form.
     *
     * @param row - Table row.
     */
    public edit(row: Record<string, string>): void {
        const items: ApiReferenceItem[] = this.reference()[this.config()!.kind];
        const item = items.find((i) => i.itemId === row['id']);
        if (item) this.draft.set({ itemId: item.itemId, values: toFieldMap(item.values) });
    }

    /**
     * Changes one field of the form.
     *
     * @param key - Field.
     * @param event - Input event.
     */
    public onDraftInput(key: string, event: Event): void {
        this.onDraftValue(key, (event.target as HTMLInputElement).value);
    }

    /**
     * Records a value picked or typed in the form.
     *
     * @param key - Field key.
     * @param value - New value.
     */
    public onDraftValue(key: string, value: string): void {
        this.draft.update((draft) =>
            draft ? { ...draft, values: { ...draft.values, [key]: value } } : draft,
        );
    }

    /** Dropdown options of each form field that has a fixed list. */
    protected fieldOptions = computed<Record<string, DropdownOption[]>>(() =>
        Object.fromEntries(
            (this.config()?.fields ?? [])
                .filter((field) => field.options)
                .map((field) => [
                    field.key,
                    (field.options ?? []).map((option) => ({ label: option, value: option })),
                ]),
        ),
    );

    /** Saves the record in the form. */
    public saveDraft(): void {
        const draft = this.draft();
        const config = this.config();
        if (!draft || !config || !this.canSaveDraft()) return;
        const values = toReferenceValues(config.kind, draft.values);
        this.send(
            this.toolsService.saveReference(config.kind, values, draft.itemId),
            `${config.noun} saved`,
            () => this.draft.set(null),
        );
    }

    /**
     * Asks to delete records.
     *
     * @param ids - Records to delete.
     */
    public askDelete(ids: string[]): void {
        const config = this.config();
        if (!config || ids.length === 0) return;
        this.pendingChange.set({
            title: ids.length === 1 ? 'Delete Item?' : `Delete ${ids.length} Items?`,
            message: 'The selected reference data will be permanently deleted.',
            confirmText: 'Delete',
            success: 'Deleted',
            request: this.toolsService.deleteReference(config.kind, ids),
        });
    }

    /**
     * Asks to run a fleet action.
     *
     * @param item - Chosen action.
     */
    public askAction(item: (typeof FLEET_ACTIONS)[number]): void {
        this.pendingChange.set({
            title: `${item.title}?`,
            message: `${item.description}. ${this.players()?.online ?? 0} players are online. Continue?`,
            confirmText: item.button,
            success: item.success,
            request: this.toolsService.runAction(item.action),
        });
    }

    /** Asks to send the terminal script. */
    public askSendScript(): void {
        const script = this.script().trim();
        if (!script) return;
        this.pendingChange.set({
            title: 'Send script?',
            message: `This runs your script on ${this.players()?.online ?? 0} online players. Continue?`,
            confirmText: 'Send Script',
            success: 'Script sent',
            request: this.toolsService.sendScript(script),
            done: () => this.script.set(''),
        });
    }

    /**
     * Records the terminal text.
     *
     * @param event - Input event.
     */
    public onScriptInput(event: Event): void {
        this.script.set((event.target as HTMLTextAreaElement).value);
    }

    /**
     * Saves Global Settings.
     *
     * @param data - Form value.
     */
    public saveSettings(data: SaveGlobalSettingsDto): void {
        this.send(this.toolsService.saveSettings(data), 'Global settings saved', () =>
            this.showSettings.set(false),
        );
    }

    /** Sends the confirmed change. */
    public confirmChange(): void {
        const change = this.pendingChange();
        if (!change) return;
        this.send(change.request, change.success, () => {
            this.pendingChange.set(null);
            change.done?.();
        });
    }

    /**
     * Sends a change, then reloads the page data.
     *
     * @param request - Change to send.
     * @param message - Success message.
     * @param done - Closes whatever started the change.
     */
    private send(request: Observable<unknown>, message: string, done: () => void): void {
        request
            .pipe(
                withLoading(this.isSaving),
                tap(() => {
                    done();
                    this.toastService.success(message);
                    this.loadData();
                }),
                catchError((err: unknown) => {
                    Logger.error('ToolsComponent', 'Error saving tools change:', err);
                    this.toastService.error('The request failed. Please try again.');
                    return of(null);
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe();
    }
}
