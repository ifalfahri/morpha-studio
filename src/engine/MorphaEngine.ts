import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { SequenceItem, StudioConfig, TelemetryStats } from '../types/studio';
import { getActiveCharset } from '../data/presets';
import {
  buildGlyphAtlas,
  buildSilhouetteUVs,
  createImageResource,
  type SampledImageResource,
} from '../utils/imageSampler';
import { CRT_VIGNETTE_SHADER, PARTICLE_FRAGMENT_SHADER, PARTICLE_VERTEX_SHADER } from './shaders';

const DOT_SHAPE_MAP: Record<StudioConfig['dotShape'], number> = {
  circle: 0,
  soft: 1,
  square: 2,
  ring: 3,
  diamond: 4,
  plus: 5,
};

const DEPTH_SOURCE_MAP: Record<StudioConfig['depthSource'], number> = {
  luminance: 0,
  inverse: 1,
  saturation: 2,
  radial: 3,
  depthMap: 4,
};

const MORPH_STYLE_MAP: Record<StudioConfig['morphStyle'], number> = {
  swirl: 0,
  scatter: 1,
  wave: 2,
  direct: 3,
};

const HOVER_MODE_MAP: Record<StudioConfig['hoverMode'], number> = {
  repel: 0,
  attract: 1,
  vortex: 2,
  ripple: 3,
  glow: 4,
};

const COLOR_MODE_MAP: Record<StudioConfig['colorMode'], number> = {
  original: 0,
  monochrome: 1,
  duotone: 2,
  thermal: 3,
  matrix: 4,
  tint: 5,
};

export interface MorphaEngineCallbacks {
  onTelemetry?: (stats: TelemetryStats) => void;
  onMorphProgress?: (progress: number, fromIndex: number, toIndex: number) => void;
  onMorphComplete?: (newActiveIndex: number) => void;
}

