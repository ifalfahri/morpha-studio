import { getActiveCharset } from '../data/presets';
import { PARTICLE_FRAGMENT_SHADER, PARTICLE_VERTEX_SHADER } from '../engine/shaders';
import type { SequenceItem, StudioConfig } from '../types/studio';
import type { SampledImageResource } from './imageSampler';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function mix3(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function thermalRgb(t: number): [number, number, number] {
  const c0: [number, number, number] = [13, 5, 56];
  const c1: [number, number, number] = [140, 13, 140];
  const c2: [number, number, number] = [242, 71, 31];
  const c3: [number, number, number] = [255, 217, 51];
  const c4: [number, number, number] = [255, 252, 235];
  if (t < 0.25) return mix3(c0, c1, t / 0.25);
  if (t < 0.55) return mix3(c1, c2, (t - 0.25) / 0.3);
  if (t < 0.82) return mix3(c2, c3, (t - 0.55) / 0.27);
  return mix3(c3, c4, (t - 0.82) / 0.18);
}

function gradePixelRgb(r: number, g: number, b: number, luma: number, config: StudioConfig): [number, number, number] {
  const p = hexToRgb(config.primaryColor);
  const s = hexToRgb(config.secondaryColor);
  let col: [number, number, number] = [r, g, b];

  if (config.colorMode === 'monochrome') {
    const f = 0.25 + luma * 1.1;
    col = [p[0] * f, p[1] * f, p[2] * f];
  } else if (config.colorMode === 'duotone') {
    col = mix3(p, s, clamp01(luma * 1.15));
  } else if (config.colorMode === 'thermal') {
    col = thermalRgb(clamp01(luma * 1.05));
  } else if (config.colorMode === 'matrix') {
    const dG: [number, number, number] = [5, 61, 20];
    const mG: [number, number, number] = [20, 235, 90];
    const pG: [number, number, number] = [191, 255, 214];
    col = luma < 0.65 ? mix3(dG, mG, luma / 0.65) : mix3(mG, pG, (luma - 0.65) / 0.35);
  } else if (config.colorMode === 'tint') {
    col = [
      r * 0.28 + (r * (p[0] / 255) * 1.7) * 0.72,
      g * 0.28 + (g * (p[1] / 255) * 1.7) * 0.72,
      b * 0.28 + (b * (p[2] / 255) * 1.7) * 0.72,
    ];
  }

  // Contrast & brightness
  return [
    Math.round(clamp01((((col[0] / 255 - 0.5) * config.contrast + 0.5) * config.brightness)) * 255),
    Math.round(clamp01((((col[1] / 255 - 0.5) * config.contrast + 0.5) * config.brightness)) * 255),
    Math.round(clamp01((((col[2] / 255 - 0.5) * config.contrast + 0.5) * config.brightness)) * 255),
  ];
}

function escapeHtml(ch: string): string {
  if (ch === '&') return '&amp;';
  if (ch === '<') return '&lt;';
  if (ch === '>') return '&gt;';
  if (ch === '"') return '&quot;';
  return ch;
}

export function generateAsciiText(resource: SampledImageResource, config: StudioConfig, cols = 96): string {
  const chars = Array.from(getActiveCharset(config));
  const { rgba, sampleWidth, sampleHeight, aspect } = resource;
  // Terminal glyphs are roughly twice as tall as wide (~0.52 aspect correction)
  const rows = Math.max(12, Math.round((cols / aspect) * 0.52));
  const lines: string[] = [];

  for (let y = 0; y < rows; y++) {
    let line = '';
    const py = Math.min(sampleHeight - 1, Math.floor(((y + 0.5) / rows) * sampleHeight));
    for (let x = 0; x < cols; x++) {
      const px = Math.min(sampleWidth - 1, Math.floor(((x + 0.5) / cols) * sampleWidth));
      const i = (py * sampleWidth + px) * 4;
      const a = rgba[i + 3] / 255;
      const rawLuma = (0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]) / 255;
      const luma = config.invertLuma ? 1 - rawLuma : rawLuma;
      if (a < 0.08 || luma < config.lumaThreshold) {
        line += ' ';
      } else {
        const mapped = clamp01(Math.pow(clamp01(luma), 1 / Math.max(0.3, config.asciiContrast)));
        const idx = Math.min(chars.length - 1, Math.floor(mapped * chars.length));
        line += chars[idx];
      }
    }
    lines.push(line);
  }
  return lines.join('\n');
}

