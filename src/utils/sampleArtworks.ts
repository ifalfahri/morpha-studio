import type { SequenceItem } from '../types/studio';

function createCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);
  return [canvas, ctx];
}

/**
 * 1. Cyber Visor Bust — rich sculpted shading for dramatic 3D luminance extrusion
 */
function renderCyberBust(): string {
  const S = 512;
  const [canvas, ctx] = createCanvas(S);

  // Subtle ambient halo behind bust
  const halo = ctx.createRadialGradient(256, 220, 20, 256, 230, 220);
  halo.addColorStop(0, 'rgba(56, 189, 248, 0.25)');
  halo.addColorStop(0.5, 'rgba(139, 92, 246, 0.08)');
  halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, S, S);

  // Shoulders / Collar
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(88, 468);
  ctx.quadraticCurveTo(130, 355, 202, 342);
  ctx.lineTo(310, 342);
  ctx.quadraticCurveTo(382, 355, 424, 468);
  ctx.closePath();
  const shoulderGrad = ctx.createLinearGradient(88, 340, 424, 468);
  shoulderGrad.addColorStop(0, '#1e3a8a');
  shoulderGrad.addColorStop(0.35, '#38bdf8');
  shoulderGrad.addColorStop(0.5, '#e0f2fe');
  shoulderGrad.addColorStop(0.65, '#818cf8');
  shoulderGrad.addColorStop(1, '#312e81');
  ctx.fillStyle = shoulderGrad;
  ctx.fill();

  // Armor ribs on chest
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(155 + i * 16, 455 - i * 18);
    ctx.quadraticCurveTo(256, 415 - i * 14, 357 - i * 16, 455 - i * 18);
    ctx.stroke();
  }
  ctx.restore();

  // Neck
  const neckGrad = ctx.createLinearGradient(210, 300, 302, 365);
  neckGrad.addColorStop(0, '#1d4ed8');
  neckGrad.addColorStop(0.5, '#bae6fd');
  neckGrad.addColorStop(1, '#4338ca');
  ctx.fillStyle = neckGrad;
  ctx.beginPath();
  ctx.moveTo(212, 305);
  ctx.lineTo(300, 305);
  ctx.lineTo(314, 365);
  ctx.lineTo(198, 365);
  ctx.closePath();
  ctx.fill();

  // Sculpted Cranium
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(256, 76);
  ctx.bezierCurveTo(346, 76, 368, 152, 354, 224);
  ctx.bezierCurveTo(344, 286, 304, 336, 256, 342);
  ctx.bezierCurveTo(208, 336, 168, 286, 158, 224);
  ctx.bezierCurveTo(144, 152, 166, 76, 256, 76);
  ctx.closePath();

  const headGrad = ctx.createRadialGradient(238, 175, 16, 256, 210, 150);
  headGrad.addColorStop(0, '#ffffff');
  headGrad.addColorStop(0.28, '#bae6fd');
  headGrad.addColorStop(0.58, '#38bdf8');
  headGrad.addColorStop(0.84, '#6366f1');
  headGrad.addColorStop(1, '#1e1b4b');
  ctx.fillStyle = headGrad;
  ctx.fill();

  // Cheek & nose ridge highlights (boosts 3D depth)
  const noseGrad = ctx.createLinearGradient(256, 195, 256, 282);
  noseGrad.addColorStop(0, '#ffffff');
  noseGrad.addColorStop(0.7, '#e0f2fe');
  noseGrad.addColorStop(1, '#7dd3fc');
  ctx.fillStyle = noseGrad;
  ctx.beginPath();
  ctx.moveTo(256, 196);
  ctx.lineTo(271, 266);
  ctx.lineTo(256, 276);
  ctx.lineTo(241, 266);
  ctx.closePath();
  ctx.fill();

  // Luminous Cyber Visor
  const visorGrad = ctx.createLinearGradient(162, 185, 350, 205);
  visorGrad.addColorStop(0, '#f43f5e');
  visorGrad.addColorStop(0.25, '#fb923c');
  visorGrad.addColorStop(0.5, '#fef08a');
  visorGrad.addColorStop(0.75, '#fb923c');
  visorGrad.addColorStop(1, '#ec4899');
  ctx.fillStyle = visorGrad;
  ctx.beginPath();
  ctx.moveTo(160, 174);
  ctx.quadraticCurveTo(256, 158, 352, 174);
  ctx.lineTo(344, 212);
  ctx.quadraticCurveTo(256, 224, 168, 212);
  ctx.closePath();
  ctx.fill();

  // Visor highlight slit
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(176, 188);
  ctx.quadraticCurveTo(256, 178, 336, 188);
  ctx.stroke();

  // Crown contour arcs
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(256, 140 + i * 10, 62 - i * 12, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }
  ctx.restore();

  return canvas.toDataURL('image/png');
}

