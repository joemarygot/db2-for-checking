export interface NameTerritoryLayout {
    accordions: {
        header: string;
        index: number;
        field: string;
    }[];
    details: {
        field: string;
        label: string;
        suffix?: string;
        format?: string;
    }[];
}
