/** Angular Imports */
import { inject, Service, signal } from '@angular/core';

/** Local Imports */
import { AuthService } from '../auth/auth.service';
import {
    ActivityActor,
    ActivityLogEntry,
    ActivityLogFilter,
    ActivityLogInput,
} from './activity-logger.interfaces';

/** Records who did what, where and when, for any module to call after a successful action. */
@Service()
export class ActivityLoggerService {
    /** Provides the signed-in user the entry is attributed to. */
    private readonly _authService = inject(AuthService);

    /** Entries recorded this session, newest first; stands in for the activity-logs API until it exists. */
    private readonly _entries = signal<ActivityLogEntry[]>([]);

    /** Entries recorded this session, newest first. */
    public readonly entries = this._entries.asReadonly();

    /**Stamps an action with its user, time, timezone and device, and records it.
     *
     * @param input - Module, action, target and changes of what just happened.
     * @returns The entry that was recorded.
     */
    public log(input: ActivityLogInput): ActivityLogEntry {
        const entry: ActivityLogEntry = {
            ...input,
            logId: this.createLogId(),
            actor: this.resolveActor(),
            occurredAt: this.formatLocalIso(new Date()),
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            ipAddress: null,
            device: this.describeDevice(),
        };

        this._entries.update((entries) => [entry, ...entries]);
        return entry;
    }

    /** Reads the entries recorded this session, optionally narrowed to a module or record.
     *
     * @param filter - Module and/or target id to keep.
     * @returns Matching entries, newest first.
     */
    public getEntries(filter: ActivityLogFilter = {}): ActivityLogEntry[] {
        return this._entries().filter(
            (entry) =>
                (!filter.module || entry.module === filter.module) &&
                (!filter.targetId || entry.target.id === filter.targetId),
        );
    }

    /** Creates the unique id of a new entry.
     *
     * @returns A UUID.
     */
    private createLogId(): string {
        return crypto.randomUUID();
    }

    /** Reads the signed-in user's id, name and role for the entry.
     *
     * @returns The actor, with empty values when nobody is signed in.
     */
    private resolveActor(): ActivityActor {
        const user = this._authService.user()?.data;

        return {
            userId: user?.userId ?? '',
            name: `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim(),
            role: user?.roleName ?? '',
        };
    }

    /** Formats a date as local ISO time that keeps its UTC offset.
     *
     * @param date - The moment to format.
     * @returns For example `2026-11-19T11:14:57+08:00`.
     */
    private formatLocalIso(date: Date): string {
        const pad = (value: number): string => String(value).padStart(2, '0');
        const offsetMinutes = -date.getTimezoneOffset();
        const sign = offsetMinutes >= 0 ? '+' : '-';
        const offsetHours = pad(Math.floor(Math.abs(offsetMinutes) / 60));
        const offsetRemainder = pad(Math.abs(offsetMinutes) % 60);

        return (
            `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
            `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` +
            `${sign}${offsetHours}:${offsetRemainder}`
        );
    }

    /** Names the browser and operating system of this session.
     *
     * @returns For example `Chrome 142 on Windows`, or `Unknown device` when it can't be read.
     */
    private describeDevice(): string {
        const agent = navigator.userAgent;
        const browsers: [string, RegExp][] = [
            ['Edge', /Edg\/(\d+)/],
            ['Firefox', /Firefox\/(\d+)/],
            ['Chrome', /Chrome\/(\d+)/],
            ['Safari', /Version\/(\d+).*Safari/],
        ];
        const systems: [string, RegExp][] = [
            ['Windows', /Windows/],
            ['Android', /Android/],
            ['iOS', /iPhone|iPad/],
            ['macOS', /Mac OS X/],
            ['Linux', /Linux/],
        ];

        const browser = browsers
            .map(([name, pattern]) => {
                const version = pattern.exec(agent)?.[1];
                return version ? `${name} ${version}` : null;
            })
            .find((match) => match !== null);
        const system = systems.find(([, pattern]) => pattern.test(agent))?.[0];

        return browser && system
            ? `${browser} on ${system}`
            : (browser ?? system ?? 'Unknown device');
    }
}