export function generateAsciiHtml(resource: SampledImageResource, config: StudioConfig, cols = 96): string {
  const chars = Array.from(getActiveCharset(config));
  const { rgba, sampleWidth, sampleHeight, aspect } = resource;
  const rows = Math.max(12, Math.round((cols / aspect) * 0.52));
  const htmlRows: string[] = [];

  for (let y = 0; y < rows; y++) {
    let row = '';
    const py = Math.min(sampleHeight - 1, Math.floor(((y + 0.5) / rows) * sampleHeight));
    for (let x = 0; x < cols; x++) {
      const px = Math.min(sampleWidth - 1, Math.floor(((x + 0.5) / cols) * sampleWidth));
      const i = (py * sampleWidth + px) * 4;
      const a = rgba[i + 3] / 255;
      const rawLuma = (0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]) / 255;
      const luma = config.invertLuma ? 1 - rawLuma : rawLuma;
      if (a < 0.08 || luma < config.lumaThreshold) {
        row += ' ';
      } else {
        const mapped = clamp01(Math.pow(clamp01(luma), 1 / Math.max(0.3, config.asciiContrast)));
        const idx = Math.min(chars.length - 1, Math.floor(mapped * chars.length));
        const ch = escapeHtml(chars[idx]);
        const [r, g, b] = gradePixelRgb(rgba[i], rgba[i + 1], rgba[i + 2], luma, config);
        row += `<span style="color:rgb(${r},${g},${b})">${ch}</span>`;
      }
    }
    htmlRows.push(row);
  }

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>MORPHA ASCII Export</title>
<style>
  html,body{margin:0;min-height:100vh;display:grid;place-items:center;background:${config.backgroundColor};overflow:auto;}
  pre{margin:24px;font:600 11px/1.08 "JetBrains Mono",Menlo,Consolas,monospace;letter-spacing:0.06em;white-space:pre;}
</style>
</head>
<body>
<pre>${htmlRows.join('\n')}</pre>
</body>
</html>`;
}

export function generateVectorSvg(resource: SampledImageResource, config: StudioConfig, cols = 72): string {
  const { rgba, sampleWidth, sampleHeight, aspect } = resource;
  const rows = Math.max(12, Math.round(cols / aspect));
  const cell = 12;
  const width = cols * cell;
  const height = rows * cell;
  const chars = Array.from(getActiveCharset(config));
  const parts: string[] = [];

  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`,
  );
  if (!config.transparentBg) {
    parts.push(`<rect width="100%" height="100%" fill="${config.backgroundColor}" />`);
  }

  if (config.renderMode === 'ascii') {
    parts.push(
      `<g font-family="JetBrains Mono, Menlo, Consolas, monospace" font-size="${Math.round(cell * 0.95)}" font-weight="600" text-anchor="middle" dominant-baseline="central">`,
    );
    for (let y = 0; y < rows; y++) {
      const py = Math.min(sampleHeight - 1, Math.floor(((y + 0.5) / rows) * sampleHeight));
      for (let x = 0; x < cols; x++) {
        const px = Math.min(sampleWidth - 1, Math.floor(((x + 0.5) / cols) * sampleWidth));
        const i = (py * sampleWidth + px) * 4;
        const a = rgba[i + 3] / 255;
        const rawLuma = (0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]) / 255;
        const luma = config.invertLuma ? 1 - rawLuma : rawLuma;
        if (a < 0.08 || luma < config.lumaThreshold) continue;
        const mapped = clamp01(Math.pow(clamp01(luma), 1 / Math.max(0.3, config.asciiContrast)));
        const ch = chars[Math.min(chars.length - 1, Math.floor(mapped * chars.length))];
        if (ch === ' ') continue;
        const [r, g, b] = gradePixelRgb(rgba[i], rgba[i + 1], rgba[i + 2], luma, config);
        parts.push(
          `<text x="${x * cell + cell * 0.5}" y="${y * cell + cell * 0.5}" fill="rgb(${r},${g},${b})">${escapeHtml(ch)}</text>`,
        );
      }
    }
    parts.push('</g>');
  } else {
    parts.push('<g>');
    for (let y = 0; y < rows; y++) {
      const py = Math.min(sampleHeight - 1, Math.floor(((y + 0.5) / rows) * sampleHeight));
      for (let x = 0; x < cols; x++) {
        const px = Math.min(sampleWidth - 1, Math.floor(((x + 0.5) / cols) * sampleWidth));
        const i = (py * sampleWidth + px) * 4;
        const a = rgba[i + 3] / 255;
        const rawLuma = (0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]) / 255;
        const luma = config.invertLuma ? 1 - rawLuma : rawLuma;
        if (a < 0.08 || luma < config.lumaThreshold) continue;
        const [r, g, b] = gradePixelRgb(rgba[i], rgba[i + 1], rgba[i + 2], luma, config);
        const lumaScale = 1 - config.sizeByLuma + config.sizeByLuma * (0.35 + luma * 0.9);
        const rad = Math.max(1.1, cell * 0.36 * Math.min(1.6, config.particleSize * 0.55) * lumaScale);
        const cx = +(x * cell + cell * 0.5).toFixed(1);
        const cy = +(y * cell + cell * 0.5).toFixed(1);
        const fill = `rgb(${r},${g},${b})`;

        if (config.dotShape === 'square') {
          parts.push(
            `<rect x="${(cx - rad).toFixed(1)}" y="${(cy - rad).toFixed(1)}" width="${(rad * 2).toFixed(1)}" height="${(rad * 2).toFixed(1)}" rx="1.2" fill="${fill}" />`,
          );
        } else if (config.dotShape === 'ring') {
          parts.push(
            `<circle cx="${cx}" cy="${cy}" r="${rad.toFixed(1)}" fill="none" stroke="${fill}" stroke-width="${Math.max(1, rad * 0.38).toFixed(1)}" />`,
          );
        } else if (config.dotShape === 'diamond') {
          const pts = `${cx},${(cy - rad).toFixed(1)} ${(cx + rad).toFixed(1)},${cy} ${cx},${(cy + rad).toFixed(1)} ${(cx - rad).toFixed(1)},${cy}`;
          parts.push(`<polygon points="${pts}" fill="${fill}" />`);
        } else {
          parts.push(`<circle cx="${cx}" cy="${cy}" r="${rad.toFixed(1)}" fill="${fill}" />`);
        }
      }
    }
    parts.push('</g>');
  }

  parts.push('</svg>');
  return parts.join('\n');
}

