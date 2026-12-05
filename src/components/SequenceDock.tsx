import React, { useRef } from 'react';
import { Button, ButtonGroup, Slider } from '@cloudflare/kumo';
import {
  CameraIcon,
  CaretLeftIcon,
  CaretRightIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  StackIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import type { SequenceItem } from '../types/studio';

interface SequenceDockProps {
  sequence: SequenceItem[];
  activeIndex: number;
  morphProgress: number;
  autoCycle: boolean;
  webcamActive: boolean;
  onSelect: (index: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleAutoCycle: () => void;
  onManualMorph: (progress: number) => void;
  onAddFiles: (files: FileList) => void;
  onRemoveItem: (id: string) => void;
  onUploadDepthMapForItem: (id: string, file: File) => void;
  onCaptureWebcamFrame: () => void;
}

export const SequenceDock: React.FC<SequenceDockProps> = ({
  sequence,
  activeIndex,
  morphProgress,
  autoCycle,
  webcamActive,
  onSelect,
  onPrev,
  onNext,
  onToggleAutoCycle,
  onManualMorph,
  onAddFiles,
  onRemoveItem,
  onUploadDepthMapForItem,
  onCaptureWebcamFrame,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const depthItemIdRef = useRef<string | null>(null);
  const depthInputRef = useRef<HTMLInputElement>(null);

  return (
    <footer
      aria-label="Image Morph Sequence"
      className="flex h-[72px] shrink-0 items-center justify-between gap-3 border-t border-kumo-hairline bg-kumo-base px-3"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onAddFiles(e.target.files);
          }
          e.target.value = '';
        }}
      />
      <input
        ref={depthInputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && depthItemIdRef.current) {
            onUploadDepthMapForItem(depthItemIdRef.current, file);
          }
          depthItemIdRef.current = null;
          e.target.value = '';
        }}
      />

      <div className="kumo-scroller flex min-w-0 flex-1 items-center gap-2 overflow-x-auto py-1">
        {sequence.map((item, idx) => {
          const isActive = !webcamActive && idx === activeIndex;
          return (
            <div
              key={item.id}
              role="button"
              tabIndex={0}
              onClick={() => onSelect(idx)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelect(idx);
                }
              }}
              className={`group flex shrink-0 cursor-pointer items-center gap-2 rounded-lg p-1.5 pr-2 transition-colors ${
                isActive
                  ? 'bg-kumo-tint ring-2 ring-kumo-contrast/85'
                  : 'bg-kumo-control ring ring-kumo-line hover:bg-kumo-tint'
              }`}
            >
              <img
                src={item.dataUrl}
                alt={item.name}
                className="h-9 w-9 rounded-md bg-black object-cover ring ring-kumo-hairline"
              />
              <div className="flex min-w-[56px] max-w-[84px] flex-col">
                <span className="truncate text-[11.5px] font-semibold leading-tight text-kumo-default" title={item.name}>
                  {item.name}
                </span>
                <span className="font-mono text-[10px] tabular-nums text-kumo-subtle">
                  #{idx + 1}
                </span>
              </div>
              <div
                className="flex flex-col gap-1"
                onClick={(e) => e.stopPropagation()}
              >
                <Button
                  size="xs"
                  shape="square"
                  variant="ghost"
                  className={item.depthMapUrl ? '!bg-kumo-contrast !text-kumo-inverse' : ''}
                  icon={StackIcon}
                  aria-label={`Attach depth map for ${item.name}`}
                  title={item.depthMapUrl ? 'Replace custom depth map' : 'Attach depth map'}
                  onClick={() => {
                    depthItemIdRef.current = item.id;
                    depthInputRef.current?.click();
                  }}
                />
                {sequence.length > 1 && (
                  <Button
                    size="xs"
                    shape="square"
                    variant="ghost"
                    icon={TrashIcon}
                    aria-label={`Remove ${item.name}`}
                    title="Remove from sequence"
                    onClick={() => onRemoveItem(item.id)}
                  />
                )}
              </div>
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex h-[46px] min-w-[70px] shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed border-kumo-line bg-kumo-elevated px-2.5 text-[11px] font-medium text-kumo-subtle transition-colors hover:border-kumo-brand hover:bg-kumo-tint hover:text-kumo-default"
        >
          <PlusIcon size={14} />
          <span>Add</span>
        </button>
      </div>

      <div className="flex shrink-0 items-center gap-2.5 border-l border-kumo-hairline pl-3">
        {webcamActive ? (
          <Button variant="primary" size="sm" icon={CameraIcon} onClick={onCaptureWebcamFrame}>
            Capture to Sequence
          </Button>
        ) : (
          <>
            <ButtonGroup aria-label="Morph playback controls">
              <Button
                size="sm"
                shape="square"
                variant="secondary"
                icon={CaretLeftIcon}
                aria-label="Previous shape"
                title="Previous shape (Left Arrow)"
                disabled={sequence.length < 2}
                onClick={onPrev}
              />
              <Button
                size="sm"
                variant="secondary"
                className={
                  autoCycle
                    ? '!bg-kumo-contrast !text-kumo-inverse !ring-kumo-contrast font-semibold'
                    : ''
                }
                icon={autoCycle ? PauseIcon : PlayIcon}
                title="Toggle auto-morph loop (Space)"
                disabled={sequence.length < 2}
                onClick={onToggleAutoCycle}
              >
                {autoCycle ? 'Looping' : 'Auto Morph'}
              </Button>
              <Button
                size="sm"
                shape="square"
                variant="secondary"
                icon={CaretRightIcon}
                aria-label="Next shape"
                title="Next shape (Right Arrow)"
                disabled={sequence.length < 2}
                onClick={onNext}
              />
            </ButtonGroup>

            <div className="flex w-32 flex-col gap-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-kumo-subtle">Morph</span>
                <span className="font-mono tabular-nums text-kumo-default">
                  {Math.round(morphProgress * 100)}%
                </span>
              </div>
              <Slider
                size="sm"
                className="kumo-compact-slider"
                min={0}
                max={1}
                step={0.005}
                disabled={sequence.length < 2}
                value={morphProgress}
                getAriaLabel={() => 'Morph progress scrubber'}
                onValueChange={(next) => {
                  const val = Array.isArray(next) ? next[0] : next;
                  if (typeof val === 'number') onManualMorph(val);
                }}
              />
            </div>
          </>
        )}
      </div>
    </footer>
  );
};
