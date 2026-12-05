import React, { useRef } from 'react';
import { Badge, Button, Input, Select, Tabs } from '@cloudflare/kumo';
import {
  CubeIcon,
  CursorClickIcon,
  PaletteIcon,
  ShuffleIcon,
  SlidersHorizontalIcon,
  UploadSimpleIcon,
  XIcon,
} from '@phosphor-icons/react';
import { ASCII_CHARSETS } from '../data/presets';
import type {
  AsciiCharsetId,
  ColorMode,
  DepthSource,
  DotShape,
  HoverMode,
  InspectorTab,
  MorphStyle,
  SequenceItem,
  StudioConfig,
} from '../types/studio';
import { ChoiceGrid, ColorRow, SectionGroup, SliderRow, ToggleRow } from './ControlPrimitives';

interface InspectorPanelProps {
  config: StudioConfig;
  activeTab: InspectorTab;
  collapsed: boolean;
  activeItem: SequenceItem | undefined;
  morphProgress: number;
  onTabChange: (tab: InspectorTab) => void;
  onChange: (patch: Partial<StudioConfig>) => void;
  onManualMorph: (progress: number) => void;
  onUploadDepthMap: (file: File) => void;
  onClearDepthMap: () => void;
}

const DOT_SHAPES: { id: DotShape; label: string }[] = [
  { id: 'circle', label: 'Circle' },
  { id: 'soft', label: 'Soft Orb' },
  { id: 'square', label: 'Square' },
  { id: 'ring', label: 'Ring' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'plus', label: 'Cross +' },
];

const DEPTH_SOURCES: { id: DepthSource; label: string }[] = [
  { id: 'luminance', label: 'Luminance' },
  { id: 'inverse', label: 'Inverse' },
  { id: 'saturation', label: 'Saturation' },
  { id: 'radial', label: 'Radial' },
  { id: 'depthMap', label: 'Depth Map' },
];

const MORPH_STYLES: { id: MorphStyle; label: string }[] = [
  { id: 'swirl', label: 'Swirl Vortex' },
  { id: 'scatter', label: '3D Scatter' },
  { id: 'wave', label: 'Wave Sweep' },
  { id: 'direct', label: 'Direct Blend' },
];

const HOVER_MODES: { id: HoverMode; label: string }[] = [
  { id: 'repel', label: 'Repel Push' },
  { id: 'attract', label: 'Attract Pull' },
  { id: 'vortex', label: 'Vortex Swirl' },
  { id: 'ripple', label: 'Wave Ripple' },
  { id: 'glow', label: 'Glow & Glitch' },
];

