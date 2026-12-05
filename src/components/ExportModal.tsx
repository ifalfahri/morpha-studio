import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Button, Dialog, LayerCard, Select, Tabs } from '@cloudflare/kumo';
import {
  CheckIcon,
  CodeIcon,
  CopyIcon,
  CubeIcon,
  DownloadSimpleIcon,
  FileTextIcon,
  ImageIcon,
  SparkleIcon,
  UploadSimpleIcon,
  XIcon,
} from '@phosphor-icons/react';
import type { MorphaEngine } from '../engine/MorphaEngine';
import type { ExportTab, SequenceItem, StudioConfig } from '../types/studio';
import {
  type AgentPromptDetail,
  type AgentPromptTarget,
  generateAiAgentPrompt,
  generateAsciiHtml,
  generateAsciiText,
  generateObjPointCloud,
  generatePlyPointCloud,
  generateStandaloneHtml,
  generateVectorSvg,
  triggerDataUrlDownload,
  triggerFileDownload,
} from '../utils/exporters';
import { SliderRow, ToggleRow } from './ControlPrimitives';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  engine: MorphaEngine | null;
  config: StudioConfig;
  sequence: SequenceItem[];
  activeIndex: number;
  onImportPreset: (patch: Partial<StudioConfig>) => void;
  onNotify: (msg: string) => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  onClose,
  engine,
  config,
  sequence,
  activeIndex,
  onImportPreset,
  onNotify,
}) => {
  const presetInputRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<ExportTab>('image');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Image Export state
  const [imgScale, setImgScale] = useState<number>(2);
  const [imgFormat, setImgFormat] = useState<'png' | 'webp'>('png');
  const [imgTransparent, setImgTransparent] = useState<boolean>(config.transparentBg);
  const [imgPreview, setImgPreview] = useState<string>('');

  // Standalone HTML state
  const [htmlEmbedCode, setHtmlEmbedCode] = useState<string>('');
  const [htmlGenerating, setHtmlGenerating] = useState(false);

  // ASCII & SVG state
  const [asciiCols, setAsciiCols] = useState<number>(96);
  const [asciiPreview, setAsciiPreview] = useState<string>('');

  // 3D Export state
  const [cloudRes, setCloudRes] = useState<number>(128);

  // AI Prompt state
  const [promptTarget, setPromptTarget] = useState<AgentPromptTarget>('react-three');
  const [promptDetail, setPromptDetail] = useState<AgentPromptDetail>('full-glsl');

  const activeItem = sequence[activeIndex] || sequence[0];

  useEffect(() => {
    if (!open || !engine) return;
    if (tab === 'image') {
      const url = engine.captureHighResImage({ scale: 1, format: imgFormat, transparent: imgTransparent });
      setImgPreview(url);
    } else if (tab === 'ascii' && activeItem) {
      engine.getResourceForItem(activeItem).then((res) => {
        setAsciiPreview(generateAsciiText(res, config, asciiCols));
      });
    } else if (tab === 'html') {
      setHtmlGenerating(true);
      generateStandaloneHtml(sequence, config)
        .then((code) => setHtmlEmbedCode(code))
        .finally(() => setHtmlGenerating(false));
    }
  }, [open, tab, engine, imgFormat, imgTransparent, asciiCols, activeItem, config, sequence]);

  const aiPromptText = useMemo(
    () => generateAiAgentPrompt(config, sequence, { target: promptTarget, detail: promptDetail }),
    [config, sequence, promptTarget, promptDetail],
  );

  const copyText = async (text: string, key: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onNotify(`${label} copied to clipboard`);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      onNotify('Clipboard access blocked — use Download instead');
    }
  };

  const handleDownloadImage = () => {
    if (!engine) return;
    const dataUrl = engine.captureHighResImage({
      scale: imgScale,
      format: imgFormat,
      transparent: imgTransparent,
    });
    const stamp = Date.now().toString().slice(-5);
    triggerDataUrlDownload(dataUrl, `morpha-${config.renderMode}-${imgScale}x-${stamp}.${imgFormat}`);
    onNotify(`Exported ${imgScale}× ${imgFormat.toUpperCase()} image`);
  };

  const handleDownloadAsciiHtml = async () => {
    if (!engine || !activeItem) return;
    const res = await engine.getResourceForItem(activeItem);
    const html = generateAsciiHtml(res, config, asciiCols);
    triggerFileDownload(html, `morpha-ascii-${activeItem.name.toLowerCase().replace(/\s+/g, '-')}.html`, 'text/html');
    onNotify('Exported colored ASCII HTML');
  };

  const handleDownloadSvg = async () => {
    if (!engine || !activeItem) return;
    const res = await engine.getResourceForItem(activeItem);
    const svg = generateVectorSvg(res, config, Math.min(110, asciiCols));
    triggerFileDownload(svg, `morpha-${config.renderMode}-vector.svg`, 'image/svg+xml');
    onNotify(`Exported ${config.renderMode.toUpperCase()} vector SVG`);
  };

  const handleDownload3D = async (format: 'ply' | 'obj') => {
    if (!engine || !activeItem) return;
    const res = await engine.getResourceForItem(activeItem);
    const content =
      format === 'ply'
        ? generatePlyPointCloud(res, config, cloudRes)
        : generateObjPointCloud(res, config, cloudRes);
    triggerFileDownload(content, `morpha-pointcloud.${format}`, 'text/plain');
    onNotify(`Exported 3D point cloud (.${format})`);
  };

  const handleImportJsonFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (parsed && typeof parsed === 'object') {
          onImportPreset(parsed);
          onNotify('Preset configuration imported');
        }
      } catch {
        onNotify('Invalid JSON preset file');
      }
    };
    reader.readAsText(file);
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <Dialog size="xl" className="max-h-[86vh] overflow-hidden p-0">
        <div className="flex max-h-[86vh] flex-col">
          {/* Header */}
          <div className="flex items-start justify-between gap-4 border-b border-kumo-hairline px-5 py-4">
            <div>
              <Dialog.Title className="text-base font-semibold text-kumo-strong">
                Export Studio Output
              </Dialog.Title>
              <Dialog.Description className="mt-0.5 text-xs text-kumo-subtle">
                Export high-DPI renders, standalone interactive embeds, ASCII/SVG vectors, 3D point clouds, or AI agent prompts.
              </Dialog.Description>
            </div>
            <Dialog.Close
              render={
                <Button
                  size="sm"
                  shape="square"
                  variant="ghost"
                  icon={XIcon}
                  aria-label="Close export modal"
                />
              }
            />
          </div>

          {/* Tabs */}
          <div className="border-b border-kumo-hairline bg-kumo-elevated px-5 pt-2">
            <Tabs
              variant="underline"
              size="sm"
              value={tab}
              onValueChange={(v) => setTab(v as ExportTab)}
              tabs={[
                {
                  value: 'image',
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <ImageIcon size={14} />
                      <span>High-Res Image</span>
                    </span>
                  ),
                },
                {
                  value: 'html',
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <CodeIcon size={14} />
                      <span>Interactive HTML</span>
                    </span>
                  ),
                },
                {
                  value: 'ascii',
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <FileTextIcon size={14} />
                      <span>ASCII & SVG</span>
                    </span>
                  ),
                },
                {
                  value: '3d',
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <CubeIcon size={14} />
                      <span>3D Cloud & JSON</span>
                    </span>
                  ),
                },
                {
                  value: 'prompt',
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <SparkleIcon size={14} />
                      <span>AI Agent Prompt</span>
                    </span>
                  ),
                },
              ]}
            />
          </div>

          {/* Content */}
          <div className="kumo-scroller flex-1 overflow-y-auto p-5">
            {tab === 'image' && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-[248px_1fr]">
                <LayerCard className="flex flex-col justify-between">
                  <LayerCard.Secondary className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-kumo-subtle">
                    Render Options
                  </LayerCard.Secondary>
                  <LayerCard.Primary className="flex flex-1 flex-col gap-3.5 p-3.5">
                    <div className="flex flex-col gap-1.5">
                      <span className="text-xs font-medium text-kumo-default">File Format</span>
                      <Tabs
                        variant="segmented"
                        size="sm"
                        value={imgFormat}
                        onValueChange={(v) => setImgFormat(v as 'png' | 'webp')}
                        listClassName="w-full grid grid-cols-2"
                        tabs={[
                          { value: 'png', label: 'PNG' },
                          { value: 'webp', label: 'WebP' },
                        ]}
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-kumo-default">Resolution Scale</span>
                        <Badge variant="secondary">{imgScale}× HiDPI</Badge>
                      </div>
                      <Tabs
                        variant="segmented"
                        size="sm"
                        value={String(imgScale)}
                        onValueChange={(v) => setImgScale(Number(v))}
                        listClassName="w-full grid grid-cols-4"
                        tabs={[
                          { value: '1', label: '1×' },
                          { value: '2', label: '2×' },
                          { value: '3', label: '3×' },
                          { value: '4', label: '4×' },
                        ]}
                      />
                    </div>

                    <ToggleRow
                      label="Transparent Background"
                      checked={imgTransparent}
                      onChange={setImgTransparent}
                    />

                    <p className="text-xs leading-relaxed text-kumo-subtle">
                      Captures directly from the WebGL renderer at up to 4× resolution using your current camera angle and shader settings.
                    </p>

                    <div className="mt-auto pt-2">
                      <Button
                        variant="primary"
                        icon={DownloadSimpleIcon}
                        className="w-full"
                        onClick={handleDownloadImage}
                      >
                        Download {imgScale}× {imgFormat.toUpperCase()}
                      </Button>
                    </div>
                  </LayerCard.Primary>
                </LayerCard>

                <div
                  className={`flex min-h-[340px] max-h-[400px] items-center justify-center overflow-hidden rounded-xl border border-kumo-line p-3 ${
                    imgTransparent ? 'transparent-checker' : 'bg-kumo-canvas'
                  }`}
                >
                  {imgPreview ? (
                    <img
                      src={imgPreview}
                      alt="High-resolution render preview"
                      className="max-h-[360px] max-w-full rounded-md object-contain"
                    />
                  ) : (
                    <span className="text-xs text-kumo-subtle">Rendering preview...</span>
                  )}
                </div>
              </div>
            )}

            {tab === 'html' && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-[248px_1fr]">
                <LayerCard className="flex flex-col">
                  <LayerCard.Secondary className="flex items-center justify-between px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-kumo-subtle">
                    <span>Standalone Embed</span>
                    <Badge variant="secondary">
                      {htmlGenerating ? 'Building...' : `${(htmlEmbedCode.length / 1024).toFixed(1)} KB`}
                    </Badge>
                  </LayerCard.Secondary>
                  <LayerCard.Primary className="flex flex-1 flex-col gap-3 p-3.5">
                    <p className="text-xs leading-relaxed text-kumo-subtle">
                      Packages up to 6 sequence images, custom GLSL shaders, morph controls, 3D orbit, hover physics, and click shockwaves into a single self-contained <code className="text-kumo-default">.html</code> file.
                    </p>
                    <div className="mt-auto flex flex-col gap-2">
                      <Button
                        variant="primary"
                        icon={DownloadSimpleIcon}
                        disabled={htmlGenerating}
                        className="w-full"
                        onClick={() => {
                          triggerFileDownload(htmlEmbedCode, 'morpha-interactive-embed.html', 'text/html');
                          onNotify('Downloaded standalone interactive HTML');
                        }}
                      >
                        Download .html
                      </Button>
                      <Button
                        variant="secondary"
                        icon={copiedKey === 'html' ? CheckIcon : CopyIcon}
                        disabled={htmlGenerating}
                        className="w-full"
                        onClick={() => copyText(htmlEmbedCode, 'html', 'Interactive HTML')}
                      >
                        {copiedKey === 'html' ? 'Copied!' : 'Copy HTML Source'}
                      </Button>
                    </div>
                  </LayerCard.Primary>
                </LayerCard>

                <div className="kumo-scroller max-h-[400px] min-h-[340px] overflow-auto rounded-xl border border-kumo-line bg-kumo-recessed p-3.5">
                  <pre className="select-text whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-kumo-default">
                    {htmlGenerating
                      ? 'Packaging images and GLSL shaders...'
                      : `${htmlEmbedCode.slice(0, 4200)}\n\n/* ... ${(htmlEmbedCode.length / 1024).toFixed(1)} KB total standalone HTML ... */`}
                  </pre>
                </div>
              </div>
            )}

            {tab === 'ascii' && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-[248px_1fr]">
                <LayerCard className="flex flex-col">
                  <LayerCard.Secondary className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-kumo-subtle">
                    Text & Vector Export
                  </LayerCard.Secondary>
                  <LayerCard.Primary className="flex flex-1 flex-col gap-3.5 p-3.5">
                    <SliderRow
                      label="Output Columns"
                      value={asciiCols}
                      min={36}
                      max={160}
                      step={2}
                      unit=" ch"
                      onChange={setAsciiCols}
                    />
                    <p className="text-xs leading-relaxed text-kumo-subtle">
                      Exports plain ASCII text, styled HTML color art, or clean vector SVG matching your active charset and dot/ASCII style.
                    </p>
                    <div className="mt-auto flex flex-col gap-2">
                      <Button
                        variant="primary"
                        icon={copiedKey === 'ascii-txt' ? CheckIcon : CopyIcon}
                        className="w-full"
                        onClick={() => copyText(asciiPreview, 'ascii-txt', 'ASCII text')}
                      >
                        {copiedKey === 'ascii-txt' ? 'Copied!' : 'Copy Plain ASCII'}
                      </Button>
                      <Button
                        variant="secondary"
                        icon={DownloadSimpleIcon}
                        className="w-full"
                        onClick={() => {
                          triggerFileDownload(asciiPreview, 'morpha-ascii.txt', 'text/plain');
                          onNotify('Downloaded ASCII .txt');
                        }}
                      >
                        Download .txt
                      </Button>
                      <Button
                        variant="secondary"
                        icon={DownloadSimpleIcon}
                        className="w-full"
                        onClick={handleDownloadAsciiHtml}
                      >
                        Colored ASCII .html
                      </Button>
                      <Button
                        variant="secondary"
                        icon={DownloadSimpleIcon}
                        className="w-full"
                        onClick={handleDownloadSvg}
                      >
                        Vector .svg ({config.renderMode === 'ascii' ? 'ASCII' : 'Dots'})
                      </Button>
                    </div>
                  </LayerCard.Primary>
                </LayerCard>

                <div className="kumo-scroller max-h-[400px] min-h-[340px] overflow-auto rounded-xl border border-kumo-line bg-kumo-canvas p-3.5">
                  <pre className="select-text whitespace-pre font-mono text-[7.5px] leading-[1.06] text-kumo-default">
                    {asciiPreview || 'Sampling active image...'}
                  </pre>
                </div>
              </div>
            )}

            {tab === '3d' && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-[248px_1fr]">
                <LayerCard className="flex flex-col">
                  <LayerCard.Secondary className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-kumo-subtle">
                    3D Geometry & Config
                  </LayerCard.Secondary>
                  <LayerCard.Primary className="flex flex-1 flex-col gap-3 p-3.5">
                    <SliderRow
                      label="Point Cloud Grid"
                      value={cloudRes}
                      min={48}
                      max={220}
                      step={8}
                      format={(v) => `${Math.round(v)}×${Math.round(v)} max`}
                      onChange={setCloudRes}
                    />
                    <p className="text-xs leading-relaxed text-kumo-subtle">
                      Exports colored 3D vertices using your current Depth Source and Z-Extrusion ready for Blender, MeshLab, or Three.js.
                    </p>
                    <div className="mt-auto flex flex-col gap-2">
                      <Button
                        variant="primary"
                        icon={DownloadSimpleIcon}
                        className="w-full"
                        onClick={() => handleDownload3D('ply')}
                      >
                        Export 3D Cloud (.ply)
                      </Button>
                      <Button
                        variant="secondary"
                        icon={DownloadSimpleIcon}
                        className="w-full"
                        onClick={() => handleDownload3D('obj')}
                      >
                        Export Vertices (.obj)
                      </Button>
                      <div className="my-1 border-t border-kumo-hairline" />
                      <Button
                        variant="secondary"
                        icon={DownloadSimpleIcon}
                        className="w-full"
                        onClick={() => {
                          triggerFileDownload(JSON.stringify(config, null, 2), 'morpha-preset.json', 'application/json');
                          onNotify('Exported studio preset .json');
                        }}
                      >
                        Export Preset (.json)
                      </Button>
                      <input
                        ref={presetInputRef}
                        type="file"
                        accept="application/json,.json"
                        hidden
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleImportJsonFile(f);
                          e.target.value = '';
                        }}
                      />
                      <Button
                        variant="secondary"
                        icon={UploadSimpleIcon}
                        className="w-full"
                        onClick={() => presetInputRef.current?.click()}
                      >
                        Import Preset (.json)
                      </Button>
                    </div>
                  </LayerCard.Primary>
                </LayerCard>

                <div className="kumo-scroller max-h-[400px] min-h-[340px] overflow-auto rounded-xl border border-kumo-line bg-kumo-recessed p-3.5">
                  <pre className="select-text whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-kumo-default">
                    {JSON.stringify(config, null, 2)}
                  </pre>
                </div>
              </div>
            )}

            {tab === 'prompt' && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-[248px_1fr]">
                <LayerCard className="flex flex-col">
                  <LayerCard.Secondary className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-kumo-subtle">
                    Agent Prompt Builder
                  </LayerCard.Secondary>
                  <LayerCard.Primary className="flex flex-1 flex-col gap-3.5 p-3.5">
                    <div className="flex flex-col gap-1.5">
                      <span className="text-xs font-medium text-kumo-default">Target Stack</span>
                      <Select
                        size="sm"
                        aria-label="Target Framework Stack"
                        value={promptTarget}
                        onValueChange={(v) => {
                          if (v) setPromptTarget(v as AgentPromptTarget);
                        }}
                      >
                        <Select.Option value="react-three">React + TS + Three.js</Select.Option>
                        <Select.Option value="nextjs-r3f">Next.js + React Three Fiber</Select.Option>
                        <Select.Option value="vanilla-three">Vanilla JS + Three.js</Select.Option>
                      </Select>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <span className="text-xs font-medium text-kumo-default">Detail Level</span>
                      <Tabs
                        variant="segmented"
                        size="sm"
                        value={promptDetail}
                        onValueChange={(v) => setPromptDetail(v as AgentPromptDetail)}
                        listClassName="w-full grid grid-cols-2"
                        tabs={[
                          { value: 'full-glsl', label: 'Full + GLSL' },
                          { value: 'architecture-brief', label: 'Compact Spec' },
                        ]}
                      />
                    </div>

                    <p className="text-xs leading-relaxed text-kumo-subtle">
                      Serializes your exact active settings, hover physics, morphing choreography, and shader architecture into a ready-to-paste prompt for AI coding agents.
                    </p>

                    <div className="mt-auto flex flex-col gap-2">
                      <Button
                        variant="primary"
                        icon={copiedKey === 'ai-prompt' ? CheckIcon : CopyIcon}
                        className="w-full"
                        onClick={() => copyText(aiPromptText, 'ai-prompt', 'AI Agent Prompt')}
                      >
                        {copiedKey === 'ai-prompt' ? 'Copied Prompt!' : 'Copy AI Agent Prompt'}
                      </Button>
                      <Button
                        variant="secondary"
                        icon={DownloadSimpleIcon}
                        className="w-full"
                        onClick={() => {
                          triggerFileDownload(aiPromptText, 'morpha-agent-prompt.md', 'text/markdown');
                          onNotify('Downloaded AI Agent Prompt (.md)');
                        }}
                      >
                        Download Prompt (.md)
                      </Button>
                    </div>
                  </LayerCard.Primary>
                </LayerCard>

                <div className="kumo-scroller max-h-[400px] min-h-[340px] overflow-auto rounded-xl border border-kumo-line bg-kumo-recessed p-3.5">
                  <pre className="select-text whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-kumo-default">
                    {aiPromptText}
                  </pre>
                </div>
              </div>
            )}
          </div>
        </div>
      </Dialog>
    </Dialog.Root>
  );
};
