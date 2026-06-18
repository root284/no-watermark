import { describe, it, expect } from "vitest";
import { createEditor } from "./index";
import { GeminiEditor } from "./gemini";

describe("createEditor", () => {
  it("defaults to Gemini and requires a key", () => {
    expect(() => createEditor({})).toThrow(/GOOGLE_API_KEY/);
  });

  it("builds a GeminiEditor when the key is present", () => {
    const editor = createEditor({ GOOGLE_API_KEY: "test-key" });
    expect(editor).toBeInstanceOf(GeminiEditor);
  });

  it("requires FAL_KEY when backend is fal", () => {
    expect(() => createEditor({ EDITOR_BACKEND: "fal" })).toThrow(/FAL_KEY/);
  });

  it("rejects an unknown backend", () => {
    expect(() => createEditor({ EDITOR_BACKEND: "nope" })).toThrow(/Unknown EDITOR_BACKEND/);
  });
});
