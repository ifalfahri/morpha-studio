export type RenderMode = 'dots' | 'ascii';
export type ViewDimension = '3d' | '2d';
export type DotShape = 'circle' | 'soft' | 'square' | 'ring' | 'diamond' | 'plus';
export type AsciiCharsetId = 'classic' | 'dense' | 'blocks' | 'binary' | 'katakana' | 'minimal' | 'custom';
export type DepthSource = 'luminance' | 'inverse' | 'saturation' | 'radial' | 'depthMap';
export type MorphStyle = 'swirl' | 'scatter' | 'wave' | 'direct';
export type MorphMapping = 'silhouette' | 'grid';
export type HoverMode = 'repel' | 'attract' | 'vortex' | 'ripple' | 'glow';
export type ColorMode = 'original' | 'monochrome' | 'duotone' | 'thermal' | 'matrix' | 'tint';
export type InspectorTab = 'visual' | 'depth' | 'morph' | 'interact' | 'color';
export type ExportTab = 'image' | 'html' | 'ascii' | '3d' | 'prompt';

export interface StudioConfig {
  // Mode & View
  renderMode: RenderMode;
  viewDimension: ViewDimension;

  // Visual & Particles
  density: number; // grid resolution per side: 48..280
  dotShape: DotShape;
  particleSize: number; // 0.4..4.5
  sizeByLuma: number; // 0..1
  lumaThreshold: number; // 0..0.75
  invertLuma: boolean;
  opacity: number; // 0.2..1.0

  // ASCII Settings
  asciiCharsetId: AsciiCharsetId;
  customCharset: string;
  asciiScale: number; // 0.6..2.2
  asciiContrast: number; // 0.5..2.0

  // Depth & 3D
  depthSource: DepthSource;
  depthStrength: number; // 0..3.5
  noiseAmplitude: number; // 0..0.8
  noiseSpeed: number; // 0..2.5
  noiseFrequency: number; // 0.5..4.0
  autoRotate: boolean;
  autoRotateSpeed: number; // -2..2
  cameraFov: number; // 25..75

  // Morphing
  morphStyle: MorphStyle;
  morphMapping: MorphMapping;
  morphDuration: number; // seconds 0.4..4.0
  morphTurbulence: number; // 0..2.5
  autoCycle: boolean;
  cycleHoldDuration: number; // seconds 1.5..10.0

  // Hover & Mouse Interactivity
  hoverEnabled: boolean;
  hoverMode: HoverMode;
  hoverRadius: number; // 0.2..2.2
  hoverStrength: number; // 0..2.5
  hoverDamping: number; // 0.04..0.35
  clickShockwave: boolean;
  hoverGlowBoost: number; // 0..2.0
  asciiScrambleIntensity: number; // 0..1.0
  cursorParallax: boolean;
  parallaxStrength: number; // 0..0.5

  // Color & Post-Processing
  colorMode: ColorMode;
  primaryColor: string;
  secondaryColor: string;
  brightness: number; // 0.4..2.0
  contrast: number; // 0.5..2.0
  saturation: number; // 0..2.0
  hueShift: number; // -180..180
  bloomEnabled: boolean;
  bloomStrength: number; // 0..2.0
  bloomRadius: number; // 0..1.0
  bloomThreshold: number; // 0..1.0
  crtScanlines: number; // 0..1.0
  vignette: number; // 0..1.0
  backgroundColor: string;
  transparentBg: boolean;
}

export interface SequenceItem {
  id: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
  depthMapUrl?: string;
  isSample?: boolean;
}

export interface StudioPreset {
  id: string;
  name: string;
  description: string;
  swatch: [string, string];
  patch: Partial<StudioConfig>;
}

export interface TelemetryStats {
  fps: number;
  particleCount: number;
  activeCount: number;
}