function sample3DPointCloud(resource: SampledImageResource, config: StudioConfig, gridRes = 128) {
  const { rgba, depthRgba, sampleWidth, sampleHeight, aspect } = resource;
  const baseSpan = 3.2;
  const spanW = aspect >= 1 ? baseSpan : baseSpan * aspect;
  const spanH = aspect >= 1 ? baseSpan / aspect : baseSpan;
  const pts: { x: number; y: number; z: number; r: number; g: number; b: number }[] = [];

  for (let gy = 0; gy < gridRes; gy++) {
    const vNorm = (gy + 0.5) / gridRes;
    const py = Math.min(sampleHeight - 1, Math.floor(vNorm * sampleHeight));
    for (let gx = 0; gx < gridRes; gx++) {
      const uNorm = (gx + 0.5) / gridRes;
      const px = Math.min(sampleWidth - 1, Math.floor(uNorm * sampleWidth));
      const idx = (py * sampleWidth + px) * 4;
      const a = rgba[idx + 3] / 255;
      const r0 = rgba[idx] / 255;
      const g0 = rgba[idx + 1] / 255;
      const b0 = rgba[idx + 2] / 255;
      const rawLuma = 0.299 * r0 + 0.587 * g0 + 0.114 * b0;
      const luma = config.invertLuma ? 1 - rawLuma : rawLuma;

      if (a < 0.08 || luma < config.lumaThreshold) continue;

      let depthVal = (rawLuma - 0.5) * 2;
      if (config.depthSource === 'inverse') depthVal = (0.5 - rawLuma) * 2;
      else if (config.depthSource === 'saturation') {
        const mx = Math.max(r0, g0, b0);
        const mn = Math.min(r0, g0, b0);
        const sat = mx > 0.0001 ? (mx - mn) / mx : 0;
        depthVal = (sat - 0.35) * 2;
      } else if (config.depthSource === 'radial') {
        const dist = Math.hypot(uNorm - 0.5, vNorm - 0.5) * 2;
        depthVal = (1 - clamp01(dist)) * 1.6 - 0.4;
      } else if (config.depthSource === 'depthMap' && depthRgba) {
        depthVal = (depthRgba[idx] / 255 - 0.5) * 2;
      }

      const z = config.viewDimension === '2d' ? 0 : depthVal * config.depthStrength * 0.65;
      const x = (uNorm - 0.5) * spanW;
      const y = (0.5 - vNorm) * spanH;
      const [r, g, b] = gradePixelRgb(rgba[idx], rgba[idx + 1], rgba[idx + 2], luma, config);
      pts.push({ x, y, z, r, g, b });
    }
  }
  return pts;
}

export function generatePlyPointCloud(resource: SampledImageResource, config: StudioConfig, gridRes = 128): string {
  const pts = sample3DPointCloud(resource, config, gridRes);
  const header = [
    'ply',
    'format ascii 1.0',
    'comment Exported by MORPHA 3D Dot & ASCII Studio',
    `element vertex ${pts.length}`,
    'property float x',
    'property float y',
    'property float z',
    'property uchar red',
    'property uchar green',
    'property uchar blue',
    'end_header',
  ];
  const body = pts.map(
    (p) => `${p.x.toFixed(4)} ${p.y.toFixed(4)} ${p.z.toFixed(4)} ${p.r} ${p.g} ${p.b}`,
  );
  return header.concat(body).join('\n');
}

export function generateObjPointCloud(resource: SampledImageResource, config: StudioConfig, gridRes = 128): string {
  const pts = sample3DPointCloud(resource, config, gridRes);
  const lines = [
    '# Exported by MORPHA 3D Dot & ASCII Studio',
    `# Vertices: ${pts.length}`,
  ];
  for (const p of pts) {
    lines.push(
      `v ${p.x.toFixed(4)} ${p.y.toFixed(4)} ${p.z.toFixed(4)} ${(p.r / 255).toFixed(3)} ${(p.g / 255).toFixed(3)} ${(p.b / 255).toFixed(3)}`,
    );
  }
  return lines.join('\n');
}

