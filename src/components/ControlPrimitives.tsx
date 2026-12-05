import React from 'react';
import { Button, LayerCard, Slider, Switch } from '@cloudflare/kumo';

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  format?: (v: number) => string;
  onChange: (value: number) => void;
}

export const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  step,
  unit = '',
  format,
  onChange,
}) => {
  const display = format
    ? format(value)
    : `${Number.isInteger(step) ? Math.round(value) : value.toFixed(2)}${unit}`;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-kumo-default">{label}</span>
        <span className="font-mono text-[11px] tabular-nums text-kumo-subtle">{display}</span>
      </div>
      <Slider
        size="sm"
        className="kumo-compact-slider"
        min={min}
        max={max}
        step={step}
        value={value}
        getAriaLabel={() => label}
        onValueChange={(next) => {
          const num = Array.isArray(next) ? next[0] : next;
          if (typeof num === 'number' && !Number.isNaN(num)) {
            onChange(num);
          }
        }}
      />
    </div>
  );
};

interface ToggleRowProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export const ToggleRow: React.FC<ToggleRowProps> = ({ label, checked, onChange }) => (
  <div className="flex items-center justify-between gap-3 py-0.5">
    <span className="text-xs font-medium text-kumo-default">{label}</span>
    <Switch
      size="sm"
      checked={checked}
      aria-label={label}
      onCheckedChange={onChange}
    />
  </div>
);

interface ColorRowProps {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}

export const ColorRow: React.FC<ColorRowProps> = ({ label, value, onChange }) => (
  <div className="flex items-center justify-between gap-2">
    <span className="text-xs font-medium text-kumo-default">{label}</span>
    <label className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-kumo-control px-2 py-1 ring ring-kumo-line transition-colors hover:bg-kumo-tint">
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-4 w-4 cursor-pointer rounded border-0 bg-transparent p-0"
      />
      <span className="font-mono text-[11px] uppercase tabular-nums text-kumo-subtle">
        {value}
      </span>
    </label>
  </div>
);

interface ChoiceGridProps<T extends string> {
  options: { id: T; label: string }[];
  value: T;
  columns?: 2 | 3;
  onChange: (id: T) => void;
}

export function ChoiceGrid<T extends string>({
  options,
  value,
  columns = 2,
  onChange,
}: ChoiceGridProps<T>) {
  return (
    <div
      className="grid gap-1.5"
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
    >
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <Button
            key={opt.id}
            size="sm"
            variant="secondary"
            className={
              active
                ? 'w-full justify-center text-xs font-semibold !bg-kumo-contrast !text-kumo-inverse !ring-kumo-contrast hover:!bg-kumo-contrast/90'
                : 'w-full justify-center text-xs !text-kumo-subtle hover:!text-kumo-default'
            }
            onClick={() => onChange(opt.id)}
          >
            {opt.label}
          </Button>
        );
      })}
    </div>
  );
}

interface SectionGroupProps {
  title: string;
  right?: React.ReactNode;
  children: React.ReactNode;
}

export const SectionGroup: React.FC<SectionGroupProps> = ({ title, right, children }) => (
  <LayerCard>
    <LayerCard.Secondary className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-kumo-subtle">
      <span>{title}</span>
      {right}
    </LayerCard.Secondary>
    <LayerCard.Primary className="flex flex-col gap-3.5 p-3.5">
      {children}
    </LayerCard.Primary>
  </LayerCard>
);
