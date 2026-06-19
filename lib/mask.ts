import sharp from "sharp";

/**
 * Gemini watermark is always a small ✦ symbol in the bottom-right corner.
 * We cover roughly the last 9% of width/height with a white mask region,
 * which tells the inpainting model to fill only that area.
 * Black = keep, White = fill.
 */
export async function buildGeminiMask(imageBuffer: Buffer): Promise<Buffer> {
  const { width, height } = await sharp(imageBuffer).metadata();
  if (!width || !height) throw new Error("Could not read image dimensions");

  const mw = Math.round(width * 0.09);
  const mh = Math.round(height * 0.09);

  // Build the mask as raw 1-channel pixels: all black, white in the bottom-right corner.
  const pixels = Buffer.alloc(width * height, 0);
  for (let y = height - mh; y < height; y++) {
    for (let x = width - mw; x < width; x++) {
      pixels[y * width + x] = 255;
    }
  }

  return sharp(pixels, { raw: { width, height, channels: 1 } })
    .png()
    .toBuffer();
}
