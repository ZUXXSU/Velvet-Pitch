'use client';

import type { ReactNode } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts';
import { formatCount } from '../lib/format';
import { useReducedMotion } from '../motion/use-reduced-motion';

const chartColors = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)'];

export interface ChartSeries {
  key: string;
  label: string;
  color?: string;
}

type Datum = Record<string, string | number | null | undefined>;

function GlassTooltip({
  active,
  payload,
  label,
  formatValue,
  series,
}: Partial<TooltipContentProps<number, string>> & { formatValue: (v: number) => string; series: ChartSeries[] }) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="glass-strong depth-2 fade-in rounded-[18px] px-3.5 py-2.5 text-caption">
      <p className="mb-1 font-semibold text-on-surface">{String(label ?? '')}</p>
      {payload.map((p, i) => {
        const s = series.find((x) => x.key === p.dataKey);
        return (
          <p key={String(p.dataKey ?? i)} className="flex items-center gap-2 text-on-surface-variant">
            <span className="size-2 rounded-full" style={{ background: s?.color ?? chartColors[i % chartColors.length] }} />
            <span>{s?.label ?? String(p.name ?? '')}</span>
            <span className="ml-auto font-semibold tabular text-on-surface">{formatValue(Number(p.value ?? 0))}</span>
          </p>
        );
      })}
    </div>
  );
}

const axisTick = { fill: 'var(--on-surface-variant)', fontSize: 12 };

export interface VelvetBarChartProps {
  data: Datum[];
  xKey: string;
  series: ChartSeries[];
  height?: number;
  formatValue?: (v: number) => string;
  showYAxis?: boolean;
  highlightLast?: boolean;
  emptyLabel?: ReactNode;
}

export function VelvetBarChart({
  data,
  xKey,
  series,
  height = 240,
  formatValue = formatCount,
  showYAxis = false,
  emptyLabel = 'No data yet',
}: VelvetBarChartProps) {
  const reduced = useReducedMotion();
  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center text-caption text-on-surface-variant" style={{ height }}>
        {emptyLabel}
      </div>
    );
  }
  return (
    <div style={{ height }} className="fade-in w-full" data-chart-animated={reduced ? 'false' : 'true'}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, left: showYAxis ? 0 : 4, bottom: 0 }} barCategoryGap="22%">
          <defs>
            {series.map((s, i) => {
              const c = s.color ?? chartColors[i % chartColors.length];
              const end = s.color ? c : 'var(--secondary)';
              return (
                <linearGradient key={s.key} id={`hc-bar-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={c} />
                  <stop offset="100%" stopColor={end} />
                </linearGradient>
              );
            })}
          </defs>
          <CartesianGrid vertical={false} stroke="var(--outline)" strokeDasharray="4 6" />
          <XAxis dataKey={xKey} tickLine={false} axisLine={false} tick={axisTick} dy={6} />
          {showYAxis ? (
            <YAxis tickLine={false} axisLine={false} tick={axisTick} width={44} tickFormatter={(v: number) => formatValue(v)} />
          ) : null}
          <Tooltip
            cursor={{ fill: 'var(--surface-muted)', radius: 14 }}
            content={(props) => <GlassTooltip {...(props as Partial<TooltipContentProps<number, string>>)} formatValue={formatValue} series={series} />}
          />
          {series.map((s, i) => (
            <Bar key={s.key} dataKey={s.key} name={s.label} fill={`url(#hc-bar-${s.key})`} radius={[12, 12, 12, 12]} maxBarSize={36} isAnimationActive={!reduced} animationBegin={i * 80} animationDuration={900} animationEasing="ease-out" />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export interface VelvetAreaChartProps {
  data: Datum[];
  xKey: string;
  series: ChartSeries[];
  height?: number;
  formatValue?: (v: number) => string;
  showYAxis?: boolean;
  emptyLabel?: ReactNode;
}

export function VelvetAreaChart({
  data,
  xKey,
  series,
  height = 240,
  formatValue = formatCount,
  showYAxis = true,
  emptyLabel = 'No data yet',
}: VelvetAreaChartProps) {
  const reduced = useReducedMotion();
  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center text-caption text-on-surface-variant" style={{ height }}>
        {emptyLabel}
      </div>
    );
  }
  return (
    <div style={{ height }} className="fade-in w-full" data-chart-animated={reduced ? 'false' : 'true'}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            {series.map((s, i) => {
              const c = s.color ?? chartColors[i % chartColors.length];
              const end = s.color ? c : 'var(--secondary)';
              return (
                <linearGradient key={s.key} id={`hc-area-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={c} stopOpacity={0.5} />
                  <stop offset="100%" stopColor={end} stopOpacity={0.04} />
                </linearGradient>
              );
            })}
          </defs>
          <CartesianGrid vertical={false} stroke="var(--outline)" strokeDasharray="4 6" />
          <XAxis dataKey={xKey} tickLine={false} axisLine={false} tick={axisTick} dy={6} minTickGap={16} />
          {showYAxis ? (
            <YAxis tickLine={false} axisLine={false} tick={axisTick} width={44} tickFormatter={(v: number) => formatValue(v)} />
          ) : null}
          <Tooltip
            content={(props) => <GlassTooltip {...(props as Partial<TooltipContentProps<number, string>>)} formatValue={formatValue} series={series} />}
          />
          {series.map((s, i) => {
            const c = s.color ?? chartColors[i % chartColors.length];
            return (
              <Area
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.label}
                stroke={c}
                strokeWidth={2.5}
                fill={`url(#hc-area-${s.key})`}
                activeDot={{ r: 5, strokeWidth: 0, fill: c }}
                isAnimationActive={!reduced}
                animationBegin={i * 120}
                animationDuration={1100}
                animationEasing="ease-out"
              />
            );
          })}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
