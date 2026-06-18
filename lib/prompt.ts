const BASE_INSTRUCTION =
  "Remove all watermarks, logos, and overlaid text from this image. " +
  "Cleanly reconstruct the underlying background so the result looks natural, " +
  "with no leftover smudges or artifacts. Keep every other part of the image " +
  "unchanged — same composition, colors, and subject.";

/**
 * Combine the fixed watermark-removal instruction with the user's optional memo.
 * An empty or whitespace-only memo is ignored.
 */
export function buildPrompt(memo?: string): string {
  const note = (memo ?? "").trim();
  if (!note) return BASE_INSTRUCTION;
  return `${BASE_INSTRUCTION}\n\nAdditional instructions from the user: ${note}`;
}
