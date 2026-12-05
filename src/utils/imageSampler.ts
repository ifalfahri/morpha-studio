import * as THREE from 'three';

export interface SampledImageResource {
  texture: THREE.CanvasTexture;
  depthTexture: THREE.CanvasTexture | null;
  aspect: number;
  sampleWidth: number;
  sampleHeight: number;
  rgba: Uint8ClampedArray;
  depthRgba: Uint8ClampedArray | null;
}

const MAX_TEX_DIM = 512;

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function drawToFitCanvas(img: HTMLImageElement, maxDim = MAX_TEX_DIM): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
  const w = Math.max(16, Math.round((img.naturalWidth || img.width) * scale));
  const h = Math.max(16, Math.round((img.naturalHeight || img.height) * scale));
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return canvas;
}

export async function createImageResource(
  dataUrl: string,
  depthMapUrl?: string,
): Promise<SampledImageResource> {
  const img = await loadImageElement(dataUrl);
  const canvas = drawToFitCanvas(img, MAX_TEX_DIM);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;

  let depthTexture: THREE.CanvasTexture | null = null;
  let depthRgba: Uint8ClampedArray | null = null;

  if (depthMapUrl) {
    try {
      const dImg = await loadImageElement(depthMapUrl);
      const dCanvas = document.createElement('canvas');
      dCanvas.width = canvas.width;
      dCanvas.height = canvas.height;
      const dCtx = dCanvas.getContext('2d', { willReadFrequently: true })!;
      dCtx.drawImage(dImg, 0, 0, canvas.width, canvas.height);
      depthRgba = dCtx.getImageData(0, 0, canvas.width, canvas.height).data;

      depthTexture = new THREE.CanvasTexture(dCanvas);
      depthTexture.colorSpace = THREE.NoColorSpace;
      depthTexture.minFilter = THREE.LinearFilter;
      depthTexture.magFilter = THREE.LinearFilter;
      depthTexture.needsUpdate = true;
    } catch {
      depthTexture = null;
      depthRgba = null;
    }
  }

  return {
    texture,
    depthTexture,
    aspect: canvas.width / canvas.height,
    sampleWidth: canvas.width,
    sampleHeight: canvas.height,
    rgba: imgData.data,
    depthRgba,
  };
}

/**
 * Generates normalized particle UVs (u, v in [0, 1]) for Silhouette Flow morphing.
 * Active pixels (above silhouette threshold) are collected in spatially coherent row-major
 * order and smoothly mapped across all `totalCount` particles so every dot physically
 * flies from Shape A's silhouette into Shape B's silhouette.
 */
export function buildSilhouetteUVs(
  resource: SampledImageResource,
  density: number,
  mode: 'silhouette' | 'grid',
  threshold = 0.04,
): { uvs: Float32Array; activeCount: number } {
  const total = density * density;
  const uvs = new Float32Array(total * 2);

  if (mode === 'grid') {
    let idx = 0;
    for (let y = 0; y < density; y++) {
      const v = 1 - (y + 0.5) / density;
      for (let x = 0; x < density; x++) {
        const u = (x + 0.5) / density;
        uvs[idx++] = u;
        uvs[idx++] = v;
      }
    }
    return { uvs, activeCount: total };
  }

  const { rgba, sampleWidth, sampleHeight } = resource;
  const activeU: number[] = [];
  const activeV: number[] = [];

  // Scan on the exact target density grid so resting positions align cleanly with crisp grid cells!
  for (let gy = 0; gy < density; gy++) {
    const vNorm = (gy + 0.5) / density; // 0 top .. 1 bottom in image space
    const py = Math.min(sampleHeight - 1, Math.floor(vNorm * sampleHeight));
    for (let gx = 0; gx < density; gx++) {
      const uNorm = (gx + 0.5) / density;
      const px = Math.min(sampleWidth - 1, Math.floor(uNorm * sampleWidth));
      const pIdx = (py * sampleWidth + px) * 4;
      const r = rgba[pIdx] / 255;
      const g = rgba[pIdx + 1] / 255;
      const b = rgba[pIdx + 2] / 255;
      const a = rgba[pIdx + 3] / 255;
      const luma = (0.299 * r + 0.587 * g + 0.114 * b) * a;
      if (a > 0.08 && luma > threshold) {
        activeU.push(uNorm);
        activeV.push(1 - vNorm); // flip Y for WebGL UV space
      }
    }
  }

  const activeLen = activeU.length;

  // Fallback to full grid if image is completely dark or uniform
  if (activeLen < 32) {
    return buildSilhouetteUVs(resource, density, 'grid', threshold);
  }

  // Distribute all `total` particles evenly across active silhouette positions
  // preserving spatial order so morphing looks cohesive and fluid.
  for (let i = 0; i < total; i++) {
    const mapped = Math.floor((i / total) * activeLen);
    uvs[i * 2] = activeU[mapped];
    uvs[i * 2 + 1] = activeV[mapped];
  }

  return { uvs, activeCount: activeLen };
}

/**
 * Generates a crisp monospace Glyph Texture Atlas for WebGL ASCII rendering.
 * Renders each character of `charset` in a horizontal strip on an offscreen canvas.
 */
export function buildGlyphAtlas(charset: string): { texture: THREE.CanvasTexture; count: number } {
  const chars = Array.from(charset.length >= 2 ? charset : ' .:-=+*#%@');
  const count = chars.length;
  const cellSize = 64;

  const canvas = document.createElement('canvas');
  canvas.width = cellSize * count;
  canvas.height = cellSize;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#ffffff';
  ctx.font = `600 ${Math.round(cellSize * 0.78)}px "JetBrains Mono", "SFMono-Regular", Menlo, Consolas, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < count; i++) {
    const ch = chars[i];
    if (ch !== ' ') {
      ctx.fillText(ch, i * cellSize + cellSize * 0.5, cellSize * 0.54);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;

  return { texture, count };
}

export function readFileAsDataUrl(file: File): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result);
      try {
        const img = await loadImageElement(dataUrl);
        resolve({ dataUrl, width: img.naturalWidth || 512, height: img.naturalHeight || 512 });
      } catch (e) {
        reject(e);
      }
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
