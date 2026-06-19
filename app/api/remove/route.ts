import { NextRequest } from "next/server";
import { createEditor } from "@/lib/editor";
import { checkAuth } from "@/lib/auth";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BYTES = 20 * 1024 * 1024; // 20MB
const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

function err(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

export async function POST(req: NextRequest) {
  if (!checkAuth(req)) return err("Unauthorized", 401);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return err("Invalid form data", 400);
  }

  const file = form.get("image");
  const memo = typeof form.get("memo") === "string" ? (form.get("memo") as string) : "";

  if (!(file instanceof File)) return err("No image provided", 400);
  if (!ALLOWED_TYPES.has(file.type)) return err("Unsupported file type", 415);
  if (file.size > MAX_BYTES) return err("File too large (max 20MB)", 413);

  const input = Buffer.from(await file.arrayBuffer());
  const maskFile = form.get("mask");
  const mask = maskFile instanceof File ? Buffer.from(await maskFile.arrayBuffer()) : undefined;

  try {
    const editor = createEditor();
    const result = await editor.edit(input, file.type, memo, mask);
    return new Response(new Uint8Array(result.data), {
      headers: { "Content-Type": result.mimeType, "Cache-Control": "no-store" },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Edit failed";
    return err(message, 500);
  }
}
