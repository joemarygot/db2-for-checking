export interface RebootTime {
    id: number;
    time: RebootClock;
}

export interface RebootClock {
    hours: number;
    minutes: number;
}
