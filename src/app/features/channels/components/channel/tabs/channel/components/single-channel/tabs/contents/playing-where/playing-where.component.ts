/** Angular Imports */
import { Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, filter, of, switchMap } from 'rxjs';

/** Third Party Imports */
import { Skeleton } from '@ntv360/component-pantry';

/** Core Imports */
import { AuthService } from '@core/services/auth/auth.service';
import { ChannelService } from '@core/services/channels/channel.service';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';
import { withLoading } from '@shared/utils';

/** Local Imports */
import { PLAYING_WHERE_SKELETON_ROWS } from './playing-where.constants';
import {
    PlayingWhereColumn,
    PlayingWhereColumnKey,
    PlayingWhereOption,
    PlayingWhereResolvedColumn,
} from './playing-where.interfaces';
import { toPlayingWhereColumns } from './playing-where.utils';

@Component({
    selector: 'app-channel-playing-where',
    standalone: true,
    imports: [Skeleton],
    templateUrl: './playing-where.component.html',
    styleUrl: './playing-where.component.scss',
})
export class ChannelPlayingWhereComponent {
    /** Signed-in user and role lookup */
    private authService = inject(AuthService);

    /** Channel API client */
    private channelService = inject(ChannelService);

    /** Teardown handle for the fetch stream */
    private destroyRef = inject(DestroyRef);

    /** Channel whose Playing Where tree is shown */
    public channelId = input<string | null>(null);

    /** Icon sprite lookup */
    public icons = SVG_ICONS;

    /** Path to the shared SVG icon sprite */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /** Placeholder rows per column while loading */
    public skeletonRows: readonly number[] = PLAYING_WHERE_SKELETON_ROWS;

    /** Whether the Playing Where tree is being fetched */
    public isLoading = signal<boolean>(false);

    /** Columns of the drill-down — dealer → playlist → block → host → license */
    public columns = signal<PlayingWhereColumn[]>(toPlayingWhereColumns([]));

    /** Explicitly clicked option id per column, before defaulting */
    public selectedIdByColumn = signal<Partial<Record<PlayingWhereColumnKey, string>>>({});

    /** Whether the signed-in role is Dealer, which sees only its own dealer branch. */
    public isDealerRole = computed<boolean>(
        () => this.authService.effectiveRoleName()?.toLowerCase() === 'dealer',
    );

    /**
     * The columns narrowed by the selection to their left, each paired with its effective
     * selection, which falls back to the first visible row so the chain always resolves.
     */
    public resolvedColumns = computed<PlayingWhereResolvedColumn[]>(() => {
        const selections = this.selectedIdByColumn();
        const resolved: PlayingWhereResolvedColumn[] = [];
        let parentId: string | null = null;

        this.columns().forEach((column, index) => {
            const options =
                index === 0
                    ? column.options
                    : parentId
                      ? column.options.filter((option) => option.parentId === parentId)
                      : [];

            const clickedId = selections[column.key];
            const selectedId =
                clickedId && options.some((option) => option.id === clickedId)
                    ? clickedId
                    : (options[0]?.id ?? null);

            resolved.push({ column, options, selectedId });
            parentId = selectedId;
        });

        return resolved;
    });

    /** The resolved columns shown on screen; the Dealer role does not see the Dealers column. */
    public visibleColumns = computed<PlayingWhereResolvedColumn[]>(() =>
        this.isDealerRole()
            ? this.resolvedColumns().filter((resolved) => resolved.column.key !== 'dealers')
            : this.resolvedColumns(),
    );

    constructor() {
        this.initPlayingWhereStream();
    }

    /**
     * Selects an option and drops the selections to its right, so the columns downstream
     * re-default to the new branch.
     *
     * @param columnKey - The column the option belongs to.
     * @param option - The clicked option.
     */
    public selectOption(columnKey: PlayingWhereColumnKey, option: PlayingWhereOption): void {
        const columnKeys = this.columns().map((column) => column.key);
        const clickedIndex = columnKeys.indexOf(columnKey);

        this.selectedIdByColumn.update((current) => {
            const next: Partial<Record<PlayingWhereColumnKey, string>> = { ...current };
            columnKeys.slice(clickedIndex + 1).forEach((key) => delete next[key]);
            next[columnKey] = option.id;
            return next;
        });
    }

    /**
     * Opens the option's detail page in a new tab without changing the selection.
     *
     * @param event - The icon click, stopped so the row isn't re-selected.
     * @param column - The column the option belongs to.
     * @param option - The option to open.
     */
    public openDetail(event: Event, column: PlayingWhereColumn, option: PlayingWhereOption): void {
        event.stopPropagation();
        if (!column.detailRoute) return;
        window.open(column.detailRoute(option.entityId), '_blank');
    }

    /** Fetches the Playing Where tree whenever the channel id is set and maps it into columns */
    private initPlayingWhereStream(): void {
        toObservable(this.channelId)
            .pipe(
                filter((id): id is string => !!id),
                switchMap((id) =>
                    this.channelService.getPlayingWhere(id).pipe(
                        withLoading(this.isLoading),
                        catchError(() => of([])),
                    ),
                ),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((dealers) => {
                this.selectedIdByColumn.set({});
                this.columns.set(toPlayingWhereColumns(dealers));
            });
    }
}
