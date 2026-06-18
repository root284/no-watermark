import type { ImageEditor } from "./types";
import { GeminiEditor } from "./gemini";
import { FalEditor } from "./fal";

type Env = Record<string, string | undefined>;

/**
 * Build the configured image editor. Selection is driven by EDITOR_BACKEND
 * (default "gemini"). Throws a clear error if the required key is missing.
 */
export function createEditor(env: Env = process.env): ImageEditor {
  const backend = (env.EDITOR_BACKEND ?? "gemini").toLowerCase();

  switch (backend) {
    case "gemini": {
      const key = env.GOOGLE_API_KEY;
      if (!key) throw new Error("GOOGLE_API_KEY is not set");
      return new GeminiEditor(key, env.GEMINI_MODEL ?? "gemini-2.5-flash-image");
    }
    case "fal": {
      const key = env.FAL_KEY;
      if (!key) throw new Error("FAL_KEY is not set");
      return new FalEditor(key);
    }
    default:
      throw new Error(`Unknown EDITOR_BACKEND: ${backend}`);
  }
}
