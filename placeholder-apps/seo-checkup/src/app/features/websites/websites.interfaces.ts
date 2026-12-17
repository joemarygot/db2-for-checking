/** Framework a website is built with. */
export type UIFramework = 'astro' | 'next' | 'wordpress';

/** One audited website. */
export interface UIWebsite {
    /** Website id. */
    id: string;
    /** Business name. */
    name: string;
    /** Address without the protocol. */
    url: string;
    /** Framework the site is built with. */
    framework: UIFramework;
    /** Whether the site is not live yet. */
    isPreLaunch: boolean;
    /** Number of addresses found on the site. */
    urlCount: number;
    /** Overall score out of 100, or null when not audited. */
    overall: number | null;
    /** Score for search engines. */
    search: number;
    /** Score for answer engines. */
    answers: number;
    /** Score for mentions by AI assistants. */
    aiMentions: number;
    /** Score for local trust signals. */
    trust: number;
    /** AI cost of the last audit in US dollars. */
    aiSpend: number;
    /** Date of the last audit, e.g. "Dec 14". */
    lastAudit: string;
    /** Pages scored in the last audit. */
    pages: number;
}

/** Colour band of a score. */
export type UIScoreBand = 'good' | 'fair' | 'poor';

/** One step of the "How this works" card. */
export interface UIStep {
    /** Step heading. */
    title: string;
    /** Step text. */
    text: string;
}

/** One summary tile above the table. */
export interface UISummaryTile {
    /** Tile heading. */
    label: string;
    /** Big value. */
    value: string;
    /** Text under the value. */
    note: string;
}