function resizeDataUrlForEmbed(dataUrl: string, maxDim = 256): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const s = Math.min(1, maxDim / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.max(16, Math.round(img.width * s));
      c.height = Math.max(16, Math.round(img.height * s));
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/webp', 0.86));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * Generates a fully self-contained interactive HTML5/WebGL embed file with all active
 * images, GLSL shaders, morphing controls, hover physics, and click shockwaves.
 */
export async function generateStandaloneHtml(sequence: SequenceItem[], config: StudioConfig): Promise<string> {
  const subset = sequence.slice(0, 6);
  const embeddedImages = await Promise.all(
    subset.map(async (item) => ({
      name: item.name,
      src: await resizeDataUrlForEmbed(item.dataUrl, 280),
    })),
  );

  const safeConfig = JSON.stringify({
    ...config,
    activeCharset: getActiveCharset(config),
  });
  const safeImages = JSON.stringify(embeddedImages);
  const safeVert = JSON.stringify(PARTICLE_VERTEX_SHADER);
  const safeFrag = JSON.stringify(PARTICLE_FRAGMENT_SHADER);

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>MORPHA Interactive Embed</title>
<style>
  *{box-sizing:border-box}
  html,body{margin:0;width:100%;height:100%;overflow:hidden;background:${config.transparentBg ? 'transparent' : config.backgroundColor};font-family:system-ui,-apple-system,sans-serif;color:#f1f5f9}
  #stage{position:fixed;inset:0;width:100vw;height:100vh}
  .hud{position:fixed;bottom:18px;left:50%;transform:translateX(-50%);display:flex;gap:8px;align-items:center;padding:8px 12px;border-radius:999px;background:rgba(12,14,20,0.78);backdrop-filter:blur(14px);border:1px solid rgba(255,255,255,0.12);z-index:10}
  .hud button{border:1px solid rgba(255,255,255,0.12);background:rgba(255,255,255,0.06);color:#e2e8f0;padding:6px 12px;border-radius:999px;font-size:12px;cursor:pointer;transition:all .15s}
  .hud button:hover{background:rgba(56,189,248,0.22);border-color:rgba(56,189,248,0.6)}
  .hud button.active{background:#38bdf8;color:#05070a;border-color:#38bdf8;font-weight:600}
</style>
<script type="importmap">
{
  "imports": {
    "three": "https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js",
    "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/"
  }
}
</script>
</head>
<body>
<div id="stage"></div>
<div class="hud" id="hud"></div>
<script type="module">
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const CFG = ${safeConfig};
const IMAGES = ${safeImages};
const VERT = ${safeVert};
const FRAG = ${safeFrag};

const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
if (!CFG.transparentBg) scene.background = new THREE.Color(CFG.backgroundColor);

const camera = new THREE.PerspectiveCamera(CFG.cameraFov, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 0, 4.65);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.enableRotate = CFG.viewDimension === '3d';
controls.autoRotate = CFG.autoRotate && CFG.viewDimension === '3d';
controls.autoRotateSpeed = CFG.autoRotateSpeed * 2;

const group = new THREE.Group();
scene.add(group);

function buildAtlas(charset) {
  const chars = Array.from(charset || ' .:-=+*#%@');
  const cell = 64;
  const c = document.createElement('canvas');
  c.width = cell * chars.length;
  c.height = cell;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.font = '600 50px Menlo, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  chars.forEach((ch, i) => { if (ch !== ' ') ctx.fillText(ch, i * cell + cell * 0.5, cell * 0.54); });
  const tex = new THREE.CanvasTexture(c);
  tex.generateMipmaps = false;
  return { tex, count: chars.length };
}

function loadImgRes(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const rgba = ctx.getImageData(0, 0, c.width, c.height).data;
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      resolve({ tex, rgba, w: c.width, h: c.height, aspect: c.width / c.height });
    };
    img.src = src;
  });
}

function buildUVs(res, d, mode) {
  const total = d * d;
  const uvs = new Float32Array(total * 2);
  if (mode === 'grid') {
    let k = 0;
    for (let y = 0; y < d; y++) for (let x = 0; x < d; x++) { uvs[k++] = (x + 0.5) / d; uvs[k++] = 1 - (y + 0.5) / d; }
    return uvs;
  }
  const au = [], av = [];
  for (let gy = 0; gy < d; gy++) {
    const vn = (gy + 0.5) / d;
    const py = Math.min(res.h - 1, Math.floor(vn * res.h));
    for (let gx = 0; gx < d; gx++) {
      const un = (gx + 0.5) / d;
      const px = Math.min(res.w - 1, Math.floor(un * res.w));
      const p = (py * res.w + px) * 4;
      const luma = (0.299 * res.rgba[p] + 0.587 * res.rgba[p+1] + 0.114 * res.rgba[p+2]) / 255;
      if (res.rgba[p+3] > 20 && luma > 0.04) { au.push(un); av.push(1 - vn); }
    }
  }
  if (au.length < 32) return buildUVs(res, d, 'grid');
  for (let i = 0; i < total; i++) {
    const m = Math.floor((i / total) * au.length);
    uvs[i * 2] = au[m]; uvs[i * 2 + 1] = av[m];
  }
  return uvs;
}

const resources = await Promise.all(IMAGES.map((i) => loadImgRes(i.src)));
const d = Math.min(180, CFG.density || 140);
const total = d * d;
const pos = new Float32Array(total * 3);
const gridUv = new Float32Array(total * 2);
const rands = new Float32Array(total * 3);
let seed = 1337;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
let pi = 0, ui = 0, ri = 0;
for (let y = 0; y < d; y++) for (let x = 0; x < d; x++) {
  const u = (x + 0.5) / d, v = 1 - (y + 0.5) / d;
  pos[pi++] = (u - 0.5) * 3.2; pos[pi++] = (v - 0.5) * 3.2; pos[pi++] = 0;
  gridUv[ui++] = u; gridUv[ui++] = v;
  rands[ri++] = rnd(); rands[ri++] = rnd(); rands[ri++] = rnd();
}
const geom = new THREE.BufferGeometry();
geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
geom.setAttribute('aGridUv', new THREE.BufferAttribute(gridUv, 2));
geom.setAttribute('aUvA', new THREE.BufferAttribute(buildUVs(resources[0], d, CFG.morphMapping), 2));
geom.setAttribute('aUvB', new THREE.BufferAttribute(buildUVs(resources[0], d, CFG.morphMapping), 2));
geom.setAttribute('aRand', new THREE.BufferAttribute(rands, 3));

const atlas = buildAtlas(CFG.activeCharset);
const fallback = new THREE.DataTexture(new Uint8Array([0,0,0,255]), 1, 1); fallback.needsUpdate = true;
const shockwaves = [new THREE.Vector4(0,0,10,0),new THREE.Vector4(0,0,10,0),new THREE.Vector4(0,0,10,0),new THREE.Vector4(0,0,10,0)];
let swIdx = 0;

const dotMap = { circle:0, soft:1, square:2, ring:3, diamond:4, plus:5 };
const depthMap = { luminance:0, inverse:1, saturation:2, radial:3, depthMap:4 };
const morphMap = { swirl:0, scatter:1, wave:2, direct:3 };
const hoverMap = { repel:0, attract:1, vortex:2, ripple:3, glow:4 };
const colorMap = { original:0, monochrome:1, duotone:2, thermal:3, matrix:4, tint:5 };

const mat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: {
    uTime:{value:0}, uPixelRatio:{value:renderer.getPixelRatio()}, uViewportHeight:{value:window.innerHeight},
    uCameraFov:{value:CFG.cameraFov}, uGridStep:{value:3.2/d},
    uRenderMode:{value:CFG.renderMode==='ascii'?1:0}, uView2D:{value:CFG.viewDimension==='2d'?1:0},
    uTexA:{value:resources[0].tex}, uTexB:{value:resources[0].tex},
    uDepthTexA:{value:fallback}, uDepthTexB:{value:fallback}, uHasDepthA:{value:0}, uHasDepthB:{value:0},
    uAspectA:{value:resources[0].aspect}, uAspectB:{value:resources[0].aspect},
    uWebcamActive:{value:0}, uWebcamTex:{value:fallback}, uWebcamAspect:{value:1.33},
    uMorph:{value:0}, uMorphStyle:{value:morphMap[CFG.morphStyle]??0}, uMorphTurbulence:{value:CFG.morphTurbulence},
    uDepthSource:{value:depthMap[CFG.depthSource]??0}, uDepthStrength:{value:CFG.depthStrength},
    uNoiseAmp:{value:CFG.noiseAmplitude}, uNoiseSpeed:{value:CFG.noiseSpeed}, uNoiseFreq:{value:CFG.noiseFrequency},
    uParticleSize:{value:CFG.particleSize}, uSizeByLuma:{value:CFG.sizeByLuma}, uLumaThreshold:{value:CFG.lumaThreshold},
    uInvertLuma:{value:CFG.invertLuma?1:0}, uOpacity:{value:CFG.opacity}, uDotShape:{value:dotMap[CFG.dotShape]??1},
    uGlyphAtlas:{value:atlas.tex}, uGlyphCount:{value:atlas.count}, uAsciiScale:{value:CFG.asciiScale}, uAsciiContrast:{value:CFG.asciiContrast},
    uHoverEnabled:{value:CFG.hoverEnabled?1:0}, uHoverMode:{value:hoverMap[CFG.hoverMode]??0},
    uMouse:{value:new THREE.Vector3()}, uMouseVel:{value:new THREE.Vector2()}, uHoverActive:{value:0},
    uHoverRadius:{value:CFG.hoverRadius}, uHoverStrength:{value:CFG.hoverStrength}, uHoverGlowBoost:{value:CFG.hoverGlowBoost},
    uAsciiScramble:{value:CFG.asciiScrambleIntensity}, uShockwaves:{value:shockwaves},
    uColorMode:{value:colorMap[CFG.colorMode]??0}, uPrimaryColor:{value:new THREE.Color(CFG.primaryColor)},
    uSecondaryColor:{value:new THREE.Color(CFG.secondaryColor)}, uBrightness:{value:CFG.brightness},
    uContrast:{value:CFG.contrast}, uSaturation:{value:CFG.saturation}, uHueShift:{value:CFG.hueShift}
  },
  vertexShader: VERT, fragmentShader: FRAG
});

