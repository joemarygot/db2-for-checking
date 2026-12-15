/** Kind of a sample content shown in a demo screen preview. */
export type DemoScreenContentType = 'image' | 'video' | 'widget';

/** One sample content of a demo screen zone. */
export interface ApiDemoScreenContent {
    /** File or widget name. */
    name: string;
    /** Kind of content. */
    type: DemoScreenContentType;
    /** Picture shown for the content. */
    thumbnailUrl: string;
}

/** One zone of a demo screen with the sample content it plays. */
export interface ApiDemoScreenZone {
    /** Zone name, such as Main or Ticker. */
    name: string;
    /** Left edge on a 1920 by 1080 canvas. */
    xPos: number;
    /** Top edge on a 1920 by 1080 canvas. */
    yPos: number;
    /** Width on a 1920 by 1080 canvas. */
    width: number;
    /** Height on a 1920 by 1080 canvas. */
    height: number;
    /** Stacking order; the lowest is drawn at the back. */
    order: number;
    /** Fill colour of the zone in the preview. */
    background: string;
    /** Sample content played in the zone. */
    contents: ApiDemoScreenContent[];
}

/** A ready-made screen a license can use until a real screen and playlist are assigned. */
export interface ApiDemoScreen {
    /** Demo screen id. */
    demoScreenId: string;
    /** Display name. */
    name: string;
    /** One line saying what the demo screen is for. */
    description: string;
    /** Picture shown on the demo screen tile. */
    thumbnailUrl: string;
    /** Name of the template the demo screen is laid out with. */
    templateName: string;
    /** Zones of the template, each with its sample content. */
    zones: ApiDemoScreenZone[];
}

/** Request body for giving a license a demo screen. */
export interface AssignDemoScreenDto {
    /** Id of the demo screen to use. */
    demoScreenId: string;
}
