import { GoogleGenAI } from "@google/genai";
import sharp from "sharp";
import type { ImageEditor, EditedImage } from "./types";

const CORNER_RATIO = 0.12;

const RETOUCH_PROMPT =
  "The semi-transparent red area in this image marks a small blemish or artifact. " +
  "Please retouch exactly that highlighted area: reconstruct the background naturally " +
  "so it blends seamlessly with the surroundings. " +
  "Do not change anything outside the red-highlighted zone — keep every other part " +
  "of the image pixel-perfect.";

export class GeminiEditor implements ImageEditor {
  private ai: GoogleGenAI;
  private model: string;

  constructor(apiKey: string, model = "gemini-2.5-flash-preview-05-20") {
    this.ai = new GoogleGenAI({ apiKey });
    this.model = model;
  }

  async edit(image: Buffer, mimeType: string, memo: string, mask?: Buffer): Promise<EditedImage> {
    const { width, height } = await sharp(image).metadata();
    if (!width || !height) throw new Error("Could not read image dimensions");

    let annotated: Buffer;

    if (mask) {
      // User drew the mask — composite it directly onto the image
      annotated = await sharp(image)
        .composite([{ input: mask }])
        .png()
        .toBuffer();
    } else {
      // Auto-generate red overlay on the bottom-right corner
      const mw = Math.round(width * CORNER_RATIO);
      const mh = Math.round(height * CORNER_RATIO);
      const overlay = Buffer.alloc(mw * mh * 4);
      for (let i = 0; i < mw * mh; i++) {
        overlay[i * 4]     = 220;
        overlay[i * 4 + 1] = 30;
        overlay[i * 4 + 2] = 30;
        overlay[i * 4 + 3] = 120;
      }
      annotated = await sharp(image)
        .composite([{
          input: overlay,
          raw: { width: mw, height: mh, channels: 4 },
          left: width - mw,
          top: height - mh,
        }])
        .png()
        .toBuffer();
    }

    const prompt = memo?.trim()
      ? `${RETOUCH_PROMPT}\n\nAdditional note from user: ${memo.trim()}`
      : RETOUCH_PROMPT;

    const response = await this.ai.models.generateContent({
      model: this.model,
      contents: [
        { text: prompt },
        { inlineData: { mimeType: "image/png", data: annotated.toString("base64") } },
      ],
    });

    const parts = response.candidates?.[0]?.content?.parts ?? [];
    for (const part of parts) {
      if (part.inlineData?.data) {
        return {
          data: Buffer.from(part.inlineData.data, "base64"),
          mimeType: part.inlineData.mimeType ?? "image/png",
        };
      }
    }

    throw new Error(
      "The model returned no image" + (response.text ? `: ${response.text}` : ".")
    );
  }
}