const points = new THREE.Points(geom, mat);
points.frustumCulled = false;
group.add(points);

let fromIdx = 0, toIdx = 0, morph = 0, morphing = false, hold = 0, autoCycle = resources.length > 1;
function morphTo(idx) {
  if (idx === fromIdx && !morphing) return;
  fromIdx = morphing && morph >= 0.5 ? toIdx : fromIdx;
  toIdx = idx; morph = 0; morphing = true; hold = 0;
  mat.uniforms.uTexA.value = resources[fromIdx].tex;
  mat.uniforms.uTexB.value = resources[toIdx].tex;
  mat.uniforms.uAspectA.value = resources[fromIdx].aspect;
  mat.uniforms.uAspectB.value = resources[toIdx].aspect;
  geom.attributes.aUvA.array.set(buildUVs(resources[fromIdx], d, CFG.morphMapping));
  geom.attributes.aUvB.array.set(buildUVs(resources[toIdx], d, CFG.morphMapping));
  geom.attributes.aUvA.needsUpdate = true;
  geom.attributes.aUvB.needsUpdate = true;
  updateHud();
}

const hud = document.getElementById('hud');
function updateHud() {
  hud.innerHTML = '';
  IMAGES.forEach((im, idx) => {
    const b = document.createElement('button');
    b.textContent = im.name;
    if (idx === (morphing ? toIdx : fromIdx)) b.className = 'active';
    b.onclick = () => { autoCycle = false; morphTo(idx); };
    hud.appendChild(b);
  });
  const modeBtn = document.createElement('button');
  modeBtn.textContent = mat.uniforms.uRenderMode.value === 1 ? 'ASCII' : '3D Dots';
  modeBtn.onclick = () => { mat.uniforms.uRenderMode.value = mat.uniforms.uRenderMode.value === 1 ? 0 : 1; updateHud(); };
  hud.appendChild(modeBtn);
}
updateHud();

