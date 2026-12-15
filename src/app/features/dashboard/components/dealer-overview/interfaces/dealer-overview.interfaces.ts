/** One row of the "Needs your attention" card. */
export interface DealerAttentionItem {
    /** Which panel the row opens. */
    key: DealerPanelKey;
    /** Sprite icon id. */
    icon: string;
    /** Issue title. */
    title: string;
    /** Supporting line. */
    description: string;
    /** Button label. */
    actionLabel: string;
}

/** Panels opened from "Needs your attention". */
export type DealerPanelKey = 'offline' | 'unused' | 'disabled';

/** Restart progress of an offline host. */
export type DealerRestartState = 'restarting' | 'failed';

/** An offline host as the cards and panel show it. */
export interface DealerOfflineRow {
    /** Row key. */
    key: string;
    /** Host location id. */
    hostLocationId: string;
    /** Title line. */
    title: string;
    /** Status line. */
    status: string;
    /** Whether a restart is running. */
    isRestarting: boolean;
    /** Whether the last restart failed. */
    hasFailed: boolean;
    /** Restart button label. */
    actionLabel: string;
}

/** One row of an attention panel. */
export interface DealerPanelRow {
    /** Row key. */
    key: string;
    /** Record id sent with the action. */
    id: string;
    /** Title line. */
    title: string;
    /** Status line. */
    description: string;
    /** Status colour. */
    tone: 'danger' | 'warning' | 'muted';
    /** Button label. */
    actionLabel: string;
    /** Whether the button is disabled. */
    isBusy: boolean;
    /** Whether to offer a support request. */
    needsSupport: boolean;
}

/** Content of the open attention panel. */
export interface DealerPanel {
    /** Which panel is open. */
    key: DealerPanelKey;
    /** Heading. */
    title: string;
    /** Intro line. */
    description: string;
    /** Rows with their actions. */
    rows: DealerPanelRow[];
    /** Line under the rows; empty when there is none. */
    footnote: string;
    /** Label of the link to the full page. */
    linkLabel: string;
    /** Page the link opens. */
    route: string;
}

/** An insight card linking to another page. */
export interface DealerInsightCard {
    /** Card title. */
    title: string;
    /** Sprite icon id. */
    icon: string;
    /** One-line signal. */
    headline: string;
    /** Page the card opens; null when the page does not exist yet. */
    route: string | null;
    /** Two figures. */
    metrics: DealerInsightMetric[];
}

/** One figure on an insight card. */
export interface DealerInsightMetric {
    /** Value. */
    value: string;
    /** Caption. */
    label: string;
    /** Value colour. */
    tone: 'default' | 'success' | 'warning' | 'danger';
}

/** Ad plays periods. */
export type DealerAdPeriod = 'week' | 'last-week' | 'month' | 'last-30' | 'custom';

/** First and last day of a period. */
export interface DealerDateRange {
    /** First day. */
    start: Date;
    /** Last day. */
    end: Date;
}

/** One bar of the Ad plays chart. */
export interface DealerAdBar {
    /** Advertiser id. */
    id: string;
    /** Business name. */
    name: string;
    /** Bar width as a CSS percentage. */
    width: string;
    /** Formatted plays. */
    value: string;
    /** Formatted change. */
    change: string;
    /** Whether plays fell. */
    isDown: boolean;
    /** Hover text. */
    tooltip: string;
}

/** The Ad plays chart. */
export interface DealerAdChart {
    /** Bars shown. */
    bars: DealerAdBar[];
    /** Axis ticks. */
    ticks: DealerAxisTick[];
    /** Line under the axis. */
    footnote: string;
    /** Summary of the advertisers not shown. */
    summary: string;
    /** Change of the advertisers not shown; empty when not applicable. */
    summaryChange: string;
    /** Whether that change is a fall. */
    isSummaryDown: boolean;
}

/** A number on a chart axis. */
export interface DealerAxisTick {
    /** CSS left offset. */
    offset: string;
    /** Label. */
    label: string;
}

/** One arc and legend tile of the license gauge. */
export interface DealerLicenseSlice {
    /** State key, used for colour. */
    key: 'online' | 'offline' | 'pending';
    /** Tile label. */
    label: string;
    /** Licenses in this state. */
    value: number;
    /** SVG path; empty when the value is zero. */
    path: string;
}