/**
 * 2. Saturn Cosmos — glowing ringed planet with multi-band depth & satellites
 */
function renderSaturnCosmos(): string {
  const S = 512;
  const [canvas, ctx] = createCanvas(S);

  // Back half of rings
  ctx.save();
  ctx.translate(256, 256);
  ctx.rotate(-0.36);

  for (let i = 0; i < 16; i++) {
    const rx = 148 + i * 6.2;
    const ry = 42 + i * 1.9;
    const alpha = 0.25 + Math.sin((i / 15) * Math.PI) * 0.72;
    ctx.strokeStyle =
      i % 3 === 0
        ? `rgba(253, 224, 71, ${alpha})`
        : i % 2 === 0
          ? `rgba(56, 189, 248, ${alpha})`
          : `rgba(251, 146, 60, ${alpha})`;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Planet sphere
  ctx.save();
  ctx.beginPath();
  ctx.arc(256, 256, 118, 0, Math.PI * 2);
  ctx.clip();

  const sphereGrad = ctx.createRadialGradient(212, 206, 14, 256, 256, 128);
  sphereGrad.addColorStop(0, '#fffbeb');
  sphereGrad.addColorStop(0.3, '#fde047');
  sphereGrad.addColorStop(0.58, '#f97316');
  sphereGrad.addColorStop(0.82, '#be185d');
  sphereGrad.addColorStop(1, '#1e1b4b');
  ctx.fillStyle = sphereGrad;
  ctx.fillRect(120, 120, 272, 272);

  // Atmospheric bands
  ctx.translate(256, 256);
  ctx.rotate(-0.36);
  for (let y = -110; y <= 110; y += 16) {
    ctx.fillStyle = y % 32 === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(15,23,42,0.22)';
    ctx.fillRect(-140, y, 280, 7);
  }
  ctx.restore();

  // Front half of rings (brighter for foreground 3D extrusion)
  ctx.save();
  ctx.translate(256, 256);
  ctx.rotate(-0.36);
  for (let i = 0; i < 16; i++) {
    const rx = 148 + i * 6.2;
    const ry = 42 + i * 1.9;
    const alpha = 0.35 + Math.sin((i / 15) * Math.PI) * 0.65;
    ctx.strokeStyle =
      i % 4 === 0
        ? `rgba(255, 255, 255, ${alpha})`
        : i % 2 === 0
          ? `rgba(125, 211, 252, ${alpha})`
          : `rgba(253, 186, 116, ${alpha})`;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI);
    ctx.stroke();
  }
  ctx.restore();

  // Orbiting moons
  const moons = [
    { x: 108, y: 126, r: 22, c1: '#ffffff', c2: '#38bdf8' },
    { x: 404, y: 378, r: 16, c1: '#fef08a', c2: '#ec4899' },
    { x: 396, y: 138, r: 10, c1: '#ffffff', c2: '#a855f7' },
  ];
  for (const m of moons) {
    const mg = ctx.createRadialGradient(m.x - m.r * 0.3, m.y - m.r * 0.3, 2, m.x, m.y, m.r);
    mg.addColorStop(0, m.c1);
    mg.addColorStop(0.7, m.c2);
    mg.addColorStop(1, '#09090b');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
    ctx.fill();
  }

  return canvas.toDataURL('image/png');
}

