/** Angular Imports */
import {
    ChangeDetectionStrategy,
    Component,
    OnDestroy,
    output,
    signal,
    viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Logger } from '@shared/utils/logger.util';

/** Third Party Imports */
import { Button, Modal } from '@ntv360/component-pantry';

/** Local Imports */
import { BLOCKED_KEYWORDS_PATTERN } from '@shared/constants/blocked-keywords.constants';
import { SVG_ICONS } from '@shared/constants/svg-icons.constants';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/**
 * AI Image Generation modal component
 *
 * @remarks
 * Uses Google Gemini API to generate images from text prompts
 */
@Component({
    selector: 'app-ai-image-modal',
    imports: [ModalCloseComponent, FormsModule, Button, Modal],
    templateUrl: './ai-image-modal.component.html',
    styleUrl: './ai-image-modal.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AiImageModalComponent implements OnDestroy {
    /** Button looks shared by the modal footers. */
    public modalButtons = MODAL_BUTTONS;

    /**
     * Event emitted when modal is closed
     */
    public closed = output();

    /**
     * Event emitted when an image is generated and selected
     */
    public imageGenerated = output<{ url: string; filename: string }>();

    /**
     * Reference to the ntv-modal component via template reference variable
     */
    private readonly modalRef = viewChild<Modal>('modalRef');

    /** Path to the SVG sprite file. */
    public readonly spritePath = 'assets/icons/icons-sprite.svg';

    /** Sprite symbol lookup. */
    public readonly icons = SVG_ICONS;

    /**
     * Modal visibility state
     */
    public isVisible = signal(false);

    /**
     * Image prompt text
     */
    public prompt = signal('');

    /**
     * Maximum prompt length
     */
    public readonly maxPromptLength = 500;

    /**
     * Whether image generation is in progress
     */
    public isGenerating = signal(false);

    /**
     * Generated image URLs (Blob URLs)
     */
    public generatedImages = signal<string[]>([]);

    /**
     * Index of selected image (-1 if none selected)
     */
    public selectedImageIndex = signal(-1);

    /**
     * Error message to display
     */
    public errorMessage = signal('');

    /**
     * Maximum retry attempts for failed image generation
     */
    private readonly MAX_RETRIES = 2;

    /**
     * @public
     * @definition Opens the AI image generation modal
     * @description Opens the AI image generation modal
     * @returns void
     */
    public open(): void {
        this.reset();
        this.isVisible.set(true);
        setTimeout(() => {
            if (this.modalRef()) this.modalRef()?.open();
        }, 0);
    }

    /**
     * @public
     * @definition Closes the modal
     * @description Closes the modal
     * @returns void
     */
    public closeModal(): void {
        if (this.isGenerating()) {
            return; // Prevent closing during generation
        }
        this.isVisible.set(false);
        this.reset();
        this.closed.emit();
    }

    /**
     * @private
     * @definition Resets the component state
     * @description Resets the component state
     * @returns void
     */
    private reset(): void {
        // Only revoke URLs that were NOT selected
        const selectedUrl =
            this.selectedImageIndex() > -1
                ? this.generatedImages()[this.selectedImageIndex()]
                : null;

        this.generatedImages().forEach((url) => {
            // Should usually revoke all, but if we selected one, we need to keep it alive
            // The parent component or eventually the browser session will handle it
            // Ideally we clone the blob or the parent handles the blob.
            // For now, let's just NOT revoke if it's the selected one.
            if (url !== selectedUrl) {
                URL.revokeObjectURL(url);
            }
        });
        this.generatedImages.set([]);
        this.prompt.set('');
        this.selectedImageIndex.set(-1);
        this.errorMessage.set('');
        this.isGenerating.set(false);
    }

    /**
     * @public
     * @definition Generates 4 images using Gemini API
     * @description Generates 4 images using Gemini API
     * @returns Promise<void>
     */
    public async generateImages(): Promise<void> {
        const promptText = this.prompt().trim();

        if (!promptText) {
            this.errorMessage.set('Please enter a prompt to generate images.');
            return;
        }

        if (promptText.length > this.maxPromptLength) {
            this.errorMessage.set(
                `Prompt is too long. Maximum ${this.maxPromptLength} characters.`,
            );
            return;
        }

        this.isGenerating.set(true);
        this.errorMessage.set('');
        this.generatedImages.set([]);
        this.selectedImageIndex.set(-1);

        // Check for blocked content
        if (this.containsBlockedContent(promptText)) {
            this.errorMessage.set(
                'Your prompt contains inappropriate content. Please modify your prompt and try again.',
            );
            this.isGenerating.set(false);
            return;
        }

        if (await this.isFlaggedByModeration(promptText)) {
            this.errorMessage.set(
                'Your prompt contains inappropriate content. Please modify your prompt and try again.',
            );
            this.isGenerating.set(false);
            return;
        }

        // Enhance prompt with aspect ratio and style instructions
        const enhancedPrompt = this.enhancePrompt(promptText);
        try {
            // Call BFF proxy so GEMINI_API_KEY stays server-side (.env)
            const apiUrl = `/api/ai/imagen`;

            // Generate 4 images by making 4 separate API calls with retry logic
            const imagePromises = Array.from({ length: 4 }, async (_, index) => {
                return this.generateSingleImageWithRetry(apiUrl, enhancedPrompt, index);
            });

            const results = await Promise.all(imagePromises);
            const validImages = results.filter((url): url is string => url !== null);

            if (validImages.length === 0) {
                // A specific reason (429 limit, content policy) may already be set by one of
                // the attempts above — only fall back to the generic message when none of them
                // classified the failure, instead of unconditionally overwriting it.
                if (!this.errorMessage()) {
                    this.errorMessage.set(
                        'Failed to generate images. Please try again or modify your prompt.',
                    );
                }
            } else {
                this.generatedImages.set(validImages);
            }
        } catch (error: unknown) {
            const message =
                error instanceof Error
                    ? error.message
                    : 'Failed to generate images. Please try again.';
            this.errorMessage.set(message);
        } finally {
            this.isGenerating.set(false);
        }
    }

    /**
     * @public
     * @definition Selects an image and emits it to parent
     * @description Selects an image and emits it to parent
     * @param index - Index of the image to select
     * @returns void
     */
    public selectImage(index: number): void {
        if (index < 0 || index >= this.generatedImages().length) {
            return;
        }

        this.selectedImageIndex.set(index);
        const imageUrl = this.generatedImages()[index];

        // Emit the selected image
        this.imageGenerated.emit({
            url: imageUrl,
            filename: `ai-generated-${Date.now()}.png`,
        });

        // Close modal after selection
        setTimeout(() => {
            this.closeModal();
        }, 300);
    }

    /**
     * @private
     * @definition Converts base64 string to Blob
     * @description Converts base64 string to Blob
     * @param base64 - Base64 encoded string
     * @param contentType - MIME type of the blob
     * @returns Blob object
     */
    private base64ToBlob(base64: string, contentType: string): Blob {
        const byteCharacters = atob(base64);
        const byteArrays: BlobPart[] = [];

        for (let offset = 0; offset < byteCharacters.length; offset += 512) {
            const slice = byteCharacters.slice(offset, offset + 512);
            const byteNumbers = new Array(slice.length);

            for (let i = 0; i < slice.length; i++) {
                byteNumbers[i] = slice.charCodeAt(i);
            }

            const byteArray = new Uint8Array(byteNumbers);
            byteArrays.push(byteArray);
        }

        return new Blob(byteArrays, { type: contentType });
    }

    /**
     * @private
     * @definition Checks if prompt contains blocked/inappropriate content
     * @description Checks if prompt contains blocked/inappropriate content
     * @param prompt - The user's prompt
     * @returns boolean - true if blocked content is found
     */
    private containsBlockedContent(prompt: string): boolean {
        return BLOCKED_KEYWORDS_PATTERN.test(prompt);
    }

    /**
     * @private
     * @definition Screens a prompt through OpenAI's Moderation endpoint
     * @description Catches English harassment/violence/sexual/self-harm phrasing the static
     * keyword list misses (e.g. "fuck you" vs a bare swear word). Not a replacement for
     * {@link containsBlockedContent} — it has no signal for non-English profanity or for a
     * prompt naming a real person, so both checks stay in place.
     * @remarks Fails open: if the moderation call itself errors (missing key, network issue),
     * generation proceeds rather than blocking the whole feature on an unrelated outage — the
     * keyword list and Gemini's own `finishReason` check (in {@link generateSingleImageWithRetry})
     * still apply regardless.
     * @param prompt - The user's prompt.
     * @returns Promise<boolean> - true if OpenAI's moderation flagged the prompt.
     */
    private async isFlaggedByModeration(prompt: string): Promise<boolean> {
        try {
            const response = await fetch('/api/ai/moderate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ input: prompt }),
            });

            if (!response.ok) {
                Logger.warn('[AiImageModal] Moderation check unavailable:', `${response.status}`);
                return false;
            }

            const data = await response.json();
            return !!data.results?.[0]?.flagged;
        } catch (error) {
            Logger.warn('[AiImageModal] Moderation check failed:', error as string);
            return false;
        }
    }

    /**
     * @private
     * @definition Enhances the prompt with aspect ratio and style instructions
     * @description Enhances the prompt with aspect ratio and style instructions
     * @param prompt - The user's original prompt
     * @returns string - Enhanced prompt
     */
    private enhancePrompt(prompt: string): string {
        // Add 16:9 aspect ratio instruction and safe content guidelines
        return `Generate a high-quality thumbnail image in 16:9 aspect ratio (1280x720 pixels, widescreen format). 
The image should be suitable for video thumbnails with clear, visible text if any text is included. 
Content: ${prompt}. 
Style: Professional, high-resolution, vibrant colors, suitable for all audiences.`;
    }

    /**
     * @private
     * @description Generates a single image with retry logic using Gemini's API
     * @param apiUrl - The API endpoint URL (e.g. .../models/gemini-2.5-flash-image:generateContent?key=...)
     * @param prompt - The enhanced prompt
     * @param _index - The image index (0-3)
     * @returns Promise<string | null> - Blob URL or null if failed
     */
    private async generateSingleImageWithRetry(
        apiUrl: string,
        prompt: string,
        _index: number,
    ): Promise<string | null> {
        for (let attempt = 0; attempt <= this.MAX_RETRIES; attempt++) {
            try {
                if (attempt > 0) {
                    // Add delay between retries
                    await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
                }

                const response = await fetch(apiUrl, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        contents: [
                            {
                                parts: [{ text: prompt }],
                            },
                        ],
                        generationConfig: {
                            responseModalities: ['TEXT', 'IMAGE'],
                        },
                    }),
                });

                if (!response.ok) {
                    const errorText = await response.text();
                    Logger.error('[AiImageModal] API Error:', errorText);

                    // Check if it's a content policy violation
                    if (
                        errorText.includes('SAFETY') ||
                        errorText.includes('blocked') ||
                        errorText.includes('safety')
                    ) {
                        this.errorMessage.set(
                            'The image could not be generated due to content policy. Please modify your prompt.',
                        );
                        return null;
                    }

                    // Rate limit / quota exceeded — not something the user can fix by retrying,
                    // so surface it directly instead of falling through to the generic failure
                    // message after burning the remaining retry attempts.
                    if (response.status === 429) {
                        this.errorMessage.set(
                            'The image generation limit has been reached. Please contact your administrator.',
                        );
                        return null;
                    }

                    throw new Error(`API Error: ${response.status}`);
                }

                const data = await response.json();

                // A 200 response can still be a safety refusal — Gemini reports it via
                // `promptFeedback.blockReason` (whole prompt rejected) or a non-`STOP`
                // `finishReason` on the candidate (e.g. SAFETY, IMAGE_SAFETY, PROHIBITED_CONTENT).
                // Check this before touching `inlineData`, since a flagged candidate can still
                // carry image bytes that shouldn't be rendered.
                const blockReason = data.promptFeedback?.blockReason;
                const finishReason = data.candidates?.[0]?.finishReason;
                if (blockReason || (finishReason && finishReason !== 'STOP')) {
                    this.errorMessage.set(
                        'The image could not be generated due to content policy. Please modify your prompt.',
                    );
                    return null;
                }

                // Extract base64 image data from Gemini candidates structure
                if (data.candidates?.[0]?.content?.parts) {
                    for (const part of data.candidates[0].content.parts) {
                        if (part.inlineData?.data) {
                            const imageData = part.inlineData.data;
                            const mimeType = part.inlineData.mimeType || 'image/png';

                            // Convert base64 to Blob URL
                            const blob = this.base64ToBlob(imageData, mimeType);
                            return URL.createObjectURL(blob);
                        }
                    }
                }
            } catch (error) {
                if (attempt === this.MAX_RETRIES) {
                    Logger.error('[AiImageModal] Retries exhausted:', error as string);
                    return null;
                }
            }
        }
        return null;
    }

    /**
     * @public
     * @definition Checks if generate button should be disabled
     * @description Checks if generate button should be disabled
     * @returns boolean
     */
    public canGenerate(): boolean {
        return (
            this.prompt().trim().length > 0 &&
            this.prompt().length <= this.maxPromptLength &&
            !this.isGenerating()
        );
    }

    /**
     * @public
     * @definition Cleanup on component destroy - revokes all blob URLs
     * @description Cleanup on component destroy - revokes all blob URLs
     * @returns void
     */
    public ngOnDestroy(): void {
        // Clean up all blob URLs
        this.generatedImages().forEach((url) => {
            URL.revokeObjectURL(url);
        });
    }
}
