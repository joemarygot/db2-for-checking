/** Third Party Imports */
import { UploadFile } from '@ntv360/component-pantry';

/** Local Imports */
import { ProcessedUpload } from '../filestack/filestack.service';
import { ChannelApiContent } from './channel-library.interfaces';

/** Where the Channel Library uploader is: closed, open as a modal, or minimized to the corner card */
export type ChannelLibraryUploaderView = 'none' | 'modal' | 'dock';

/** Step of the current upload session, each with its own corner card message */
export type ChannelLibraryUploadPhase =
    'empty' | 'selected' | 'uploading' | 'saving' | 'done' | 'partial' | 'failed' | 'cancelled';

/** Colour and icon family of the corner card */
export type ChannelLibraryUploadCardTone = 'idle' | 'busy' | 'ok' | 'warn' | 'err';

/** Button shown under the corner card's message */
export type ChannelLibraryUploadCardAction = 'cancel' | 'retry';

/** What the corner card shows for the current step */
export interface ChannelLibraryUploadCard {
    /** Current step */
    phase: ChannelLibraryUploadPhase;
    /** Colour and icon family */
    tone: ChannelLibraryUploadCardTone;
    /** Bold first line */
    title: string;
    /** Second line */
    detail: string;
    /** Batch progress 0–100, while uploading */
    percent: number | null;
    /** Whether progress can't be measured (saving), so the bar animates instead */
    isIndeterminate: boolean;
    /** Button under the message, if any */
    action: ChannelLibraryUploadCardAction | null;
    /** Whether the expand button reopens the uploader */
    canRestore: boolean;
}

/** Files that finished before an upload was cancelled */
export interface ChannelLibraryCancelledUpload {
    /** Files that reached the library and stay there */
    kept: number;
    /** Files in the batch */
    total: number;
}

/** Per-file callbacks an uploader modal uses to mirror a transfer it handed off */
export interface UploadTransferListener {
    /** Upload percentage for a file, 0–100 */
    onProgress: (fileId: string, percent: number) => void;
    /** The file's content record is saved, at the given URL */
    onSaved: (fileId: string, url: string) => void;
    /** The file failed to upload or save */
    onError: (fileId: string, error: string) => void;
}

/** Runs the transfer for an uploader modal's files and returns a cancel for that batch */
export type UploadTransferHandler = (
    files: UploadFile[],
    listener: UploadTransferListener,
) => () => void;

/** A file uploading in the background behind a placeholder tile in the gallery */
export interface ChannelLibraryBackgroundUpload {
    /** The file picked in the uploader, carrying its local blob */
    file: UploadFile;
    /** Local blob preview shown on an image's tile while it uploads */
    previewUrl?: string;
    /** Aborts this file's own in-flight transfer (set on single-file retries) */
    cancel?: () => void;
    /** Set once Filestack has the file, so a retry after a failed save skips re-uploading */
    uploaded?: { url: string; media: ProcessedUpload };
    /** The uploader modal mirroring this file, while it was started from one */
    listener?: UploadTransferListener;
}

/** A background upload whose content record was just created */
export interface ChannelLibrarySavedUpload {
    /** The created content record */
    content: ChannelApiContent;
    /** Filestack processing result for the file */
    media: ProcessedUpload;
}