const ray = new THREE.Raycaster(), pNdc = new THREE.Vector2(), targetM = new THREE.Vector3(), smoothM = new THREE.Vector3(), vel = new THREE.Vector2();
let over = false, hoverS = 0, down = {x:0,y:0};
function hitPlane(cx, cy) {
  pNdc.set((cx / window.innerWidth) * 2 - 1, -(cy / window.innerHeight) * 2 + 1);
  ray.setFromCamera(pNdc, camera);
  const pl = new THREE.Plane(new THREE.Vector3(0,0,1), 0);
  const hit = new THREE.Vector3();
  return ray.ray.intersectPlane(pl, hit) ? group.worldToLocal(hit) : null;
}
window.addEventListener('pointermove', (e) => { over = true; const h = hitPlane(e.clientX, e.clientY); if (h) targetM.copy(h); });
window.addEventListener('pointerleave', () => { over = false; });
window.addEventListener('pointerdown', (e) => { down = {x:e.clientX,y:e.clientY}; });
window.addEventListener('pointerup', (e) => {
  if (Math.hypot(e.clientX-down.x, e.clientY-down.y) < 6 && CFG.clickShockwave) {
    const h = hitPlane(e.clientX, e.clientY);
    if (h) { shockwaves[swIdx].set(h.x, h.y, 0, 1); swIdx = (swIdx + 1) % 4; }
  }
});
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  mat.uniforms.uViewportHeight.value = window.innerHeight;
});

