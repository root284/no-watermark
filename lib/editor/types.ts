export interface EditedImage {
  data: Buffer;
  mimeType: string;
}

/**
 * A backend that removes watermarks from a single image.
 * Implementations are swappable via the EDITOR_BACKEND env var.
 */
export interface ImageEditor {
  edit(image: Buffer, mimeType: string, memo: string, mask?: Buffer): Promise<EditedImage>;
}