/**
 * 3. Origami Fox — crisp faceted geometric planes with vivid amber/coral depth
 */
function renderOrigamiFox(): string {
  const S = 512;
  const [canvas, ctx] = createCanvas(S);

  const drawPoly = (pts: [number, number][], fill: string | CanvasGradient) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  };

  // Left & Right Ears
  drawPoly([[108, 72], [202, 152], [126, 232]], '#ea580c');
  drawPoly([[122, 98], [186, 156], [136, 206]], '#fde047');
  drawPoly([[404, 72], [310, 152], [386, 232]], '#c2410c');
  drawPoly([[390, 98], [326, 156], [376, 206]], '#fb923c');

  // Forehead crown
  const crownG = ctx.createLinearGradient(256, 128, 256, 240);
  crownG.addColorStop(0, '#fed7aa');
  crownG.addColorStop(0.6, '#f97316');
  crownG.addColorStop(1, '#ea580c');
  drawPoly([[202, 152], [256, 134], [310, 152], [256, 248]], crownG);

  // Upper Cheeks
  drawPoly([[126, 232], [202, 152], [256, 248], [190, 294]], '#fb923c');
  drawPoly([[386, 232], [310, 152], [256, 248], [322, 294]], '#ea580c');

  // Outer Fluff Cheeks (bright white-gold for 3D pop)
  drawPoly([[82, 276], [126, 232], [190, 294], [148, 354]], '#fef3c7');
  drawPoly([[430, 276], [386, 232], [322, 294], [364, 354]], '#fde68a');

  // Lower muzzle sides
  drawPoly([[148, 354], [190, 294], [256, 404]], '#ffffff');
  drawPoly([[364, 354], [322, 294], [256, 404]], '#e2e8f0');

  // Bridge of nose (highest luminance peak)
  const snoutG = ctx.createLinearGradient(256, 248, 256, 404);
  snoutG.addColorStop(0, '#ffffff');
  snoutG.addColorStop(0.5, '#fdba74');
  snoutG.addColorStop(1, '#f97316');
  drawPoly([[190, 294], [256, 248], [322, 294], [256, 392]], snoutG);

  // Glowing cyan eyes
  drawPoly([[166, 248], [212, 242], [204, 266]], '#38bdf8');
  drawPoly([[346, 248], [300, 242], [308, 266]], '#38bdf8');

  // Nose diamond
  drawPoly([[234, 386], [256, 368], [278, 386], [256, 422]], '#ec4899');

  return canvas.toDataURL('image/png');
}

/**
 * 4. Sacred Torus Knot — woven luminous geometric mandala with high 3D relief
 */