let prevT = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.05, (now - prevT) / 1000); prevT = now;
  const t = now * 0.001;
  if (morphing) {
    morph += dt / Math.max(0.3, CFG.morphDuration);
    if (morph >= 1) {
      morph = 0; morphing = false; fromIdx = toIdx;
      mat.uniforms.uTexA.value = resources[fromIdx].tex;
      mat.uniforms.uAspectA.value = resources[fromIdx].aspect;
      geom.attributes.aUvA.array.set(buildUVs(resources[fromIdx], d, CFG.morphMapping));
      geom.attributes.aUvA.needsUpdate = true;
      updateHud();
    }
    mat.uniforms.uMorph.value = morph;
  } else if (autoCycle && resources.length > 1) {
    hold += dt;
    if (hold >= CFG.cycleHoldDuration) morphTo((fromIdx + 1) % resources.length);
  }
  const px = smoothM.x, py = smoothM.y;
  smoothM.lerp(targetM, CFG.hoverDamping);
  vel.set((smoothM.x - px) * 14, (smoothM.y - py) * 14);
  hoverS += ((over ? 1 : 0) - hoverS) * CFG.hoverDamping;
  for (const sw of shockwaves) if (sw.w > 0) { sw.z += dt; if (sw.z > 2.3) sw.w = 0; }
  mat.uniforms.uTime.value = t;
  mat.uniforms.uMouse.value.copy(smoothM);
  mat.uniforms.uMouseVel.value.copy(vel);
  mat.uniforms.uHoverActive.value = hoverS;
  controls.update();
  renderer.render(scene, camera);
});
</script>
</body>
</html>`;
}

export type AgentPromptTarget = 'react-three' | 'vanilla-three' | 'nextjs-r3f';
export type AgentPromptDetail = 'full-glsl' | 'architecture-brief';

/**
 * Generates an actionable, richly parameterized engineering prompt for an AI coding agent
 * so it can recreate the exact current visual configuration, shaders, morphing & interactions.
 */
export function generateAiAgentPrompt(
  config: StudioConfig,
  sequence: SequenceItem[],
  options: { target: AgentPromptTarget; detail: AgentPromptDetail },
): string {
  const stackLabel =
    options.target === 'react-three'
      ? 'React + TypeScript + Vite + Three.js (WebGLRenderer + Custom GLSL ShaderMaterial)'
      : options.target === 'nextjs-r3f'
        ? 'Next.js App Router + React Three Fiber (@react-three/fiber, @react-three/drei) + Custom GLSL ShaderMaterial'
        : 'Vanilla TypeScript/ES Modules + Three.js (WebGLRenderer + Custom GLSL ShaderMaterial)';

  const activeCharset = getActiveCharset(config);
  const imageNames = sequence.map((s, i) => `${i + 1}. "${s.name}" (${s.width}×${s.height}${s.depthMapUrl ? ', with custom depth map' : ''})`).join('\n');

  const glslAppendix =
    options.detail === 'full-glsl'
      ? `
## 5. Exact GLSL Shader Reference

