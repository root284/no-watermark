import { GoogleGenAI } from "@google/genai";
import type { ImageEditor, EditedImage } from "./types";
import { buildPrompt } from "../prompt";

/**
 * Watermark removal via Gemini 2.5 Flash Image (nano-banana).
 * Sends the prompt + source image in one call and returns the edited image.
 */
export class GeminiEditor implements ImageEditor {
  private ai: GoogleGenAI;
  private model: string;

  constructor(apiKey: string, model = "gemini-2.5-flash-image") {
    this.ai = new GoogleGenAI({ apiKey });
    this.model = model;
  }

  async edit(image: Buffer, mimeType: string, memo: string): Promise<EditedImage> {
    const response = await this.ai.models.generateContent({
      model: this.model,
      contents: [
        { text: buildPrompt(memo) },
        { inlineData: { mimeType, data: image.toString("base64") } },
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

    // No image came back — surface any text the model returned (e.g. a refusal).
    throw new Error(
      "The model returned no image" + (response.text ? `: ${response.text}` : ".")
    );
  }
}