function renderSacredMandala(): string {
  const S = 512;
  const [canvas, ctx] = createCanvas(S);

  ctx.save();
  ctx.translate(256, 256);

  const steps = 420;
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const p = 3;
    const q = 5;
    const r = 108 + 56 * Math.cos(q * t);
    const x = r * Math.cos(p * t);
    const y = r * Math.sin(p * t);
    const z = Math.sin(q * t); // -1..1 simulated depth
    const radius = 14 + (z + 1) * 9;

    const hue = (185 + (i / steps) * 150) % 360;
    const light = 38 + (z + 1) * 28;
    const grad = ctx.createRadialGradient(x, y, 1, x, y, radius);
    grad.addColorStop(0, `hsl(${hue}, 95%, ${Math.min(96, light + 20)}%)`);
    grad.addColorStop(0.65, `hsl(${hue}, 90%, ${light}%)`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Central luminous core
  const core = ctx.createRadialGradient(0, 0, 2, 0, 0, 52);
  core.addColorStop(0, '#ffffff');
  core.addColorStop(0.45, '#38bdf8');
  core.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, 0, 52, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  return canvas.toDataURL('image/png');
}

/**
 * 5. Morpho Butterfly — symmetrical iridescent wings with intricate luminance veins
 */
function renderMorphoButterfly(): string {
  const S = 512;
  const [canvas, ctx] = createCanvas(S);

  const drawWingSide = (sign: 1 | -1) => {
    ctx.save();
    ctx.translate(256, 256);
    ctx.scale(sign, 1);

    // Upper wing
    const upG = ctx.createRadialGradient(55, -40, 12, 95, -55, 168);
    upG.addColorStop(0, '#ffffff');
    upG.addColorStop(0.25, '#67e8f9');
    upG.addColorStop(0.55, '#0284c7');
    upG.addColorStop(0.82, '#6366f1');
    upG.addColorStop(1, '#1e1b4b');

    ctx.beginPath();
    ctx.moveTo(8, -14);
    ctx.bezierCurveTo(60, -160, 206, -182, 212, -84);
    ctx.bezierCurveTo(216, -8, 152, 34, 14, 18);
    ctx.closePath();
    ctx.fillStyle = upG;
    ctx.fill();

    // Lower wing
    const loG = ctx.createRadialGradient(48, 55, 8, 86, 80, 140);
    loG.addColorStop(0, '#fef08a');
    loG.addColorStop(0.3, '#38bdf8');
    loG.addColorStop(0.65, '#4f46e5');
    loG.addColorStop(1, '#1e1b4b');

    ctx.beginPath();
    ctx.moveTo(10, 14);
    ctx.bezierCurveTo(138, 22, 178, 108, 118, 168);
    ctx.bezierCurveTo(64, 202, 14, 136, 8, 42);
    ctx.closePath();
    ctx.fillStyle = loG;
    ctx.fill();

    // Luminous wing veins
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 2.6;
    const veins: [number, number, number, number][] = [
      [14, -10, 176, -110],
      [14, -4, 192, -62],
      [14, 2, 170, -14],
      [14, 20, 132, 92],
      [14, 28, 96, 146],
    ];
    for (const [x1, y1, x2, y2] of veins) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo((x1 + x2) * 0.5, (y1 + y2) * 0.5 - 12, x2, y2);
      ctx.stroke();
    }

    // Wing spots
    const spots = [
      { x: 162, y: -96, r: 10 },
      { x: 174, y: -58, r: 9 },
      { x: 152, y: -22, r: 7 },
      { x: 106, y: 128, r: 9 },
    ];
    ctx.fillStyle = '#fef08a';
    for (const sp of spots) {
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Antenna
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(6, -68);
    ctx.quadraticCurveTo(26, -138, 56, -162);
    ctx.stroke();

    ctx.restore();
  };

  drawWingSide(1);
  drawWingSide(-1);

  // Body thorax
  const bodyG = ctx.createLinearGradient(256, 165, 256, 360);
  bodyG.addColorStop(0, '#ffffff');
  bodyG.addColorStop(0.5, '#7dd3fc');
  bodyG.addColorStop(1, '#312e81');
  ctx.fillStyle = bodyG;
  ctx.beginPath();
  ctx.ellipse(256, 260, 14, 92, 0, 0, Math.PI * 2);
  ctx.fill();

  return canvas.toDataURL('image/png');
}

export function generateSampleSequence(): SequenceItem[] {
  return [
    { id: 'sample-bust', name: 'Cyber Bust', dataUrl: renderCyberBust(), width: 512, height: 512, isSample: true },
    { id: 'sample-saturn', name: 'Saturn Cosmos', dataUrl: renderSaturnCosmos(), width: 512, height: 512, isSample: true },
    { id: 'sample-fox', name: 'Origami Fox', dataUrl: renderOrigamiFox(), width: 512, height: 512, isSample: true },
    { id: 'sample-mandala', name: 'Sacred Knot', dataUrl: renderSacredMandala(), width: 512, height: 512, isSample: true },
    { id: 'sample-butterfly', name: 'Morpho Wing', dataUrl: renderMorphoButterfly(), width: 512, height: 512, isSample: true },
  ];
}
