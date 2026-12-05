'use client';

import { Checkbox as BaseCheckbox } from '@base-ui/react/checkbox';
import { Slider as BaseSlider } from '@base-ui/react/slider';
import { Switch as BaseSwitch } from '@base-ui/react/switch';
import { Minus } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { cn } from '../lib/cn';
import { DrawCheck } from '../motion/draw-check';

export interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  label?: string;
  className?: string;
  id?: string;
}

export function Switch({ checked, onCheckedChange, disabled, label, className, id }: SwitchProps) {
  return (
    <BaseSwitch.Root
      id={id}
      checked={checked}
      onCheckedChange={(next: boolean) => onCheckedChange(next)}
      disabled={disabled}
      aria-label={label}
      className={cn(
        'glass depth-0 relative inline-flex h-8 w-[52px] shrink-0 cursor-pointer items-center rounded-pill p-1 transition-colors duration-200 data-[checked]:bg-[var(--glass-fill-rose)] data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50',
        className,
      )}
    >
      <BaseSwitch.Thumb className="glass-edge depth-1 block size-6 rounded-full bg-white transition-[translate,scale] duration-[var(--dur-spring)] [transition-timing-function:var(--ease-spring)] data-[checked]:translate-x-5" />
    </BaseSwitch.Root>
  );
}

export interface SwitchRowProps extends SwitchProps {
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
}

export function SwitchRow({ title, description, icon, ...switchProps }: SwitchRowProps) {
  const id = useId();
  return (
    <div className="flex items-center gap-4 py-3">
      {icon ? (
        <span className="glass-strong icon-3d depth-0 flex size-11 shrink-0 items-center justify-center rounded-full text-on-surface [&_svg]:size-5">{icon}</span>
      ) : null}
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
        <span className="block text-body font-medium text-on-surface">{title}</span>
        {description ? <span className="block text-caption text-on-surface-variant">{description}</span> : null}
      </label>
      <Switch {...switchProps} id={id} label={typeof title === 'string' ? title : switchProps.label} />
    </div>
  );
}

export interface SliderProps {
  value: number;
  onValueChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  disabled?: boolean;
  label?: string;
  className?: string;
}

export function Slider({ value, onValueChange, min, max, step = 1, disabled, label, className }: SliderProps) {
  return (
    <BaseSlider.Root
      value={value}
      onValueChange={(v: number | readonly number[]) => {
        const n = Array.isArray(v) ? v[0] : v;
        if (typeof n === 'number') onValueChange(n);
      }}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      className={cn('w-full py-2', className)}
    >
      <BaseSlider.Control className="flex h-6 w-full touch-none items-center">
        <BaseSlider.Track className="glass depth-0 relative h-2.5 w-full rounded-pill">
          <BaseSlider.Indicator className="absolute h-full rounded-pill bg-[var(--glass-fill-rose)]" />
          <BaseSlider.Thumb
            aria-label={label}
            className="glass-edge depth-2 block size-7 rounded-full border-[3px] border-[var(--glass-fill-rose)] bg-white outline-none transition-[scale] duration-[var(--dur-spring)] [transition-timing-function:var(--ease-spring)] hover:scale-110 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          />
        </BaseSlider.Track>
      </BaseSlider.Control>
    </BaseSlider.Root>
  );
}

export interface CheckboxProps {
  checked: boolean;
  indeterminate?: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  label?: string;
  className?: string;
  id?: string;
}

export function Checkbox({ checked, indeterminate, onCheckedChange, disabled, label, className, id }: CheckboxProps) {
  return (
    <BaseCheckbox.Root
      id={id}
      checked={checked}
      indeterminate={indeterminate}
      onCheckedChange={(next: boolean) => onCheckedChange(next)}
      disabled={disabled}
      aria-label={label}
      className={cn(
        'glass-strong depth-0 inline-flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-on-surface-variant/50 transition-colors duration-150 data-[checked]:border-transparent data-[checked]:bg-[var(--glass-fill-rose)] data-[indeterminate]:border-transparent data-[indeterminate]:bg-[var(--glass-fill-rose)] data-[disabled]:opacity-50',
        className,
      )}
    >
      <BaseCheckbox.Indicator className="flex text-white [&_svg]:size-3.5">
        {indeterminate ? <Minus strokeWidth={3} /> : <DrawCheck size={14} />}
      </BaseCheckbox.Indicator>
    </BaseCheckbox.Root>
  );
}

export interface CheckboxRowProps extends CheckboxProps {
  title: ReactNode;
  description?: ReactNode;
}

export function CheckboxRow({ title, description, ...cb }: CheckboxRowProps) {
  const id = useId();
  return (
    <div className="flex items-center gap-3 py-2">
      <Checkbox {...cb} id={id} />
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
        <span className="block text-body text-on-surface">{title}</span>
        {description ? <span className="block text-caption text-on-surface-variant">{description}</span> : null}
      </label>
    </div>
  );
}
