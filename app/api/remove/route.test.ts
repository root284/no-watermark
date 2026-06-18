import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the editor so the route never makes a real API call.
const editMock = vi.fn();
vi.mock("@/lib/editor", () => ({
  createEditor: () => ({ edit: editMock }),
}));

import { POST } from "./route";

function makeRequest(form: FormData) {
  return new Request("http://localhost/api/remove", { method: "POST", body: form });
}

function imageFile(type: string, bytes = 10): File {
  return new File([new Uint8Array(bytes)], "test.png", { type });
}

beforeEach(() => {
  editMock.mockReset();
});

describe("POST /api/remove", () => {
  it("400 when no image is provided", async () => {
    const res = await POST(makeRequest(new FormData()) as never);
    expect(res.status).toBe(400);
  });

  it("415 for an unsupported file type", async () => {
    const form = new FormData();
    form.append("image", imageFile("application/pdf"));
    const res = await POST(makeRequest(form) as never);
    expect(res.status).toBe(415);
  });

  it("413 for a file over the size limit", async () => {
    const form = new FormData();
    form.append("image", imageFile("image/png", 21 * 1024 * 1024));
    const res = await POST(makeRequest(form) as never);
    expect(res.status).toBe(413);
  });

  it("returns the edited image bytes on success", async () => {
    editMock.mockResolvedValue({ data: Buffer.from([1, 2, 3]), mimeType: "image/png" });
    const form = new FormData();
    form.append("image", imageFile("image/png"));
    form.append("memo", "hello");
    const res = await POST(makeRequest(form) as never);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/png");
    expect(editMock).toHaveBeenCalledOnce();
  });
});
