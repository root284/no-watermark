import { describe, it, expect } from "vitest";
import { buildPrompt } from "./prompt";

describe("buildPrompt", () => {
  it("returns the base instruction when no memo is given", () => {
    expect(buildPrompt()).not.toContain("Additional instructions");
    expect(buildPrompt("")).not.toContain("Additional instructions");
  });

  it("ignores a whitespace-only memo", () => {
    expect(buildPrompt("   \n  ")).not.toContain("Additional instructions");
  });

  it("appends a non-empty memo", () => {
    const out = buildPrompt("오른쪽 아래 로고만 지워줘");
    expect(out).toContain("Additional instructions");
    expect(out).toContain("오른쪽 아래 로고만 지워줘");
  });
});
