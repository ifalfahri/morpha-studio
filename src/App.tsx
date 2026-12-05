import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Badge,
  Button,
  DropdownMenu,
  Tabs,
  useKumoToastManager,
} from '@cloudflare/kumo';
import {
  ArrowCounterClockwiseIcon,
  CameraIcon,
  CameraSlashIcon,
  CaretDownIcon,
  DownloadSimpleIcon,
  MoonIcon,
  SidebarSimpleIcon,
  SparkleIcon,
  SunIcon,
  UploadSimpleIcon,
} from '@phosphor-icons/react';
import { DEFAULT_CONFIG, STUDIO_PRESETS } from './data/presets';
import { MorphaEngine } from './engine/MorphaEngine';
import type { InspectorTab, SequenceItem, StudioConfig, TelemetryStats } from './types/studio';
import { readFileAsDataUrl } from './utils/imageSampler';
import { generateSampleSequence } from './utils/sampleArtworks';
import { ExportModal } from './components/ExportModal';
import { InspectorPanel } from './components/InspectorPanel';
import { MorphaLogo } from './components/MorphaLogo';
import { SequenceDock } from './components/SequenceDock';

export function App() {
  const stageRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<MorphaEngine | null>(null);
  const toastManager = useKumoToastManager();

  const [uiTheme, setUiTheme] = useState<'dark' | 'light'>('dark');
  const [config, setConfig] = useState<StudioConfig>(DEFAULT_CONFIG);
  const [sequence, setSequence] = useState<SequenceItem[]>(() => generateSampleSequence());
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [morphProgress, setMorphProgress] = useState<number>(0);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('visual');
  const [inspectorCollapsed, setInspectorCollapsed] = useState<boolean>(false);
  const [exportOpen, setExportOpen] = useState<boolean>(false);
  const [webcamActive, setWebcamActive] = useState<boolean>(false);
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const [telemetry, setTelemetry] = useState<TelemetryStats>({
    fps: 60,
    particleCount: DEFAULT_CONFIG.density * DEFAULT_CONFIG.density,
    activeCount: DEFAULT_CONFIG.density * DEFAULT_CONFIG.density,
  });

  const notify = useCallback(
    (title: string) => {
      toastManager.add({ title, variant: 'default' });
    },
    [toastManager],
  );

  // Sync Kumo data-mode theme attribute & color-scheme
  useEffect(() => {
    document.documentElement.setAttribute('data-mode', uiTheme);
    document.documentElement.style.colorScheme = uiTheme;
  }, [uiTheme]);

  // Initialize Three.js WebGL Engine
  useEffect(() => {
    if (!stageRef.current) return;
    const engine = new MorphaEngine(stageRef.current, DEFAULT_CONFIG, {
      onTelemetry: (stats) => setTelemetry(stats),
      onMorphProgress: (progress) => setMorphProgress(progress),
      onMorphComplete: (newIdx) => {
        setActiveIndex(newIdx);
        setMorphProgress(0);
      },
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.applyConfig(config);
  }, [config]);

  useEffect(() => {
    void engineRef.current?.setSequence(sequence, activeIndex);
  }, [sequence]);

  const updateConfig = useCallback((patch: Partial<StudioConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectImage = useCallback(
    (idx: number) => {
      if (webcamActive) {
        engineRef.current?.stopWebcam();
        setWebcamActive(false);
      }
      setActiveIndex(idx);
      void engineRef.current?.morphTo(idx);
    },
    [webcamActive],
  );

  const handleNext = useCallback(() => {
    if (sequence.length < 2) return;
    handleSelectImage((activeIndex + 1) % sequence.length);
  }, [activeIndex, sequence.length, handleSelectImage]);

  const handlePrev = useCallback(() => {
    if (sequence.length < 2) return;
    handleSelectImage((activeIndex - 1 + sequence.length) % sequence.length);
  }, [activeIndex, sequence.length, handleSelectImage]);

  const handleManualMorph = useCallback(
    (progress: number) => {
      if (sequence.length < 2) return;
      const nextIdx = (activeIndex + 1) % sequence.length;
      setMorphProgress(progress);
      engineRef.current?.setManualMorph(progress, activeIndex, nextIdx);
    },
    [activeIndex, sequence.length],
  );

  const handleAddFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
      if (list.length === 0) {
        notify('Please drop valid image files (PNG, JPG, WebP, SVG)');
        return;
      }
      const loaded: SequenceItem[] = [];
      for (const file of list) {
        try {
          const { dataUrl, width, height } = await readFileAsDataUrl(file);
          loaded.push({
            id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: file.name.replace(/\.[^.]+$/, '') || 'Uploaded Image',
            dataUrl,
            width,
            height,
          });
        } catch {
          notify(`Could not read ${file.name}`);
        }
      }
      if (loaded.length > 0) {
        const targetIndex = sequence.length;
        const nextSeq = [...sequence, ...loaded];
        setSequence(nextSeq);
        if (webcamActive) {
          engineRef.current?.stopWebcam();
          setWebcamActive(false);
        }
        await engineRef.current?.setSequence(nextSeq, activeIndex);
        setActiveIndex(targetIndex);
        void engineRef.current?.morphTo(targetIndex);
        notify(`Added ${loaded.length} image${loaded.length > 1 ? 's' : ''} and morphing`);
      }
    },
    [sequence, activeIndex, webcamActive, notify],
  );

  const handleRemoveItem = useCallback(
    (id: string) => {
      if (sequence.length <= 1) return;
      const idx = sequence.findIndex((s) => s.id === id);
      const next = sequence.filter((s) => s.id !== id);
      const nextActive = Math.max(0, Math.min(activeIndex >= idx ? activeIndex - 1 : activeIndex, next.length - 1));
      setSequence(next);
      setActiveIndex(nextActive);
      void engineRef.current?.setSequence(next, nextActive);
    },
    [sequence, activeIndex],
  );

  const handleUploadDepthMapForItem = useCallback(
    async (itemId: string, file: File) => {
      try {
        const { dataUrl } = await readFileAsDataUrl(file);
        const nextSeq = sequence.map((it) => (it.id === itemId ? { ...it, depthMapUrl: dataUrl } : it));
        setSequence(nextSeq);
        updateConfig({ depthSource: 'depthMap' });
        await engineRef.current?.setSequence(nextSeq, activeIndex);
        notify('Custom depth map applied');
      } catch {
        notify('Could not load depth map image');
      }
    },
    [sequence, activeIndex, updateConfig, notify],
  );

  const handleClearDepthMap = useCallback(() => {
    const active = sequence[activeIndex];
    if (!active) return;
    const nextSeq = sequence.map((it) => (it.id === active.id ? { ...it, depthMapUrl: undefined } : it));
    setSequence(nextSeq);
    if (config.depthSource === 'depthMap') {
      updateConfig({ depthSource: 'luminance' });
    }
    notify('Depth map removed');
  }, [sequence, activeIndex, config.depthSource, updateConfig, notify]);

  const handleToggleWebcam = useCallback(async () => {
    if (!engineRef.current) return;
    if (webcamActive) {
      engineRef.current.stopWebcam();
      setWebcamActive(false);
      notify('Webcam disabled');
      return;
    }
    try {
      await engineRef.current.startWebcam();
      setWebcamActive(true);
      notify('Live Webcam active — hover & orbit in real time');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Camera permission denied';
      notify(`Webcam unavailable: ${msg}`);
    }
  }, [webcamActive, notify]);

  const handleCaptureWebcamFrame = useCallback(async () => {
    const snap = engineRef.current?.captureWebcamSnapshot();
    if (!snap) return;
    const item: SequenceItem = {
      id: `cam-${Date.now()}`,
      name: `Webcam #${sequence.length + 1}`,
      dataUrl: snap.dataUrl,
      width: snap.width,
      height: snap.height,
    };
    const nextSeq = [...sequence, item];
    setSequence(nextSeq);
    await engineRef.current?.setSequence(nextSeq, nextSeq.length - 1);
    notify('Captured webcam frame to morph sequence');
  }, [sequence, notify]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (exportOpen) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        updateConfig({ autoCycle: !config.autoCycle });
      } else if (e.key === 'ArrowRight') {
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        handlePrev();
      } else if (e.key.toLowerCase() === 'm') {
        updateConfig({ renderMode: config.renderMode === 'dots' ? 'ascii' : 'dots' });
      } else if (e.key.toLowerCase() === 'r') {
        engineRef.current?.resetCamera();
      } else if (e.key.toLowerCase() === 'i') {
        setInspectorCollapsed((c) => !c);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [exportOpen, config.autoCycle, config.renderMode, updateConfig, handleNext, handlePrev]);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!isDraggingFile) setIsDraggingFile(true);
  };
  const handleDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget === e.target) setIsDraggingFile(false);
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleAddFiles(e.dataTransfer.files);
    }
  };

  return (
    <div
      className="flex h-screen w-screen flex-col overflow-hidden bg-kumo-canvas text-kumo-default select-none"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Top Kumo Studio Header */}
      <header className="flex h-13 shrink-0 items-center justify-between gap-3 border-b border-kumo-hairline bg-kumo-base px-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex items-center gap-2.5 pr-0.5">
            <MorphaLogo size={24} />
            <span className="text-sm font-bold tracking-[0.06em] text-kumo-strong">MORPHA</span>
          </div>

          <div className="hidden items-center gap-2 sm:flex">
            <Badge variant="secondary" className="px-2.5 py-1 font-mono text-[11px] leading-none tabular-nums">
              {telemetry.fps} FPS
            </Badge>
            <Badge variant="outline" className="px-2.5 py-1 font-mono text-[11px] leading-none tabular-nums">
              {(telemetry.particleCount / 1000).toFixed(1)}k pts
            </Badge>
          </div>

          <div className="h-4 w-px bg-kumo-hairline" />

          <Tabs
            variant="segmented"
            size="sm"
            value={config.renderMode}
            onValueChange={(v) => updateConfig({ renderMode: v as StudioConfig['renderMode'] })}
            tabs={[
              { value: 'dots', label: '3D Dots' },
              { value: 'ascii', label: 'ASCII' },
            ]}
          />

          <Tabs
            variant="segmented"
            size="sm"
            value={config.viewDimension}
            onValueChange={(v) => updateConfig({ viewDimension: v as StudioConfig['viewDimension'] })}
            tabs={[
              { value: '3d', label: '3D' },
              { value: '2d', label: '2D Flat' },
            ]}
          />
        </div>

        <div className="flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenu.Trigger
              render={
                <Button size="sm" variant="secondary" icon={SparkleIcon}>
                  <span>Presets</span>
                  <CaretDownIcon size={12} />
                </Button>
              }
            />
            <DropdownMenu.Content align="end" sideOffset={8} className="w-[336px] p-1.5">
              <DropdownMenu.Group>
                <DropdownMenu.Label className="px-2.5 py-1.5">Studio Presets</DropdownMenu.Label>
                {STUDIO_PRESETS.map((preset) => (
                  <DropdownMenu.Item
                    key={preset.id}
                    className="w-full px-2.5 py-2"
                    onClick={() => {
                      updateConfig(preset.patch);
                      notify(`Applied preset: ${preset.name}`);
                    }}
                  >
                    <div className="flex w-full min-w-0 items-center gap-3 overflow-hidden pr-1">
                      <span
                        className="h-6 w-6 shrink-0 rounded-md ring ring-kumo-line"
                        style={{
                          background: `linear-gradient(135deg, ${preset.swatch[0]}, ${preset.swatch[1]})`,
                        }}
                      />
                      <div className="min-w-0 flex-1 overflow-hidden">
                        <div className="truncate text-xs font-medium text-kumo-strong">{preset.name}</div>
                        <div className="truncate text-[11px] leading-snug text-kumo-subtle">
                          {preset.description}
                        </div>
                      </div>
                    </div>
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Group>
            </DropdownMenu.Content>
          </DropdownMenu>

          <Button
            size="sm"
            variant={webcamActive ? 'secondary-destructive' : 'secondary'}
            icon={webcamActive ? CameraSlashIcon : CameraIcon}
            onClick={handleToggleWebcam}
          >
            {webcamActive ? (
              <span className="inline-flex items-center gap-1.5">
                <span>Stop Webcam</span>
              </span>
            ) : (
              'Webcam'
            )}
          </Button>

          <Button
            size="sm"
            shape="square"
            variant="secondary"
            icon={ArrowCounterClockwiseIcon}
            aria-label="Reset 3D camera"
            title="Reset 3D Camera (R)"
            onClick={() => engineRef.current?.resetCamera()}
          />

          <Button
            size="sm"
            shape="square"
            variant="secondary"
            icon={uiTheme === 'dark' ? SunIcon : MoonIcon}
            aria-label="Toggle UI light or dark mode"
            title={`Switch to ${uiTheme === 'dark' ? 'Light' : 'Dark'} UI`}
            onClick={() => setUiTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          />

          <Button
            size="sm"
            variant="primary"
            icon={DownloadSimpleIcon}
            onClick={() => setExportOpen(true)}
          >
            Export
          </Button>

          <Button
            size="sm"
            shape="square"
            variant={inspectorCollapsed ? 'secondary' : 'ghost'}
            icon={SidebarSimpleIcon}
            aria-label={inspectorCollapsed ? 'Show inspector' : 'Hide inspector'}
            title="Toggle Inspector (I)"
            onClick={() => setInspectorCollapsed((c) => !c)}
          />
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Viewport + Sequence Column */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {/* WebGL Stage */}
          <main className="relative min-h-0 flex-1 overflow-hidden bg-kumo-canvas">
            <div
              ref={stageRef}
              className={`h-full w-full cursor-grab active:cursor-grabbing ${
                config.transparentBg ? 'transparent-checker' : ''
              }`}
            />

            {/* Subtle Kumo Status Pill */}
            <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2">
              {webcamActive && (
                <Badge variant="warning" appearance="dot" className="bg-kumo-base/90 backdrop-blur">
                  Webcam Live
                </Badge>
              )}
              <Badge variant="outline" className="bg-kumo-base/85 text-[11px] text-kumo-subtle backdrop-blur">
                Hover · Click Shockwave · Drag Orbit · Drop Image
              </Badge>
            </div>
          </main>

          {/* Bottom Sequence Dock */}
          <SequenceDock
            sequence={sequence}
            activeIndex={activeIndex}
            morphProgress={morphProgress}
            autoCycle={config.autoCycle}
            webcamActive={webcamActive}
            onSelect={handleSelectImage}
            onPrev={handlePrev}
            onNext={handleNext}
            onToggleAutoCycle={() => updateConfig({ autoCycle: !config.autoCycle })}
            onManualMorph={handleManualMorph}
            onAddFiles={(files) => void handleAddFiles(files)}
            onRemoveItem={handleRemoveItem}
            onUploadDepthMapForItem={(id, file) => void handleUploadDepthMapForItem(id, file)}
            onCaptureWebcamFrame={() => void handleCaptureWebcamFrame()}
          />
        </div>

        {/* Right Kumo Inspector Sidebar */}
        <InspectorPanel
          config={config}
          activeTab={inspectorTab}
          collapsed={inspectorCollapsed}
          activeItem={sequence[activeIndex]}
          morphProgress={morphProgress}
          onTabChange={setInspectorTab}
          onChange={updateConfig}
          onManualMorph={handleManualMorph}
          onUploadDepthMap={(f) => {
            const item = sequence[activeIndex];
            if (item) void handleUploadDepthMapForItem(item.id, f);
          }}
          onClearDepthMap={handleClearDepthMap}
        />
      </div>

      {/* Kumo Export Modal */}
      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        engine={engineRef.current}
        config={config}
        sequence={sequence}
        activeIndex={activeIndex}
        onImportPreset={(patch) => updateConfig(patch)}
        onNotify={notify}
      />

      {/* Drag & Drop File Overlay */}
      {isDraggingFile && (
        <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-black/60 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-kumo-brand bg-kumo-base px-10 py-8 text-center shadow-2xl">
            <UploadSimpleIcon size={28} className="text-kumo-brand" />
            <div className="text-sm font-semibold text-kumo-strong">Drop images to morph</div>
            <div className="text-xs text-kumo-subtle">
              Supports PNG, JPG, WebP & SVG — added directly to your 3D sequence
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
