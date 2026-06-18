import type { ImageEditor, EditedImage } from "./types";

/**
 * Placeholder for a fal-based backend (e.g. Flux Kontext / Seedream).
 * The seam exists so EDITOR_BACKEND=fal can be wired up later without
 * touching the API route or the rest of the app. Implement edit() with the
 * @fal-ai/client SDK when needed.
 */
export class FalEditor implements ImageEditor {
  constructor(_apiKey: string) {
    throw new Error(
      "FalEditor is not implemented yet. Use EDITOR_BACKEND=gemini for now."
    );
  }

  async edit(): Promise<EditedImage> {
    throw new Error("FalEditor is not implemented yet.");
  }
}