const COLOR_MODES: { id: ColorMode; label: string }[] = [
  { id: 'original', label: 'Original' },
  { id: 'monochrome', label: 'Mono' },
  { id: 'duotone', label: 'Duotone' },
  { id: 'thermal', label: 'Thermal' },
  { id: 'matrix', label: 'Matrix' },
  { id: 'tint', label: 'Tint' },
];

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  config,
  activeTab,
  collapsed,
  activeItem,
  morphProgress,
  onTabChange,
  onChange,
  onManualMorph,
  onUploadDepthMap,
  onClearDepthMap,
}) => {
  const depthInputRef = useRef<HTMLInputElement>(null);

  if (collapsed) return null;

  return (
    <aside
      aria-label="Studio Inspector"
      className="flex h-full w-[348px] shrink-0 flex-col border-l border-kumo-hairline bg-kumo-elevated"
    >
      <div className="border-b border-kumo-hairline bg-kumo-base px-3 py-2.5">
        <Tabs
          variant="segmented"
          size="sm"
          value={activeTab}
          onValueChange={(v) => onTabChange(v as InspectorTab)}
          className="w-full"
          listClassName="w-full grid grid-cols-5"
          tabs={[
            {
              value: 'visual',
              label: (
                <span className="inline-flex items-center gap-1">
                  <SlidersHorizontalIcon size={13} />
                  <span>Visual</span>
                </span>
              ),
            },
            {
              value: 'depth',
              label: (
                <span className="inline-flex items-center gap-1">
                  <CubeIcon size={13} />
                  <span>Depth</span>
                </span>
              ),
            },
            {
              value: 'morph',
              label: (
                <span className="inline-flex items-center gap-1">
                  <ShuffleIcon size={13} />
                  <span>Morph</span>
                </span>
              ),
            },
            {
              value: 'interact',
              label: (
                <span className="inline-flex items-center gap-1">
                  <CursorClickIcon size={13} />
                  <span>Hover</span>
                </span>
              ),
            },
            {
              value: 'color',
              label: (
                <span className="inline-flex items-center gap-1">
                  <PaletteIcon size={13} />
                  <span>Color</span>
                </span>
              ),
            },
          ]}
        />
      </div>

      <div className="kumo-scroller flex flex-1 flex-col gap-3.5 overflow-y-auto p-3.5">
        {activeTab === 'visual' && (
          <>
            <SectionGroup
              title="Sampling & Density"
              right={
                <Badge
                  variant="secondary"
                  className="px-2.5 py-1 font-mono text-[11px] font-medium normal-case leading-none"
                >
                  {(config.density * config.density / 1000).toFixed(1)}k pts
                </Badge>
              }
            >
              <SliderRow
                label="Grid Density"
                value={config.density}
                min={48}
                max={260}
                step={2}
                format={(v) => `${Math.round(v)}×${Math.round(v)}`}
                onChange={(density) => onChange({ density })}
              />
              <SliderRow
                label="Luma Threshold"
                value={config.lumaThreshold}
                min={0}
                max={0.7}
                step={0.01}
                onChange={(lumaThreshold) => onChange({ lumaThreshold })}
              />
              <SliderRow
                label="Opacity"
                value={config.opacity}
                min={0.2}
                max={1.0}
                step={0.02}
                onChange={(opacity) => onChange({ opacity })}
              />
              <ToggleRow
                label="Invert Luminance"
                checked={config.invertLuma}
                onChange={(invertLuma) => onChange({ invertLuma })}
              />
            </SectionGroup>

            {config.renderMode === 'dots' ? (
              <SectionGroup title="3D Dot Geometry">
                <ChoiceGrid
                  options={DOT_SHAPES}
                  value={config.dotShape}
                  columns={3}
                  onChange={(dotShape) => onChange({ dotShape })}
                />
                <SliderRow
                  label="Dot Size"
                  value={config.particleSize}
                  min={0.5}
                  max={4.2}
                  step={0.05}
                  onChange={(particleSize) => onChange({ particleSize })}
                />
                <SliderRow
                  label="Size by Brightness"
                  value={config.sizeByLuma}
                  min={0}
                  max={1}
                  step={0.02}
                  onChange={(sizeByLuma) => onChange({ sizeByLuma })}
                />
              </SectionGroup>
            ) : (
              <SectionGroup title="WebGL ASCII Glyphs">
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-kumo-default">Character Set</span>
                  <Select
                    size="sm"
                    aria-label="ASCII Character Set"
                    value={config.asciiCharsetId}
                    onValueChange={(val) => {
                      if (val) onChange({ asciiCharsetId: val as AsciiCharsetId });
                    }}
                  >
                    {Object.entries(ASCII_CHARSETS).map(([id, item]) => (
                      <Select.Option key={id} value={id}>
                        {item.label} ({item.chars.slice(0, 10)})
                      </Select.Option>
                    ))}
                    <Select.Option value="custom">Custom Characters</Select.Option>
                  </Select>
                </div>

                {config.asciiCharsetId === 'custom' && (
                  <Input
                    size="sm"
                    label="Custom Ramp (dark → bright)"
                    value={config.customCharset}
                    onChange={(e) => onChange({ customCharset: e.target.value })}
                    placeholder=" .:-=+*#%@"
                    className="font-mono"
                  />
                )}

                <SliderRow
                  label="Glyph Scale"
                  value={config.asciiScale}
                  min={0.65}
                  max={2.2}
                  step={0.05}
                  onChange={(asciiScale) => onChange({ asciiScale })}
                />
                <SliderRow
                  label="Glyph Ramp Contrast"
                  value={config.asciiContrast}
                  min={0.5}
                  max={2.0}
                  step={0.05}
                  onChange={(asciiContrast) => onChange({ asciiContrast })}
                />
              </SectionGroup>
            )}
          </>
        )}

        {activeTab === 'depth' && (
          <>
            <SectionGroup
              title="3D Depth Projection"
              right={
                activeItem?.depthMapUrl ? (
                  <Badge variant="success" appearance="dot" className="px-2.5 py-1 normal-case leading-none">
                    Map Active
                  </Badge>
                ) : null
              }
            >
              <ChoiceGrid
                options={DEPTH_SOURCES}
                value={config.depthSource}
                columns={2}
                onChange={(depthSource) => onChange({ depthSource })}
              />
              <SliderRow
                label="Z-Extrusion Depth"
                value={config.depthStrength}
                min={0}
                max={3.5}
                step={0.05}
                onChange={(depthStrength) => onChange({ depthStrength })}
              />

              <input
                ref={depthInputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadDepthMap(f);
                  e.target.value = '';
                }}
              />
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="secondary"
                  icon={UploadSimpleIcon}
                  className="flex-1"
                  onClick={() => depthInputRef.current?.click()}
                >
                  {activeItem?.depthMapUrl ? 'Replace Depth Map' : 'Upload Depth Map'}
                </Button>
                {activeItem?.depthMapUrl && (
                  <Button
                    size="sm"
                    variant="secondary-destructive"
                    shape="square"
                    icon={XIcon}
                    aria-label="Remove depth map"
                    onClick={onClearDepthMap}
                  />
                )}
              </div>
            </SectionGroup>

            <SectionGroup title="3D Organic Noise & Drift">
              <SliderRow
                label="Noise Amplitude"
                value={config.noiseAmplitude}
                min={0}
                max={0.6}
                step={0.01}
                onChange={(noiseAmplitude) => onChange({ noiseAmplitude })}
              />
              <SliderRow
                label="Drift Speed"
                value={config.noiseSpeed}
                min={0}
                max={2.4}
                step={0.05}
                onChange={(noiseSpeed) => onChange({ noiseSpeed })}
              />
              <SliderRow
                label="Noise Frequency"
                value={config.noiseFrequency}
                min={0.4}
                max={4.0}
                step={0.1}
                onChange={(noiseFrequency) => onChange({ noiseFrequency })}
              />
            </SectionGroup>

            <SectionGroup title="Camera">
              <SliderRow
                label="Field of View (FOV)"
                value={config.cameraFov}
                min={25}
                max={75}
                step={1}
                unit="°"
                onChange={(cameraFov) => onChange({ cameraFov })}
              />
              <ToggleRow
                label="Auto-Rotate 3D Orbit"
                checked={config.autoRotate}
                onChange={(autoRotate) => onChange({ autoRotate })}
              />
              {config.autoRotate && (
                <SliderRow
                  label="Orbit Speed"
                  value={config.autoRotateSpeed}
                  min={-2.0}
                  max={2.0}
                  step={0.05}
                  onChange={(autoRotateSpeed) => onChange({ autoRotateSpeed })}
                />
              )}
            </SectionGroup>
          </>
        )}

        {activeTab === 'morph' && (
          <>
            <SectionGroup title="Transition Choreography">
              <ChoiceGrid
                options={MORPH_STYLES}
                value={config.morphStyle}
                columns={2}
                onChange={(morphStyle) => onChange({ morphStyle })}
              />

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-kumo-default">Particle Mapping</span>
                <Tabs
                  variant="segmented"
                  size="sm"
                  value={config.morphMapping}
                  onValueChange={(v) => onChange({ morphMapping: v as StudioConfig['morphMapping'] })}
                  listClassName="w-full grid grid-cols-2"
                  tabs={[
                    { value: 'silhouette', label: 'Silhouette Flow' },
                    { value: 'grid', label: 'Grid Lock' },
                  ]}
                />
              </div>

              <SliderRow
                label="Manual Morph Scrubber"
                value={morphProgress}
                min={0}
                max={1}
                step={0.005}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={onManualMorph}
              />
              <SliderRow
                label="Morph Duration"
                value={config.morphDuration}
                min={0.4}
                max={4.0}
                step={0.1}
                unit="s"
                onChange={(morphDuration) => onChange({ morphDuration })}
              />
              <SliderRow
                label="Transition Turbulence"
                value={config.morphTurbulence}
                min={0}
                max={2.4}
                step={0.05}
                onChange={(morphTurbulence) => onChange({ morphTurbulence })}
              />
            </SectionGroup>

            <SectionGroup title="Sequence Auto-Cycle">
              <ToggleRow
                label="Auto-Cycle Playlist"
                checked={config.autoCycle}
                onChange={(autoCycle) => onChange({ autoCycle })}
              />
              <SliderRow
                label="Hold Between Morphs"
                value={config.cycleHoldDuration}
                min={1.2}
                max={10}
                step={0.2}
                unit="s"
                onChange={(cycleHoldDuration) => onChange({ cycleHoldDuration })}
              />
            </SectionGroup>
          </>
        )}

        {activeTab === 'interact' && (
          <>
            <SectionGroup title="Hover Field Physics">
              <ToggleRow
                label="Enable Hover Physics"
                checked={config.hoverEnabled}
                onChange={(hoverEnabled) => onChange({ hoverEnabled })}
              />
              <ChoiceGrid
                options={HOVER_MODES}
                value={config.hoverMode}
                columns={2}
                onChange={(hoverMode) => onChange({ hoverMode })}
              />
              <SliderRow
                label="Hover Radius"
                value={config.hoverRadius}
                min={0.2}
                max={2.2}
                step={0.05}
                onChange={(hoverRadius) => onChange({ hoverRadius })}
              />
              <SliderRow
                label="Force Strength"
                value={config.hoverStrength}
                min={0}
                max={2.4}
                step={0.05}
                onChange={(hoverStrength) => onChange({ hoverStrength })}
              />
              <SliderRow
                label="Spring Return Speed"
                value={config.hoverDamping}
                min={0.04}
                max={0.35}
                step={0.01}
                onChange={(hoverDamping) => onChange({ hoverDamping })}
              />
            </SectionGroup>

            <SectionGroup title="Shockwave, Glitch & Parallax">
              <ToggleRow
                label="Click 3D Shockwave"
                checked={config.clickShockwave}
                onChange={(clickShockwave) => onChange({ clickShockwave })}
              />
              <SliderRow
                label="Hover Glow & Scale Boost"
                value={config.hoverGlowBoost}
                min={0}
                max={1.8}
                step={0.05}
                onChange={(hoverGlowBoost) => onChange({ hoverGlowBoost })}
              />
              <SliderRow
                label="ASCII Hover Scramble"
                value={config.asciiScrambleIntensity}
                min={0}
                max={1.0}
                step={0.05}
                onChange={(asciiScrambleIntensity) => onChange({ asciiScrambleIntensity })}
              />
              <ToggleRow
                label="Cursor Tilt Parallax"
                checked={config.cursorParallax}
                onChange={(cursorParallax) => onChange({ cursorParallax })}
              />
              {config.cursorParallax && (
                <SliderRow
                  label="Parallax Tilt Amount"
                  value={config.parallaxStrength}
                  min={0}
                  max={0.45}
                  step={0.02}
                  onChange={(parallaxStrength) => onChange({ parallaxStrength })}
                />
              )}
            </SectionGroup>
          </>
        )}

        {activeTab === 'color' && (
          <>
            <SectionGroup title="Color Palette & Grading">
              <ChoiceGrid
                options={COLOR_MODES}
                value={config.colorMode}
                columns={3}
                onChange={(colorMode) => onChange({ colorMode })}
              />
              {(config.colorMode === 'monochrome' ||
                config.colorMode === 'duotone' ||
                config.colorMode === 'tint') && (
                <ColorRow
                  label="Primary Color"
                  value={config.primaryColor}
                  onChange={(primaryColor) => onChange({ primaryColor })}
                />
              )}
              {config.colorMode === 'duotone' && (
                <ColorRow
                  label="Highlight Color"
                  value={config.secondaryColor}
                  onChange={(secondaryColor) => onChange({ secondaryColor })}
                />
              )}
              <SliderRow
                label="Brightness"
                value={config.brightness}
                min={0.4}
                max={2.0}
                step={0.02}
                onChange={(brightness) => onChange({ brightness })}
              />
              <SliderRow
                label="Contrast"
                value={config.contrast}
                min={0.5}
                max={2.0}
                step={0.02}
                onChange={(contrast) => onChange({ contrast })}
              />
              <SliderRow
                label="Saturation"
                value={config.saturation}
                min={0}
                max={2.0}
                step={0.02}
                onChange={(saturation) => onChange({ saturation })}
              />
              <SliderRow
                label="Hue Shift"
                value={config.hueShift}
                min={-180}
                max={180}
                step={1}
                unit="°"
                onChange={(hueShift) => onChange({ hueShift })}
              />
            </SectionGroup>

            <SectionGroup title="Post-Processing & Backdrop">
              <ToggleRow
                label="Real-time Bloom Glow"
                checked={config.bloomEnabled}
                onChange={(bloomEnabled) => onChange({ bloomEnabled })}
              />
              {config.bloomEnabled && (
                <>
                  <SliderRow
                    label="Bloom Strength"
                    value={config.bloomStrength}
                    min={0}
                    max={1.8}
                    step={0.02}
                    onChange={(bloomStrength) => onChange({ bloomStrength })}
                  />
                  <SliderRow
                    label="Bloom Radius"
                    value={config.bloomRadius}
                    min={0}
                    max={1.0}
                    step={0.02}
                    onChange={(bloomRadius) => onChange({ bloomRadius })}
                  />
                  <SliderRow
                    label="Bloom Threshold"
                    value={config.bloomThreshold}
                    min={0}
                    max={0.95}
                    step={0.02}
                    onChange={(bloomThreshold) => onChange({ bloomThreshold })}
                  />
                </>
              )}
              <SliderRow
                label="CRT Scanlines"
                value={config.crtScanlines}
                min={0}
                max={1.0}
                step={0.02}
                onChange={(crtScanlines) => onChange({ crtScanlines })}
              />
              <SliderRow
                label="Vignette"
                value={config.vignette}
                min={0}
                max={1.0}
                step={0.02}
                onChange={(vignette) => onChange({ vignette })}
              />
              <ToggleRow
                label="Transparent Canvas"
                checked={config.transparentBg}
                onChange={(transparentBg) => onChange({ transparentBg })}
              />
              {!config.transparentBg && (
                <ColorRow
                  label="Canvas Background"
                  value={config.backgroundColor}
                  onChange={(backgroundColor) => onChange({ backgroundColor })}
                />
              )}
            </SectionGroup>
          </>
        )}
      </div>
    </aside>
  );
};