Use these exact vertex and fragment shaders (GLSL ES 3.00 under Three.js \`ShaderMaterial\` with \`#include <tonemapping_fragment>\` and \`#include <colorspace_fragment>\`):

### Vertex Shader (\`PARTICLE_VERTEX_SHADER\`)
\`\`\`glsl
${PARTICLE_VERTEX_SHADER.trim()}
\`\`\`

### Fragment Shader (\`PARTICLE_FRAGMENT_SHADER\`)
\`\`\`glsl
${PARTICLE_FRAGMENT_SHADER.trim()}
\`\`\`
`
      : `
## 5. Shader Pipeline Specification
- **Vertex Shader**: Interpolate \`aUvA\` → \`aUvB\` with cubic ease \`uMorph\`, sample \`uTexA\`/\`uTexB\`, compute Z-depth from \`uDepthSource\` scaled by \`uDepthStrength * (1.0 - uView2D)\`, apply choreographed mid-transition \`${config.morphStyle}\` displacement, add 3D curl/trig noise (\`uNoiseAmp=${config.noiseAmplitude}\`), and apply local-plane pointer physics (\`${config.hoverMode}\`, radius \`${config.hoverRadius}\`, strength \`${config.hoverStrength}\`) plus a 4-slot \`uShockwaves[4]\` ring buffer.
- **Fragment Shader**: Switch between SDF dot shapes (\`${config.dotShape}\`) and GPU Glyph Texture Atlas lookup (\`${activeCharset}\`, hover scramble \`${config.asciiScrambleIntensity}\`), apply \`${config.colorMode}\` color grading (brightness \`${config.brightness}\`, contrast \`${config.contrast}\`, saturation \`${config.saturation}\`, hue \`${config.hueShift}°\`), hover luminous boost (\`${config.hoverGlowBoost}\`), and end with \`#include <tonemapping_fragment>\` and \`#include <colorspace_fragment>\`.
`;

  return `# Build an Interactive 3D Particle Dot & WebGL ASCII Image-Morphing Component

Build a 60 FPS interactive WebGL visual component using **${stackLabel}** that transforms images into a 3D particle cloud of dots or GPU-rendered ASCII glyphs, morphs smoothly between multiple images, and responds fluidly to cursor hover and click interactions.

## 1. Visual & Functional Specification
- **Primary Render Mode**: \`${config.renderMode === 'dots' ? '3D Dots' : 'WebGL ASCII'}\` (with runtime toggle between \`dots\` and \`ascii\`)
- **Perspective Mode**: \`${config.viewDimension.toUpperCase()}\` (\`OrbitControls\` enabled in 3D, locked front-view in 2D)
- **Particle Grid Resolution**: \`${config.density} × ${config.density}\` (${(config.density * config.density).toLocaleString()} GPU particles)
- **Dot Shape**: \`${config.dotShape}\` | Size: \`${config.particleSize}\` | Luma Size Scale: \`${config.sizeByLuma}\` | Threshold: \`${config.lumaThreshold}\`
- **ASCII Glyph Atlas**: Charset \`${JSON.stringify(activeCharset)}\` (\`${config.asciiCharsetId}\`), Scale \`${config.asciiScale}\`, Contrast \`${config.asciiContrast}\`
- **3D Hybrid Depth**: Source \`${config.depthSource}\`, Extrusion \`${config.depthStrength}\`, Ambient 3D Noise \`${config.noiseAmplitude}\` (speed \`${config.noiseSpeed}\`, freq \`${config.noiseFrequency}\`), Camera FOV \`${config.cameraFov}°\`
- **Multi-Image Morphing**:
  - Mapping strategy: \`${config.morphMapping === 'silhouette' ? 'Silhouette Flow (active pixels of Image A remap 1:1 to active pixels of Image B so dots physically travel into the next shape)' : 'Grid Lock (fixed UV grid interpolation)'}\`
  - Transition choreography: \`${config.morphStyle}\` (duration \`${config.morphDuration}s\`, turbulence \`${config.morphTurbulence}\`, auto-cycle: \`${config.autoCycle}\`, hold: \`${config.cycleHoldDuration}s\`)
- **Interactive Hover & Mouse Physics**:
  - Hover enabled: \`${config.hoverEnabled}\` | Mode: \`${config.hoverMode}\`
  - Radius: \`${config.hoverRadius}\` | Strength: \`${config.hoverStrength}\` | Spring Damping: \`${config.hoverDamping}\`
  - Click Shockwave: \`${config.clickShockwave}\` | Hover Glow Boost: \`${config.hoverGlowBoost}\` | ASCII Hover Scramble: \`${config.asciiScrambleIntensity}\`
  - Cursor Tilt Parallax: \`${config.cursorParallax}\` (strength \`${config.parallaxStrength}\`)
- **Color & Post-Processing**:
  - Color Mode: \`${config.colorMode}\` (Primary \`${config.primaryColor}\`, Secondary \`${config.secondaryColor}\`)
  - Grading: Brightness \`${config.brightness}\`, Contrast \`${config.contrast}\`, Saturation \`${config.saturation}\`, Hue Shift \`${config.hueShift}°\`
  - Post-Processing: UnrealBloomPass \`${config.bloomEnabled ? `ON (strength=${config.bloomStrength}, radius=${config.bloomRadius}, threshold=${config.bloomThreshold})` : 'OFF'}\`, CRT Scanlines \`${config.crtScanlines}\`, Vignette \`${config.vignette}\`
  - Background: \`${config.transparentBg ? 'Transparent' : config.backgroundColor}\`

## 2. Current Image Sequence (${sequence.length} items)
${imageNames || '1. Provide at least 2 high-contrast images (PNG/JPG/WebP/SVG).'}

## 3. Core Architecture Requirements
1. **Single \`THREE.Points\` GPU Geometry**: Allocate \`density * density\` vertices with custom BufferAttributes \`aUvA (vec2)\`, \`aUvB (vec2)\`, \`aGridUv (vec2)\`, and deterministic \`aRand (vec3)\`. Keep \`points.frustumCulled = false\`.
2. **Silhouette Flow Sampler**: Scan each source image on an offscreen 2D canvas, extract active pixels above luminance/alpha threshold in row-major spatial order, and distribute them across all particle indices into \`aUvA\` and \`aUvB\` so every dot visibly flies from Image A's silhouette into Image B's silhouette.
3. **GPU ASCII Glyph Atlas**: Render the active charset into a horizontal strip on a 2D offscreen canvas (\`64px × (64 * chars.length)px\`) and upload as a \`THREE.CanvasTexture\` (\`generateMipmaps = false\`, \`NoColorSpace\`). Sample glyphs in the fragment shader based on luminance + hover scramble hash.
4. **3D-Accurate Raycasted Hover**: Intersect \`THREE.Raycaster\` with the particle group's local \`Z = 0\` plane (transformed via \`particleGroup.worldToLocal\`), spring-lerp \`uMouse\` with \`hoverDamping\`, compute \`uMouseVel\`, and trigger radial impulses in \`uShockwaves[4]\` on pointer clicks (drag distance < 6px).
5. **Post-Processing Chain**: Use \`EffectComposer\` → \`RenderPass\` → \`UnrealBloomPass\` → optional CRT/Vignette \`ShaderPass\` → \`OutputPass\` (bypass composer and render directly when \`transparentBg\` is enabled).

## 4. Active Configuration JSON
\`\`\`json
${JSON.stringify(config, null, 2)}
\`\`\`
${glslAppendix}
## 6. Verification Checklist
- Confirm smooth 60 FPS rendering on desktop with zero shader compile warnings.
- Verify morphing cleanly transitions dot positions and colors without a 1-frame flash at \`progress = 1.0\`.
- Verify hover physics work accurately even after orbiting the camera in 3D.
- Verify responsive resize handling and full disposal of geometries, materials, textures, and \`OrbitControls\` on unmount.
`;
}

export function triggerFileDownload(content: string | Blob, filename: string, mime = 'text/plain;charset=utf-8') {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function triggerDataUrlDownload(dataUrl: string, filename: string) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
