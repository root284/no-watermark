import sharp from "sharp";
import type { ImageEditor, EditedImage } from "./types";

const CORNER_RATIO = 0.10;
const SAMPLE_OFFSET = 30; // sample this many pixels OUTSIDE the fill boundary

/**
 * Removes the Gemini ✦ watermark from the bottom-right corner.
 * Samples background color from a strip well outside the fill area to avoid
 * picking up any content (rings, glows) that bleeds into the boundary zone.
 * Simple solid fill — no gradient, no feathering, no artifacts.
 */
export class FalEditor implements ImageEditor {
  constructor(_apiKey: string) {}

  async edit(image: Buffer, _mimeType: string, _memo: string, _mask?: Buffer): Promise<EditedImage> {
    const { width, height, channels } = await sharp(image).metadata();
    if (!width || !height) throw new Error("Could not read image dimensions");

    const ch = (channels ?? 3) as 1 | 2 | 3 | 4;
    const mw = Math.round(width * CORNER_RATIO);
    const mh = Math.round(height * CORNER_RATIO);

    // Sample a strip ABOVE the fill region (well outside, avoids glow/ring bleed)
    const topY = Math.max(0, height - mh - SAMPLE_OFFSET);
    const topH = Math.min(SAMPLE_OFFSET, height - mh);
    const topStrip = await sharp(image)
      .extract({ left: width - mw, top: topY, width: mw, height: topH })
      .raw()
      .toBuffer();

    // Sample a strip LEFT of the fill region
    const leftX = Math.max(0, width - mw - SAMPLE_OFFSET);
    const leftW = Math.min(SAMPLE_OFFSET, width - mw);
    const leftStrip = await sharp(image)
      .extract({ left: leftX, top: height - mh, width: leftW, height: mh })
      .raw()
      .toBuffer();

    // Average all sampled pixels for a single fill color
    let r = 0, g = 0, b = 0, a = 0;
    const topCount = mw * topH;
    for (let i = 0; i < topCount; i++) {
      r += topStrip[i * ch];
      g += topStrip[i * ch + 1];
      b += topStrip[i * ch + 2];
      a += ch === 4 ? topStrip[i * ch + 3] : 255;
    }
    const leftCount = leftW * mh;
    for (let i = 0; i < leftCount; i++) {
      r += leftStrip[i * ch];
      g += leftStrip[i * ch + 1];
      b += leftStrip[i * ch + 2];
      a += ch === 4 ? leftStrip[i * ch + 3] : 255;
    }
    const total = topCount + leftCount;
    r = Math.round(r / total);
    g = Math.round(g / total);
    b = Math.round(b / total);
    a = Math.round(a / total);

    // Solid fill patch
    const fill = Buffer.alloc(mw * mh * ch);
    for (let i = 0; i < mw * mh; i++) {
      fill[i * ch]     = r;
      fill[i * ch + 1] = g;
      fill[i * ch + 2] = b;
      if (ch === 4) fill[i * ch + 3] = a;
    }

    const result = await sharp(image)
      .composite([{
        input: fill,
        raw: { width: mw, height: mh, channels: ch },
        left: width - mw,
        top: height - mh,
      }])
      .png()
      .toBuffer();

    return { data: result, mimeType: "image/png" };
  }
}
