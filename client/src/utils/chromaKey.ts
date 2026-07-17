export interface ChromaKeyOptions {
  keyColor: string;
  threshold: number;
  softness: number;
  spill: number;
}

export const DEFAULT_CHROMA_OPTIONS: ChromaKeyOptions = {
  keyColor: '#00ff00',
  threshold: 40,
  softness: 18,
  spill: 40,
};

const hexToRgb = (hex: string) => {
  const clean = hex.replace('#', '');
  const bigint = parseInt(clean, 16);
  return {
    r: (bigint >> 16) & 255,
    g: (bigint >> 8) & 255,
    b: bigint & 255,
  };
};

/**
 * Decomposes a color into its "chroma" vector — R/G/B with the shared
 * brightness (the mean of the three channels) subtracted out. Two pixels
 * with the same hue but different lighting (e.g. a green screen's lit vs.
 * shadowed corners) end up with chroma vectors that point in nearly the
 * same direction, just different lengths — which is what lets keying
 * tolerate uneven lighting across a real backdrop.
 */
const chromaVector = (r: number, g: number, b: number) => {
  const avg = (r + g + b) / 3;
  return { x: r - avg, y: g - avg, z: b - avg };
};

const dot = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) =>
  a.x * b.x + a.y * b.y + a.z * b.z;

const magnitude = (a: { x: number; y: number; z: number }) => Math.sqrt(dot(a, a));

// Below this cosine similarity, a pixel's color doesn't lean toward the key
// hue at all (it's a different color family, just coincidentally muted/dark
// enough to land near the key in raw distance terms) — e.g. shadowed skin
// sitting close to a muted green backdrop color in absolute terms, despite
// looking nothing alike. Gating on direction first prevents that false match.
const MIN_HUE_ALIGNMENT = 0.35;

// Below this chroma magnitude, a color is close enough to neutral gray/black/white
// that it has no reliable "hue direction" — a near-zero vector's direction is
// dominated by compression noise, not actual color. Without this guard, both a
// near-neutral key color and near-neutral image pixels (deep shadows, blown
// highlights) produce unstable, effectively-random alignment scores, which shows
// up as chaotic speckled matching instead of a clean key.
const MIN_SATURATION = 12;

export interface ChromaKeyStats {
  totalPixels: number;
  matchedPixels: number;
  matchedRatio: number;
}

/**
 * Removes the key color from image data in place. A pixel is treated as
 * background only if its color both (a) leans toward the key's hue
 * direction, not just any nearby muted color, and (b) falls within the
 * threshold/softness distance of the key along that direction — giving
 * soft, anti-aliased edges instead of a hard cutout.
 */
export const applyChromaKey = (imageData: ImageData, options: ChromaKeyOptions): ChromaKeyStats => {
  const { r: kr, g: kg, b: kb } = hexToRgb(options.keyColor);
  const keyChroma = chromaVector(kr, kg, kb);
  const keyMagnitude = magnitude(keyChroma);
  const keyIsTooNeutral = keyMagnitude < MIN_SATURATION;
  const data = imageData.data;
  const threshold = options.threshold;
  const softness = Math.max(options.softness, 1);
  const spillAmount = options.spill / 100;
  let matchedPixels = 0;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    const pixelChroma = chromaVector(r, g, b);
    const pixelMagnitude = magnitude(pixelChroma);
    const alignment =
      !keyIsTooNeutral && pixelMagnitude >= MIN_SATURATION
        ? dot(pixelChroma, keyChroma) / (pixelMagnitude * keyMagnitude)
        : -1;

    let alpha = 1;
    if (alignment > MIN_HUE_ALIGNMENT) {
      const dx = pixelChroma.x - keyChroma.x;
      const dy = pixelChroma.y - keyChroma.y;
      const dz = pixelChroma.z - keyChroma.z;
      const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);

      if (distance < threshold) {
        alpha = 0;
      } else if (distance < threshold + softness) {
        alpha = (distance - threshold) / softness;
      }
    }

    if (alpha < 1) matchedPixels += 1;
    data[i + 3] = Math.round(alpha * data[i + 3]);

    if (alpha > 0 && alpha < 1 && spillAmount > 0) {
      const isGreenish = g > r && g > b;
      if (isGreenish) {
        const desaturate = spillAmount * (1 - alpha);
        const avg = (r + b) / 2;
        data[i + 1] = Math.round(g - (g - avg) * desaturate);
      }
    }
  }

  const totalPixels = data.length / 4;
  return { totalPixels, matchedPixels, matchedRatio: matchedPixels / totalPixels };
};

export interface BackgroundTemplate {
  id: string;
  name: string;
  colors: [string, string];
  preview: string;
}

export const BACKGROUND_TEMPLATES: BackgroundTemplate[] = [
  { id: 'studio-slate', name: 'Studio Slate', colors: ['#1e293b', '#334155'], preview: 'linear-gradient(135deg, #1e293b, #334155)' },
  { id: 'ocean-breeze', name: 'Ocean Breeze', colors: ['#0ea5e9', '#6366f1'], preview: 'linear-gradient(135deg, #0ea5e9, #6366f1)' },
  { id: 'sunset-glow', name: 'Sunset Glow', colors: ['#f97316', '#db2777'], preview: 'linear-gradient(135deg, #f97316, #db2777)' },
  { id: 'forest-mist', name: 'Forest Mist', colors: ['#14532d', '#4d7c0f'], preview: 'linear-gradient(135deg, #14532d, #4d7c0f)' },
  { id: 'midnight', name: 'Midnight', colors: ['#0f172a', '#4c1d95'], preview: 'linear-gradient(135deg, #0f172a, #4c1d95)' },
  { id: 'pearl', name: 'Pearl White', colors: ['#f8fafc', '#e2e8f0'], preview: 'linear-gradient(135deg, #f8fafc, #e2e8f0)' },
];

export type BackgroundFill =
  | { mode: 'transparent' }
  | { mode: 'color'; value: string }
  | { mode: 'image'; value: HTMLImageElement }
  | { mode: 'template'; value: string };

export const compositeBackground = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  fill: BackgroundFill
) => {
  if (fill.mode === 'transparent') return;

  if (fill.mode === 'color') {
    ctx.fillStyle = fill.value;
    ctx.fillRect(0, 0, width, height);
    return;
  }

  if (fill.mode === 'template') {
    const template = BACKGROUND_TEMPLATES.find((t) => t.id === fill.value) ?? BACKGROUND_TEMPLATES[0];
    const gradient = ctx.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, template.colors[0]);
    gradient.addColorStop(1, template.colors[1]);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    return;
  }

  if (fill.mode === 'image') {
    const img = fill.value;
    const scale = Math.max(width / img.width, height / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    ctx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh);
  }
};