export class MorphaEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private crtPass: ShaderPass;
  private timer: THREE.Timer;

  private particleGroup: THREE.Group;
  private points: THREE.Points | null = null;
  private material: THREE.ShaderMaterial;
  private geometry: THREE.BufferGeometry | null = null;

  private config: StudioConfig;
  private callbacks: MorphaEngineCallbacks;
  private resourceCache = new Map<string, SampledImageResource>();
  private sequence: SequenceItem[] = [];
  private fromIndex = 0;
  private toIndex = 0;
  private morphProgress = 0;
  private isMorphing = false;
  private manualScrubbing = false;
  private cycleTimer = 0;
  private currentDensity = 0;
  private currentCharset = '';
  private glyphTexture: THREE.CanvasTexture | null = null;
  private fallbackTexture: THREE.DataTexture;

  // Interactive pointer & shockwave state
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2(99, 99);
  private targetMouseWorld = new THREE.Vector3(0, 0, 0);
  private smoothMouseWorld = new THREE.Vector3(0, 0, 0);
  private mouseVel = new THREE.Vector2(0, 0);
  private isPointerOver = false;
  private hoverActiveSmooth = 0;
  private pointerParallaxNDC = new THREE.Vector2(0, 0);
  private smoothParallax = new THREE.Vector2(0, 0);
  private shockwaves: THREE.Vector4[] = [
    new THREE.Vector4(0, 0, 10, 0),
    new THREE.Vector4(0, 0, 10, 0),
    new THREE.Vector4(0, 0, 10, 0),
    new THREE.Vector4(0, 0, 10, 0),
  ];
  private nextShockwaveIdx = 0;
  private pointerDownPos = { x: 0, y: 0 };

  // Webcam state
  private webcamVideo: HTMLVideoElement | null = null;
  private webcamStream: MediaStream | null = null;
  private webcamTexture: THREE.VideoTexture | null = null;
  private webcamActive = false;

  // Telemetry
  private frameCount = 0;
  private fpsAccum = 0;
  private lastTelemetryTime = 0;
  private activeParticleCount = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver | null = null;

  constructor(container: HTMLElement, initialConfig: StudioConfig, callbacks: MorphaEngineCallbacks = {}) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.config.backgroundColor);

    this.camera = new THREE.PerspectiveCamera(this.config.cameraFov, width / height, 0.1, 100);
    this.camera.position.set(0, 0, 4.65);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 1.6;
    this.controls.maxDistance = 14;
    this.controls.enablePan = true;

    this.particleGroup = new THREE.Group();
    this.scene.add(this.particleGroup);

    // 1x1 fallback texture
    this.fallbackTexture = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat);
    this.fallbackTexture.needsUpdate = true;

    // Initial glyph atlas
    this.currentCharset = getActiveCharset(this.config);
    const atlas = buildGlyphAtlas(this.currentCharset);
    this.glyphTexture = atlas.texture;

    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this.renderer.getPixelRatio() },
        uViewportHeight: { value: height },
        uCameraFov: { value: this.config.cameraFov },
        uGridStep: { value: 3.2 / this.config.density },

        uRenderMode: { value: 0 },
        uView2D: { value: 0 },

        uTexA: { value: this.fallbackTexture },
        uTexB: { value: this.fallbackTexture },
        uDepthTexA: { value: this.fallbackTexture },
        uDepthTexB: { value: this.fallbackTexture },
        uHasDepthA: { value: 0 },
        uHasDepthB: { value: 0 },
        uAspectA: { value: 1 },
        uAspectB: { value: 1 },

        uWebcamActive: { value: 0 },
        uWebcamTex: { value: this.fallbackTexture },
        uWebcamAspect: { value: 16 / 9 },

        uMorph: { value: 0 },
        uMorphStyle: { value: 0 },
        uMorphTurbulence: { value: this.config.morphTurbulence },

        uDepthSource: { value: 0 },
        uDepthStrength: { value: this.config.depthStrength },
        uNoiseAmp: { value: this.config.noiseAmplitude },
        uNoiseSpeed: { value: this.config.noiseSpeed },
        uNoiseFreq: { value: this.config.noiseFrequency },

        uParticleSize: { value: this.config.particleSize },
        uSizeByLuma: { value: this.config.sizeByLuma },
        uLumaThreshold: { value: this.config.lumaThreshold },
        uInvertLuma: { value: 0 },
        uOpacity: { value: this.config.opacity },
        uDotShape: { value: 1 },

        uGlyphAtlas: { value: this.glyphTexture },
        uGlyphCount: { value: atlas.count },
        uAsciiScale: { value: this.config.asciiScale },
        uAsciiContrast: { value: this.config.asciiContrast },

        uHoverEnabled: { value: 1 },
        uHoverMode: { value: 0 },
        uMouse: { value: new THREE.Vector3() },
        uMouseVel: { value: new THREE.Vector2() },
        uHoverActive: { value: 0 },
        uHoverRadius: { value: this.config.hoverRadius },
        uHoverStrength: { value: this.config.hoverStrength },
        uHoverGlowBoost: { value: this.config.hoverGlowBoost },
        uAsciiScramble: { value: this.config.asciiScrambleIntensity },
        uShockwaves: { value: this.shockwaves },

        uColorMode: { value: 0 },
        uPrimaryColor: { value: new THREE.Color(this.config.primaryColor) },
        uSecondaryColor: { value: new THREE.Color(this.config.secondaryColor) },
        uBrightness: { value: this.config.brightness },
        uContrast: { value: this.config.contrast },
        uSaturation: { value: this.config.saturation },
        uHueShift: { value: this.config.hueShift },
      },
      vertexShader: PARTICLE_VERTEX_SHADER,
      fragmentShader: PARTICLE_FRAGMENT_SHADER,
    });

    // Post-processing pipeline: RenderPass -> UnrealBloomPass -> CRT/Vignette -> OutputPass
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      this.config.bloomStrength,
      this.config.bloomRadius,
      this.config.bloomThreshold,
    );
    this.composer.addPass(this.bloomPass);

    this.crtPass = new ShaderPass(CRT_VIGNETTE_SHADER);
    this.composer.addPass(this.crtPass);

    this.composer.addPass(new OutputPass());

    this.timer = new THREE.Timer();
    this.timer.connect(document);

    this.rebuildGeometry(this.config.density);
    this.applyConfig(this.config);
    this.bindEvents();

    this.renderer.setAnimationLoop(this.animate);
  }

  private bindEvents() {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerleave', this.handlePointerLeave);
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('resize', this.handleResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }
  }

  private handleResize = () => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.composer.setSize(width, height);
    this.material.uniforms.uViewportHeight.value = height;
    this.material.uniforms.uPixelRatio.value = this.renderer.getPixelRatio();
  };

  private raycastPointerToCloud(clientX: number, clientY: number): THREE.Vector3 | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.pointerNDC.set(ndcX, ndcY);
    this.pointerParallaxNDC.set(ndcX, ndcY);

    this.raycaster.setFromCamera(this.pointerNDC, this.camera);

    // Intersect ray with the particleGroup's local Z=0 plane in world space
    const planeNormal = new THREE.Vector3(0, 0, 1).applyQuaternion(this.particleGroup.quaternion).normalize();
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(planeNormal, this.particleGroup.position);
    const worldHit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(plane, worldHit)) {
      // Transform world hit into particleGroup local space so shader coordinates match accurately
      this.particleGroup.worldToLocal(worldHit);
      return worldHit;
    }
    return null;
  }

  private handlePointerMove = (e: PointerEvent) => {
    this.isPointerOver = true;
    const localHit = this.raycastPointerToCloud(e.clientX, e.clientY);
    if (localHit) {
      this.targetMouseWorld.copy(localHit);
    }
  };

  private handlePointerLeave = () => {
    this.isPointerOver = false;
    this.pointerParallaxNDC.set(0, 0);
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private handlePointerUp = (e: PointerEvent) => {
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    // Trigger shockwave only on clean clicks (not orbit drags)
    if (Math.hypot(dx, dy) < 6 && this.config.clickShockwave) {
      const localHit = this.raycastPointerToCloud(e.clientX, e.clientY);
      if (localHit) {
        this.shockwaves[this.nextShockwaveIdx].set(localHit.x, localHit.y, 0.0, 1.0);
        this.nextShockwaveIdx = (this.nextShockwaveIdx + 1) % this.shockwaves.length;
      }
    }
  };

  private rebuildGeometry(density: number) {
    const d = Math.max(32, Math.min(280, Math.round(density)));
    if (this.currentDensity === d && this.geometry) return;
    this.currentDensity = d;

    const total = d * d;
    const positions = new Float32Array(total * 3);
    const gridUvs = new Float32Array(total * 2);
    const uvA = new Float32Array(total * 2);
    const uvB = new Float32Array(total * 2);
    const rands = new Float32Array(total * 3);

    // Deterministic pseudo-random generator for stable visual appearance
    let seed = 1337;
    const nextRand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    let pIdx = 0;
    let uvIdx = 0;
    let rIdx = 0;
    for (let y = 0; y < d; y++) {
      const v = 1 - (y + 0.5) / d;
      for (let x = 0; x < d; x++) {
        const u = (x + 0.5) / d;
        positions[pIdx++] = (u - 0.5) * 3.2;
        positions[pIdx++] = (v - 0.5) * 3.2;
        positions[pIdx++] = 0;

        gridUvs[uvIdx] = u;
        uvA[uvIdx] = u;
        uvB[uvIdx] = u;
        uvIdx++;

        gridUvs[uvIdx] = v;
        uvA[uvIdx] = v;
        uvB[uvIdx] = v;
        uvIdx++;

        rands[rIdx++] = nextRand();
        rands[rIdx++] = nextRand();
        rands[rIdx++] = nextRand();
      }
    }

    if (this.geometry) {
      this.geometry.dispose();
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('aGridUv', new THREE.BufferAttribute(gridUvs, 2));
    geom.setAttribute('aUvA', new THREE.BufferAttribute(uvA, 2));
    geom.setAttribute('aUvB', new THREE.BufferAttribute(uvB, 2));
    geom.setAttribute('aRand', new THREE.BufferAttribute(rands, 3));
    geom.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 6);

    this.geometry = geom;
    this.material.uniforms.uGridStep.value = 3.2 / d;

    if (this.points) {
      this.points.geometry = geom;
    } else {
      this.points = new THREE.Points(geom, this.material);
      this.points.frustumCulled = false;
      this.particleGroup.add(this.points);
    }

    this.activeParticleCount = total;
    void this.syncImageAttributes();
  }

  public async setSequence(items: SequenceItem[], activeIndex: number) {
    this.sequence = items;
    const safeIdx = Math.max(0, Math.min(activeIndex, Math.max(0, items.length - 1)));

    // Preload active & next items into cache
    const validIds = new Set(items.map((it) => `${it.id}::${it.depthMapUrl || ''}`));
    for (const [key, res] of this.resourceCache.entries()) {
      if (!validIds.has(key)) {
        res.texture.dispose();
        res.depthTexture?.dispose();
        this.resourceCache.delete(key);
      }
    }

    if (items.length === 0) return;

    await Promise.all(items.map((item) => this.ensureResource(item)));

    if (!this.isMorphing) {
      this.fromIndex = safeIdx;
      this.toIndex = safeIdx;
      this.morphProgress = 0;
      this.material.uniforms.uMorph.value = 0;
    } else {
      this.fromIndex = Math.min(this.fromIndex, items.length - 1);
      this.toIndex = Math.min(this.toIndex, items.length - 1);
    }

    await this.syncImageAttributes();
  }

  private async ensureResource(item: SequenceItem): Promise<SampledImageResource> {
    const key = `${item.id}::${item.depthMapUrl || ''}`;
    const existing = this.resourceCache.get(key);
    if (existing) return existing;
    const loaded = await createImageResource(item.dataUrl, item.depthMapUrl);
    this.resourceCache.set(key, loaded);
    return loaded;
  }

  public async getResourceForItem(item: SequenceItem): Promise<SampledImageResource> {
    return this.ensureResource(item);
  }

  private getCachedResource(item: SequenceItem): SampledImageResource | null {
    return this.resourceCache.get(`${item.id}::${item.depthMapUrl || ''}`) ?? null;
  }

  private applyImageAttributes(resA: SampledImageResource, resB: SampledImageResource) {
    if (!this.geometry) return;

    this.material.uniforms.uTexA.value = resA.texture;
    this.material.uniforms.uTexB.value = resB.texture;
    this.material.uniforms.uAspectA.value = resA.aspect;
    this.material.uniforms.uAspectB.value = resB.aspect;

    this.material.uniforms.uDepthTexA.value = resA.depthTexture ?? this.fallbackTexture;
    this.material.uniforms.uDepthTexB.value = resB.depthTexture ?? this.fallbackTexture;
    this.material.uniforms.uHasDepthA.value = resA.depthTexture ? 1 : 0;
    this.material.uniforms.uHasDepthB.value = resB.depthTexture ? 1 : 0;

    const mode = this.config.morphMapping;
    const mapA = buildSilhouetteUVs(resA, this.currentDensity, mode, 0.04);
    const mapB = buildSilhouetteUVs(resB, this.currentDensity, mode, 0.04);

    const attrA = this.geometry.getAttribute('aUvA') as THREE.BufferAttribute;
    const attrB = this.geometry.getAttribute('aUvB') as THREE.BufferAttribute;
    (attrA.array as Float32Array).set(mapA.uvs);
    (attrB.array as Float32Array).set(mapB.uvs);
    attrA.needsUpdate = true;
    attrB.needsUpdate = true;

    this.activeParticleCount = Math.round((mapA.activeCount + mapB.activeCount) * 0.5);
  }

  private async syncImageAttributes() {
    if (!this.geometry || this.sequence.length === 0) return;
    const itemA = this.sequence[this.fromIndex] || this.sequence[0];
    const itemB = this.sequence[this.toIndex] || itemA;
    if (!itemA || !itemB) return;

    const cachedA = this.getCachedResource(itemA);
    const cachedB = this.getCachedResource(itemB);
    if (cachedA && cachedB) {
      this.applyImageAttributes(cachedA, cachedB);
      return;
    }

    const [resA, resB] = await Promise.all([this.ensureResource(itemA), this.ensureResource(itemB)]);
    this.applyImageAttributes(resA, resB);
  }

  public async morphTo(targetIndex: number) {
    if (this.sequence.length === 0) return;
    const clamped = ((targetIndex % this.sequence.length) + this.sequence.length) % this.sequence.length;
    if (clamped === this.toIndex && !this.isMorphing && this.morphProgress === 0) {
      if (clamped === this.fromIndex) return;
    }

    // If currently mid-morph, snap source to whichever side is closer
    if (this.isMorphing) {
      this.fromIndex = this.morphProgress >= 0.5 ? this.toIndex : this.fromIndex;
    }
    this.toIndex = clamped;
    this.morphProgress = 0;
    this.isMorphing = true;
    this.manualScrubbing = false;
    this.cycleTimer = 0;

    await this.syncImageAttributes();
    this.callbacks.onMorphProgress?.(0, this.fromIndex, this.toIndex);
  }

  public setManualMorph(progress: number, fromIdx: number, toIdx: number) {
    if (this.sequence.length < 2) return;
    const needsSync = this.fromIndex !== fromIdx || this.toIndex !== toIdx;
    this.fromIndex = fromIdx;
    this.toIndex = toIdx;
    this.morphProgress = Math.max(0, Math.min(1, progress));
    this.isMorphing = false;
    this.manualScrubbing = true;
    this.material.uniforms.uMorph.value = this.morphProgress;
    if (needsSync) {
      void this.syncImageAttributes();
    }
  }

  public applyConfig(next: StudioConfig) {
    const prevDensity = this.config.density;
    const prevMapping = this.config.morphMapping;
    const prevView = this.config.viewDimension;
    this.config = { ...next };

    if (next.density !== prevDensity) {
      this.rebuildGeometry(next.density);
    }
    if (next.morphMapping !== prevMapping) {
      void this.syncImageAttributes();
    }

    // Rebuild ASCII glyph atlas only if charset changed
    const nextCharset = getActiveCharset(next);
    if (nextCharset !== this.currentCharset) {
      this.currentCharset = nextCharset;
      const atlas = buildGlyphAtlas(nextCharset);
      this.glyphTexture?.dispose();
      this.glyphTexture = atlas.texture;
      this.material.uniforms.uGlyphAtlas.value = atlas.texture;
      this.material.uniforms.uGlyphCount.value = atlas.count;
    }

    // View 2D / 3D switch smooth camera alignment
    if (next.viewDimension !== prevView && next.viewDimension === '2d') {
      this.resetCamera();
    }
    this.controls.enableRotate = next.viewDimension === '3d';
    this.controls.autoRotate = next.autoRotate && next.viewDimension === '3d';
    this.controls.autoRotateSpeed = next.autoRotateSpeed * 2.0;

    if (Math.abs(this.camera.fov - next.cameraFov) > 0.05) {
      this.camera.fov = next.cameraFov;
      this.camera.updateProjectionMatrix();
    }

    // Background & transparency
    if (next.transparentBg) {
      this.scene.background = null;
      this.renderer.setClearColor(0x000000, 0);
    } else {
      this.scene.background = new THREE.Color(next.backgroundColor);
      this.renderer.setClearColor(new THREE.Color(next.backgroundColor), 1);
    }

    // Update shader uniforms
    const u = this.material.uniforms;
    u.uCameraFov.value = next.cameraFov;
    u.uRenderMode.value = next.renderMode === 'ascii' ? 1 : 0;
    u.uView2D.value = next.viewDimension === '2d' ? 1.0 : 0.0;
    u.uDotShape.value = DOT_SHAPE_MAP[next.dotShape];
    u.uParticleSize.value = next.particleSize;
    u.uSizeByLuma.value = next.sizeByLuma;
    u.uLumaThreshold.value = next.lumaThreshold;
    u.uInvertLuma.value = next.invertLuma ? 1.0 : 0.0;
    u.uOpacity.value = next.opacity;
    u.uAsciiScale.value = next.asciiScale;
    u.uAsciiContrast.value = next.asciiContrast;

    u.uDepthSource.value = DEPTH_SOURCE_MAP[next.depthSource];
    u.uDepthStrength.value = next.depthStrength;
    u.uNoiseAmp.value = next.noiseAmplitude;
    u.uNoiseSpeed.value = next.noiseSpeed;
    u.uNoiseFreq.value = next.noiseFrequency;

    u.uMorphStyle.value = MORPH_STYLE_MAP[next.morphStyle];
    u.uMorphTurbulence.value = next.morphTurbulence;

    u.uHoverEnabled.value = next.hoverEnabled ? 1.0 : 0.0;
    u.uHoverMode.value = HOVER_MODE_MAP[next.hoverMode];
    u.uHoverRadius.value = next.hoverRadius;
    u.uHoverStrength.value = next.hoverStrength;
    u.uHoverGlowBoost.value = next.hoverGlowBoost;
    u.uAsciiScramble.value = next.asciiScrambleIntensity;

    u.uColorMode.value = COLOR_MODE_MAP[next.colorMode];
    u.uPrimaryColor.value.set(next.primaryColor);
    u.uSecondaryColor.value.set(next.secondaryColor);
    u.uBrightness.value = next.brightness;
    u.uContrast.value = next.contrast;
    u.uSaturation.value = next.saturation;
    u.uHueShift.value = next.hueShift;

    // Post-processing parameters
    this.bloomPass.enabled = next.bloomEnabled && !next.transparentBg;
    this.bloomPass.strength = next.bloomStrength;
    this.bloomPass.radius = next.bloomRadius;
    this.bloomPass.threshold = next.bloomThreshold;

    this.crtPass.uniforms.uScanlines.value = next.crtScanlines;
    this.crtPass.uniforms.uVignette.value = next.vignette;
    this.crtPass.enabled = (next.crtScanlines > 0.005 || next.vignette > 0.005) && !next.transparentBg;
  }

  public resetCamera() {
    this.camera.position.set(0, 0, 4.65);
    this.controls.target.set(0, 0, 0);
    this.particleGroup.rotation.set(0, 0, 0);
    this.controls.update();
  }

  public async startWebcam(): Promise<void> {
    if (this.webcamActive) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Camera access is not supported in this browser.');
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
      audio: false,
    });
    const video = document.createElement('video');
    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;
    await video.play();

    const tex = new THREE.VideoTexture(video);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;

    this.webcamStream = stream;
    this.webcamVideo = video;
    this.webcamTexture = tex;
    this.webcamActive = true;

    this.material.uniforms.uWebcamTex.value = tex;
    this.material.uniforms.uWebcamAspect.value =
      video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 4 / 3;
    this.material.uniforms.uWebcamActive.value = 1.0;
  }

  public stopWebcam() {
    this.webcamActive = false;
    this.material.uniforms.uWebcamActive.value = 0.0;
    this.material.uniforms.uWebcamTex.value = this.fallbackTexture;
    if (this.webcamTexture) {
      this.webcamTexture.dispose();
      this.webcamTexture = null;
    }
    if (this.webcamStream) {
      this.webcamStream.getTracks().forEach((t) => t.stop());
      this.webcamStream = null;
    }
    if (this.webcamVideo) {
      this.webcamVideo.srcObject = null;
      this.webcamVideo = null;
    }
  }

  public captureWebcamSnapshot(): { dataUrl: string; width: number; height: number } | null {
    if (!this.webcamVideo || !this.webcamActive) return null;
    const w = this.webcamVideo.videoWidth || 640;
    const h = this.webcamVideo.videoHeight || 480;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    // Mirror horizontally to match live preview
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(this.webcamVideo, 0, 0, w, h);
    return { dataUrl: canvas.toDataURL('image/png'), width: w, height: h };
  }

  /**
   * Captures a high-resolution PNG or WebP snapshot (1x–4x) with optional transparent background.
   */
  public captureHighResImage(options: {
    scale: number;
    format: 'png' | 'webp';
    transparent: boolean;
  }): string {
    const origWidth = Math.max(1, this.container.clientWidth);
    const origHeight = Math.max(1, this.container.clientHeight);
    const origPr = this.renderer.getPixelRatio();
    const origBg = this.scene.background;

    const targetPr = Math.min(4, Math.max(1, options.scale));
    this.renderer.setPixelRatio(targetPr);
    this.renderer.setSize(origWidth, origHeight, false);
    this.composer.setPixelRatio(targetPr);
    this.composer.setSize(origWidth, origHeight);
    this.material.uniforms.uPixelRatio.value = targetPr;

    if (options.transparent) {
      this.scene.background = null;
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.render(this.scene, this.camera);
    } else {
      this.scene.background = new THREE.Color(this.config.backgroundColor);
      this.renderer.setClearColor(new THREE.Color(this.config.backgroundColor), 1);
      if (this.bloomPass.enabled || this.crtPass.enabled) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
    }

    const mime = options.format === 'webp' ? 'image/webp' : 'image/png';
    const dataUrl = this.renderer.domElement.toDataURL(mime, 0.95);

    // Restore viewport cleanly
    this.scene.background = origBg;
    if (this.config.transparentBg) {
      this.renderer.setClearColor(0x000000, 0);
    } else {
      this.renderer.setClearColor(new THREE.Color(this.config.backgroundColor), 1);
    }
    this.renderer.setPixelRatio(origPr);
    this.renderer.setSize(origWidth, origHeight, false);
    this.composer.setPixelRatio(origPr);
    this.composer.setSize(origWidth, origHeight);
    this.material.uniforms.uPixelRatio.value = origPr;

    return dataUrl;
  }

  public getCurrentMorphIndices() {
    return { fromIndex: this.fromIndex, toIndex: this.toIndex, progress: this.morphProgress };
  }

  private animate = () => {
    if (this.disposed) return;

    this.timer.update();
    const dt = Math.min(0.05, this.timer.getDelta());
    const elapsed = this.timer.getElapsed();

    // Update morph timeline
    if (this.isMorphing && !this.webcamActive) {
      const dur = Math.max(0.2, this.config.morphDuration);
      this.morphProgress += dt / dur;
      if (this.morphProgress >= 1) {
        this.morphProgress = 0;
        this.isMorphing = false;
        this.fromIndex = this.toIndex;
        this.material.uniforms.uMorph.value = 0;
        void this.syncImageAttributes();
        this.callbacks.onMorphProgress?.(0, this.fromIndex, this.toIndex);
        this.callbacks.onMorphComplete?.(this.fromIndex);
      } else {
        this.material.uniforms.uMorph.value = this.morphProgress;
        this.callbacks.onMorphProgress?.(this.morphProgress, this.fromIndex, this.toIndex);
      }
    } else if (this.config.autoCycle && !this.manualScrubbing && !this.webcamActive && this.sequence.length > 1) {
      this.cycleTimer += dt;
      if (this.cycleTimer >= this.config.cycleHoldDuration) {
        this.cycleTimer = 0;
        void this.morphTo((this.fromIndex + 1) % this.sequence.length);
      }
    }

    // Spring-damped pointer tracking & velocity
    const damping = Math.min(0.45, Math.max(0.03, this.config.hoverDamping));
    const prevX = this.smoothMouseWorld.x;
    const prevY = this.smoothMouseWorld.y;
    this.smoothMouseWorld.lerp(this.targetMouseWorld, damping);
    this.mouseVel.set(
      THREE.MathUtils.clamp((this.smoothMouseWorld.x - prevX) * 14, -1.5, 1.5),
      THREE.MathUtils.clamp((this.smoothMouseWorld.y - prevY) * 14, -1.5, 1.5),
    );
    const targetHover = this.isPointerOver ? 1.0 : 0.0;
    this.hoverActiveSmooth += (targetHover - this.hoverActiveSmooth) * damping;

    // Subtle cursor tilt parallax
    if (this.config.cursorParallax && this.config.viewDimension === '3d') {
      this.smoothParallax.lerp(this.pointerParallaxNDC, 0.06);
      this.particleGroup.rotation.y = this.smoothParallax.x * this.config.parallaxStrength;
      this.particleGroup.rotation.x = -this.smoothParallax.y * this.config.parallaxStrength;
    } else {
      this.particleGroup.rotation.x *= 0.9;
      this.particleGroup.rotation.y *= 0.9;
    }

    // Advance click shockwaves
    for (let i = 0; i < this.shockwaves.length; i++) {
      if (this.shockwaves[i].w > 0.001) {
        this.shockwaves[i].z += dt;
        if (this.shockwaves[i].z > 2.3) {
          this.shockwaves[i].w = 0;
        }
      }
    }

    // Push per-frame uniforms
    const u = this.material.uniforms;
    u.uTime.value = elapsed;
    u.uMouse.value.copy(this.smoothMouseWorld);
    u.uMouseVel.value.copy(this.mouseVel);
    u.uHoverActive.value = this.hoverActiveSmooth;
    this.crtPass.uniforms.uTime.value = elapsed;

    this.controls.update();

    // Render with composer unless transparent background requires direct alpha output
    if (this.config.transparentBg || (!this.bloomPass.enabled && !this.crtPass.enabled)) {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.composer.render();
    }

    // Telemetry callback (~3Hz)
    this.frameCount++;
    this.fpsAccum += dt;
    if (elapsed - this.lastTelemetryTime > 0.35) {
      const fps = this.fpsAccum > 0 ? Math.round(this.frameCount / this.fpsAccum) : 60;
      this.callbacks.onTelemetry?.({
        fps: Math.min(144, fps),
        particleCount: this.currentDensity * this.currentDensity,
        activeCount: this.activeParticleCount,
      });
      this.frameCount = 0;
      this.fpsAccum = 0;
      this.lastTelemetryTime = elapsed;
    }
  };

  public dispose() {
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.stopWebcam();

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerleave', this.handlePointerLeave);
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    this.controls.dispose();
    this.geometry?.dispose();
    this.material.dispose();
    this.glyphTexture?.dispose();
    this.fallbackTexture.dispose();
    for (const res of this.resourceCache.values()) {
      res.texture.dispose();
      res.depthTexture?.dispose();
    }
    this.resourceCache.clear();
    this.composer.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
