import React, { useState } from 'react';
import type { AnomalyObservation, ForecastPoint } from '../olist/types';

function formatCompact(val: number): string {
  if (Math.abs(val) >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
  if (Math.abs(val) >= 1_000) return `${(val / 1_000).toFixed(1)}k`;
  return val.toFixed(val % 1 === 0 ? 0 : 1);
}

// 1. Dual-axis Line Chart (Sales & Orders Trend / Revenue Trend)
export function DualTrendLineChart({
  data,
  leftLabel = 'Orders',
  rightLabel = 'Revenue (R$)',
  leftColor = '#FF5533',
  rightColor = '#8B5CF6',
  height = 220,
}: {
  data: { label: string; leftValue: number; rightValue: number }[];
  leftLabel?: string;
  rightLabel?: string;
  leftColor?: string;
  rightColor?: string;
  height?: number;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  if (data.length === 0) {
    return <div className="h-52 flex items-center justify-center text-xs text-[#9CA3AF]">No trend points available</div>;
  }

  const w = 640;
  const h = height;
  const padL = 48;
  const padR = 52;
  const padT = 18;
  const padB = 28;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const maxL = Math.max(1, ...data.map((d) => d.leftValue)) * 1.12;
  const maxR = Math.max(1, ...data.map((d) => d.rightValue)) * 1.12;

  const xAt = (i: number) => (data.length === 1 ? padL + plotW / 2 : padL + (i / (data.length - 1)) * plotW);
  const yL = (v: number) => padT + plotH - (v / maxL) * plotH;
  const yR = (v: number) => padT + plotH - (v / maxR) * plotH;

  const pathL = data.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yL(d.leftValue).toFixed(1)}`).join(' ');
  const pathR = data.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yR(d.rightValue).toFixed(1)}`).join(' ');

  const gridTicks = [0, 0.25, 0.5, 0.75, 1];
  const labelIndices = data.length <= 6
    ? data.map((_, i) => i)
    : [0, Math.floor(data.length * 0.25), Math.floor(data.length * 0.5), Math.floor(data.length * 0.75), data.length - 1];

  const active = hoverIdx !== null ? data[hoverIdx] : null;

  return (
    <div className="relative">
      <div className="flex items-center justify-center gap-6 text-xs mb-2">
        <div className="flex items-center gap-1.5 text-[#E5E7EB] font-medium">
          <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: leftColor }} />
          <span>{leftLabel}</span>
        </div>
        <div className="flex items-center gap-1.5 text-[#E5E7EB] font-medium">
          <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: rightColor }} />
          <span>{rightLabel}</span>
        </div>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto overflow-visible" role="img" aria-label={`${leftLabel} and ${rightLabel} trend chart`}>
        {gridTicks.map((t, idx) => {
          const y = padT + plotH * (1 - t);
          return (
            <g key={idx}>
              <line x1={padL} x2={w - padR} y1={y} y2={y} stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
              <text x={padL - 8} y={y + 3.5} textAnchor="end" fontSize="10" fill="#9CA3AF" className="font-mono">
                {formatCompact(maxL * t)}
              </text>
              <text x={w - padR + 8} y={y + 3.5} textAnchor="start" fontSize="10" fill="#9CA3AF" className="font-mono">
                {formatCompact(maxR * t)}
              </text>
            </g>
          );
        })}

        <path d={pathL} pathLength={1} fill="none" stroke={leftColor} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="animate-draw-line" />
        <path d={pathR} pathLength={1} fill="none" stroke={rightColor} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="animate-draw-line" />

        {data.length <= 45 &&
          data.map((d, i) => (
            <g key={i}>
              <circle cx={xAt(i)} cy={yL(d.leftValue)} r={hoverIdx === i ? 4.8 : 3} fill="#1A1C23" stroke={leftColor} strokeWidth="2" className="transition-all duration-150" />
              <circle cx={xAt(i)} cy={yR(d.rightValue)} r={hoverIdx === i ? 4.8 : 3} fill="#1A1C23" stroke={rightColor} strokeWidth="2" className="transition-all duration-150" />
            </g>
          ))}

        {labelIndices.map((idx) => (
          <text key={idx} x={xAt(idx)} y={h - 6} textAnchor="middle" fontSize="10" fill="#9CA3AF" className="font-mono">
            {data[idx]?.label}
          </text>
        ))}

        {/* Invisible hover/tap hit targets */}
        {data.map((_, i) => {
          const sliceW = plotW / Math.max(1, data.length);
          return (
            <rect
              key={`hit-${i}`}
              x={xAt(i) - sliceW / 2}
              y={padT}
              width={Math.max(8, sliceW)}
              height={plotH}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
              onClick={() => setHoverIdx(hoverIdx === i ? null : i)}
            />
          );
        })}

        {hoverIdx !== null && (
          <line x1={xAt(hoverIdx)} x2={xAt(hoverIdx)} y1={padT} y2={padT + plotH} stroke="rgba(255,255,255,0.28)" strokeDasharray="3 3" />
        )}
      </svg>

      {active && hoverIdx !== null && (
        <div className="mt-1.5 px-3 py-1.5 rounded-lg biz-glass-popover text-[#F3F4F6] text-[11px] flex flex-wrap items-center justify-between gap-2 animate-popover-enter">
          <span className="font-mono font-semibold text-[#FF5533]">{active.label}</span>
          <span className="font-mono tabular-nums">
            {leftLabel}: {active.leftValue.toLocaleString(undefined, { maximumFractionDigits: 1 })} · {rightLabel}:{' '}
            {active.rightValue.toLocaleString(undefined, { maximumFractionDigits: 1 })}
          </span>
        </div>
      )}
    </div>
  );
}

// 2. Multi-segment Donut Chart (Order Status & By Category)
export function DonutRingChart({
  segments,
  centerValue,
  centerLabel,
}: {
  segments: { label: string; value: number; pct: number; color: string }[];
  centerValue: string;
  centerLabel: string;
}) {
  const total = segments.reduce((s, x) => s + x.value, 0) || 1;
  const r = 52;
  const cx = 70;
  const cy = 70;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 140 140" className="w-40 h-40" role="img" aria-label={centerLabel}>
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="16" />
        {segments.map((seg, i) => {
          const frac = seg.value / total;
          const dash = Math.max(0, frac * circ - 1.5);
          const dashOffset = -offset * circ;
          offset += frac;
          return (
            <circle
              key={i}
              cx={cx}
              cy={cy}
              r={r}
              fill="none"
              stroke={seg.color}
              strokeWidth="16"
              strokeDasharray={`${dash} ${circ}`}
              strokeDashoffset={dashOffset}
              transform={`rotate(-90 ${cx} ${cy})`}
              style={{
                transition: 'stroke-dasharray 550ms cubic-bezier(0.16, 1, 0.3, 1), stroke-dashoffset 550ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            />
          );
        })}
        <text x={cx} y={cy - 2} textAnchor="middle" fontSize="19" fontWeight="700" fill="#F3F4F6" className="font-mono tabular-nums">
          {centerValue}
        </text>
        <text x={cx} y={cy + 15} textAnchor="middle" fontSize="10.5" fill="#9CA3AF">
          {centerLabel}
        </text>
      </svg>

      <div className="w-full space-y-1.5 mt-2">
        {segments.map((seg, idx) => (
          <div key={idx} className="flex items-center justify-between text-xs gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
              <span className="text-[#E5E7EB] truncate">{seg.label}</span>
            </div>
            <span className="font-mono text-[#9CA3AF] tabular-nums shrink-0">
              {formatCompact(seg.value)} ({seg.pct.toFixed(1)}%)
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// 3. Horizontal Bar Chart (Top Product Categories / Feature Importance)
export function HorizontalBarChart({
  items,
  unitSuffix = '%',
  diverging = false,
}: {
  items: { label: string; value: number; displayValue: string; subLabel?: string }[];
  unitSuffix?: string;
  diverging?: boolean;
}) {
  if (items.length === 0) {
    return <div className="py-8 text-center text-xs text-[#9CA3AF]">No items available</div>;
  }

  const maxAbs = Math.max(1e-6, ...items.map((x) => Math.abs(x.value)));

  return (
    <div className="space-y-3">
      {items.map((item, idx) => {
        const pctWidth = Math.min(100, Math.max(4, (Math.abs(item.value) / maxAbs) * 100));
        const isNegative = diverging && item.value < 0;
        const barBg = isNegative
          ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
          : 'bg-gradient-to-r from-[#FF5533] to-[#FF8A70]';

        return (
          <div key={`${item.label}-${idx}`} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#E5E7EB] truncate" title={item.label}>
                {item.label}
                {item.subLabel && <span className="text-[#9CA3AF] font-normal ml-1.5">({item.subLabel})</span>}
              </span>
              <span className="font-mono font-semibold text-[#F3F4F6] tabular-nums shrink-0">
                {item.displayValue}
                {!item.displayValue.includes(unitSuffix) && unitSuffix !== '' ? unitSuffix : ''}
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-white/[0.07] overflow-hidden">
              <div
                className={`h-full rounded-full animate-bar-scale-x ${barBg}`}
                style={{ width: `${pctWidth}%`, animationDelay: `${idx * 40}ms` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

// 4. On-Time Delivery Circular Gauge
export function OnTimeGaugeRing({ pct, label = 'On-Time Delivery' }: { pct: number; label?: string }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const r = 46;
  const circ = 2 * Math.PI * r;
  const dash = (clamped / 100) * circ;

  return (
    <svg viewBox="0 0 120 120" className="w-32 h-32 mx-auto" role="img" aria-label={`${clamped.toFixed(1)}% ${label}`}>
      <circle cx="60" cy="60" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="11" />
      <circle
        cx="60"
        cy="60"
        r={r}
        fill="none"
        stroke="#10B981"
        strokeWidth="11"
        strokeLinecap="round"
        strokeDasharray={`${dash} ${circ}`}
        transform="rotate(-90 60 60)"
        style={{ transition: 'stroke-dasharray 650ms cubic-bezier(0.16, 1, 0.3, 1)' }}
      />
      <text x="60" y="57" textAnchor="middle" fontSize="19" fontWeight="700" fill="#F3F4F6" className="font-mono tabular-nums">
        {clamped.toFixed(1)}%
      </text>
      <text x="60" y="73" textAnchor="middle" fontSize="9.5" fill="#9CA3AF">
        {label}
      </text>
    </svg>
  );
}

// 5. Chronological Forecast Chart with 95% CI Shading
export function ForecastConfidenceChart({ points }: { points: ForecastPoint[] }) {
  if (points.length === 0) return null;
  const w = 680;
  const h = 250;
  const padL = 50;
  const padR = 20;
  const padT = 20;
  const padB = 30;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const allVals = points.flatMap((p) =>
    [p.actual, p.predicted, p.upper95, p.lower95].filter((v): v is number => v !== null)
  );
  const maxVal = Math.max(1, ...allVals) * 1.1;

  const xAt = (i: number) => padL + (i / Math.max(1, points.length - 1)) * plotW;
  const yAt = (v: number) => padT + plotH - (v / maxVal) * plotH;

  const actualCoords = points
    .map((p, i) => (p.actual !== null ? `${xAt(i).toFixed(1)},${yAt(p.actual).toFixed(1)}` : null))
    .filter((s): s is string => s !== null);

  const predIndices = points
    .map((p, i) => (p.predicted !== null ? i : -1))
    .filter((i) => i >= 0);

  const predPath = predIndices
    .map((idx, k) => `${k === 0 ? 'M' : 'L'} ${xAt(idx).toFixed(1)} ${yAt(points[idx].predicted as number).toFixed(1)}`)
    .join(' ');

  let ciPolygon = '';
  if (predIndices.length >= 2) {
    const upperPts = predIndices.map((idx) => `${xAt(idx).toFixed(1)},${yAt(points[idx].upper95 ?? (points[idx].predicted as number)).toFixed(1)}`);
    const lowerPts = [...predIndices]
      .reverse()
      .map((idx) => `${xAt(idx).toFixed(1)},${yAt(points[idx].lower95 ?? (points[idx].predicted as number)).toFixed(1)}`);
    ciPolygon = [...upperPts, ...lowerPts].join(' ');
  }

  const firstTestIdx = points.findIndex((p) => p.splitRole === 'test');
  const firstFutureIdx = points.findIndex((p) => p.splitRole === 'future');

  const gridTicks = [0, 0.25, 0.5, 0.75, 1];
  const labelIndices = [0, Math.floor(points.length * 0.33), Math.floor(points.length * 0.66), points.length - 1];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-center gap-5 text-xs mb-2">
        <span className="flex items-center gap-1.5 text-[#E5E7EB] font-medium">
          <span className="w-2.5 h-2.5 rounded-full bg-[#FF5533]" /> Historical Actual
        </span>
        <span className="flex items-center gap-1.5 text-[#E5E7EB] font-medium">
          <span className="w-4 border-t-2 border-dashed border-[#8B5CF6]" /> Model Forecast
        </span>
        <span className="flex items-center gap-1.5 text-[#E5E7EB] font-medium">
          <span className="w-3 h-3 rounded-sm bg-violet-500/25 border border-violet-400/50" /> 95% Confidence Band
        </span>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto" role="img" aria-label="Chronological Forecast Chart">
        {gridTicks.map((t, idx) => {
          const y = padT + plotH * (1 - t);
          return (
            <g key={idx}>
              <line x1={padL} x2={w - padR} y1={y} y2={y} stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
              <text x={padL - 8} y={y + 3.5} textAnchor="end" fontSize="10" fill="#9CA3AF" className="font-mono">
                {formatCompact(maxVal * t)}
              </text>
            </g>
          );
        })}

        {firstTestIdx > 0 && (
          <g>
            <line x1={xAt(firstTestIdx)} x2={xAt(firstTestIdx)} y1={padT} y2={padT + plotH} stroke="rgba(255,255,255,0.22)" strokeDasharray="3 3" />
            <text x={xAt(firstTestIdx) + 4} y={padT + 11} fontSize="9.5" fill="#9CA3AF" className="font-mono">
              Test Split
            </text>
          </g>
        )}

        {firstFutureIdx > 0 && (
          <g>
            <line x1={xAt(firstFutureIdx)} x2={xAt(firstFutureIdx)} y1={padT} y2={padT + plotH} stroke="#8B5CF6" strokeDasharray="4 4" opacity="0.7" />
            <text x={xAt(firstFutureIdx) + 4} y={padT + 11} fontSize="9.5" fill="#A78BFA" fontWeight="600" className="font-mono">
              Forecast Horizon
            </text>
          </g>
        )}

        {ciPolygon && <polygon points={ciPolygon} fill="#8B5CF6" opacity="0.22" />}
        {actualCoords.length > 0 && (
          <path d={`M ${actualCoords.join(' L ')}`} pathLength={1} fill="none" stroke="#FF5533" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" className="animate-draw-line" />
        )}
        {predPath && (
          <path d={predPath} fill="none" stroke="#8B5CF6" strokeWidth="2.3" strokeDasharray="5 4" strokeLinecap="round" />
        )}

        {labelIndices.map((idx) => (
          <text key={idx} x={xAt(idx)} y={h - 7} textAnchor="middle" fontSize="10" fill="#9CA3AF" className="font-mono">
            {points[idx]?.label}
          </text>
        ))}
      </svg>
    </div>
  );
}

// 6. Anomaly Alerts Chart
export function AnomalySeriesChart({
  observations,
  selectedDate,
  onSelectObservation,
}: {
  observations: AnomalyObservation[];
  selectedDate: string | null;
  onSelectObservation: (obs: AnomalyObservation) => void;
}) {
  if (observations.length === 0) return null;
  const w = 640;
  const h = 225;
  const padL = 48;
  const padR = 16;
  const padT = 18;
  const padB = 28;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const maxV = Math.max(1, ...observations.map((o) => o.observed)) * 1.15;
  const xAt = (i: number) => padL + (i / Math.max(1, observations.length - 1)) * plotW;
  const yAt = (v: number) => padT + plotH - (v / maxV) * plotH;

  const linePath = observations
    .map((o, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(o.observed).toFixed(1)}`)
    .join(' ');

  const gridTicks = [0, 0.25, 0.5, 0.75, 1];
  const labelIndices = [0, Math.floor(observations.length * 0.33), Math.floor(observations.length * 0.66), observations.length - 1];

  return (
    <div>
      <div className="flex items-center justify-center gap-6 text-xs mb-2">
        <span className="flex items-center gap-1.5 text-[#E5E7EB] font-medium">
          <span className="w-2.5 h-2.5 rounded-full bg-[#38BDF8]" /> Normal
        </span>
        <span className="flex items-center gap-1.5 text-[#E5E7EB] font-medium">
          <span className="w-0 h-0 border-l-[5px] border-l-transparent border-r-[5px] border-r-transparent border-b-[9px] border-b-[#FF5533]" /> Anomaly
        </span>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto" role="img" aria-label="Anomaly detection time series chart">
        {gridTicks.map((t, idx) => {
          const y = padT + plotH * (1 - t);
          return (
            <g key={idx}>
              <line x1={padL} x2={w - padR} y1={y} y2={y} stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
              <text x={padL - 8} y={y + 3.5} textAnchor="end" fontSize="10" fill="#9CA3AF" className="font-mono">
                {formatCompact(maxV * t)}
              </text>
            </g>
          );
        })}

        {/* Shaded coral-red columns behind anomalous observations */}
        {observations.map((o, i) =>
          o.isAnomaly ? (
            <rect
              key={`shade-${o.date}`}
              x={xAt(i) - 10}
              y={padT}
              width={20}
              height={plotH}
              fill="#FF5533"
              opacity={selectedDate === o.date ? 0.3 : 0.14}
            />
          ) : null
        )}

        <path d={linePath} pathLength={1} fill="none" stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="animate-draw-line" />

        {observations.map((o, i) => {
          const cx = xAt(i);
          const cy = yAt(o.observed);
          if (o.isAnomaly) {
            return (
              <polygon
                key={o.date}
                points={`${cx},${cy - 6} ${cx - 5.5},${cy + 4.5} ${cx + 5.5},${cy + 4.5}`}
                fill="#FF5533"
                stroke="#1A1C23"
                strokeWidth="1.2"
                className="cursor-pointer transition-transform duration-150 hover:scale-125"
                style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
                onClick={() => onSelectObservation(o)}
              />
            );
          }
          if (observations.length <= 60) {
            return (
              <circle
                key={o.date}
                cx={cx}
                cy={cy}
                r={2.8}
                fill="#38BDF8"
                stroke="#1A1C23"
                strokeWidth="1"
              />
            );
          }
          return null;
        })}

        {labelIndices.map((idx) => (
          <text key={idx} x={xAt(idx)} y={h - 7} textAnchor="middle" fontSize="10" fill="#9CA3AF" className="font-mono">
            {observations[idx]?.label}
          </text>
        ))}
      </svg>
    </div>
  );
}

// 7. Grouped Vertical Bar Chart (Delivery Trends On-Time vs Late)
export function GroupedDeliveryBarChart({
  data,
}: {
  data: { label: string; onTimeCount: number; lateCount: number }[];
}) {
  if (data.length === 0) return null;
  const recent = data.slice(-10);
  const w = 480;
  const h = 190;
  const padL = 40;
  const padR = 12;
  const padT = 16;
  const padB = 28;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const maxVal = Math.max(1, ...recent.flatMap((d) => [d.onTimeCount, d.lateCount])) * 1.15;

  const groupW = plotW / recent.length;
  const barW = Math.min(18, Math.max(6, groupW * 0.34));

  return (
    <div>
      <div className="flex items-center justify-center gap-5 text-xs mb-2">
        <span className="flex items-center gap-1.5 text-[#E5E7EB] font-medium">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#10B981]" /> On-Time
        </span>
        <span className="flex items-center gap-1.5 text-[#E5E7EB] font-medium">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#FF5533]" /> Late
        </span>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto" role="img" aria-label="On-Time vs Late delivery monthly bar chart">
        {[0, 0.5, 1].map((t, idx) => {
          const y = padT + plotH * (1 - t);
          return (
            <g key={idx}>
              <line x1={padL} x2={w - padR} y1={y} y2={y} stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
              <text x={padL - 6} y={y + 3.5} textAnchor="end" fontSize="9.5" fill="#9CA3AF" className="font-mono">
                {formatCompact(maxVal * t)}
              </text>
            </g>
          );
        })}

        {recent.map((d, i) => {
          const centerX = padL + i * groupW + groupW / 2;
          const hOn = (d.onTimeCount / maxVal) * plotH;
          const hLate = (d.lateCount / maxVal) * plotH;
          return (
            <g key={d.label}>
              <rect
                x={centerX - barW - 1.5}
                y={padT + plotH - hOn}
                width={barW}
                height={Math.max(2, hOn)}
                rx="3"
                fill="#10B981"
                className="animate-bar-scale-y"
                style={{ animationDelay: `${i * 35}ms` }}
              />
              <rect
                x={centerX + 1.5}
                y={padT + plotH - hLate}
                width={barW}
                height={Math.max(2, hLate)}
                rx="3"
                fill="#FF5533"
                className="animate-bar-scale-y"
                style={{ animationDelay: `${i * 35 + 25}ms` }}
              />
              <text x={centerX} y={h - 7} textAnchor="middle" fontSize="9.5" fill="#9CA3AF" className="font-mono">
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// 8. Explorer Dynamic Chart (Bar, Line, Pie/Donut, Histogram, Scatter)
export function ExplorerDynamicChart({
  chartType,
  rows,
  xCol,
  yCol,
}: {
  chartType: 'bar' | 'line' | 'pie' | 'histogram' | 'scatter';
  rows: Record<string, string>[];
  xCol: string;
  yCol: string;
}) {
  if (rows.length === 0 || !xCol) {
    return <div className="py-12 text-center text-xs text-[#9CA3AF]">Select columns and ensure records match filters.</div>;
  }

  if (chartType === 'histogram') {
    const nums = rows.map((r) => Number(r[xCol])).filter((n) => Number.isFinite(n));
    if (nums.length === 0) {
      return <div className="py-12 text-center text-xs text-amber-400">Select a numeric column for a Histogram.</div>;
    }
    const min = Math.min(...nums);
    const max = Math.max(...nums);
    const bins = 8;
    const step = Math.max(1e-6, (max - min) / bins);
    const counts = new Array(bins).fill(0);
    for (const v of nums) {
      const idx = Math.min(bins - 1, Math.floor((v - min) / step));
      counts[idx]++;
    }
    const maxCnt = Math.max(1, ...counts);
    return (
      <div className="space-y-2.5 pt-2">
        {counts.map((c, i) => {
          const lo = min + i * step;
          const hi = lo + step;
          return (
            <div key={i} className="flex items-center gap-3 text-xs">
              <span className="w-32 font-mono text-[#9CA3AF] truncate shrink-0">
                {lo.toFixed(1)} – {hi.toFixed(1)}
              </span>
              <div className="flex-1 h-4 rounded-full bg-white/[0.07] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#FF5533] animate-bar-scale-x"
                  style={{ width: `${(c / maxCnt) * 100}%`, animationDelay: `${i * 35}ms` }}
                />
              </div>
              <span className="w-16 text-right font-mono text-[#E5E7EB] tabular-nums">{c.toLocaleString()}</span>
            </div>
          );
        })}
      </div>
    );
  }

  if (chartType === 'scatter') {
    const pts = rows
      .slice(0, 400)
      .map((r) => ({ x: Number(r[xCol]), y: Number(r[yCol]) }))
      .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
    if (pts.length === 0) {
      return <div className="py-12 text-center text-xs text-amber-400">Both X and Y columns must be numeric for a Scatter plot.</div>;
    }
    const minX = Math.min(...pts.map((p) => p.x));
    const maxX = Math.max(...pts.map((p) => p.x));
    const minY = Math.min(...pts.map((p) => p.y));
    const maxY = Math.max(...pts.map((p) => p.y));
    const spanX = maxX - minX || 1;
    const spanY = maxY - minY || 1;
    const w = 600, h = 230, pad = 42;
    return (
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto" role="img" aria-label={`Scatter plot of ${yCol} vs ${xCol}`}>
        <line x1={pad} x2={w - 16} y1={h - pad} y2={h - pad} stroke="rgba(255,255,255,0.18)" />
        <line x1={pad} x2={pad} y1={16} y2={h - pad} stroke="rgba(255,255,255,0.18)" />
        {pts.map((p, idx) => {
          const cx = pad + ((p.x - minX) / spanX) * (w - pad - 24);
          const cy = h - pad - ((p.y - minY) / spanY) * (h - pad - 24);
          return <circle key={idx} cx={cx} cy={cy} r={3.2} fill="#FF5533" opacity="0.72" />;
        })}
        <text x={w / 2} y={h - 10} textAnchor="middle" fontSize="10.5" fill="#9CA3AF" className="font-mono">
          {xCol}
        </text>
        <text x={14} y={h / 2} textAnchor="middle" fontSize="10.5" fill="#9CA3AF" className="font-mono" transform={`rotate(-90 14 ${h / 2})`}>
          {yCol}
        </text>
      </svg>
    );
  }

  // Group by xCol
  const groups = new Map<string, { count: number; sumY: number }>();
  for (const r of rows) {
    const key = (r[xCol] || 'n/a').slice(0, 28);
    const yVal = Number(r[yCol]);
    const g = groups.get(key) ?? { count: 0, sumY: 0 };
    g.count += 1;
    if (Number.isFinite(yVal)) g.sumY += yVal;
    groups.set(key, g);
  }

  const useNumericY = yCol !== '__count__' && [...groups.values()].some((g) => g.sumY !== 0);
  const aggregated = [...groups.entries()]
    .map(([label, g]) => ({ label, value: useNumericY ? g.sumY : g.count }))
    .sort((a, b) => (chartType === 'line' ? a.label.localeCompare(b.label) : b.value - a.value))
    .slice(0, chartType === 'line' ? 24 : 8);

  if (chartType === 'pie') {
    const total = aggregated.reduce((s, x) => s + x.value, 0) || 1;
    const palette = ['#FF5533', '#8B5CF6', '#10B981', '#F59E0B', '#38BDF8', '#EC4899', '#9CA3AF', '#14B8A6'];
    return (
      <div className="max-w-sm mx-auto">
        <DonutRingChart
          centerValue={formatCompact(total)}
          centerLabel={useNumericY ? yCol : 'Records'}
          segments={aggregated.map((a, idx) => ({
            label: a.label,
            value: a.value,
            pct: (a.value / total) * 100,
            color: palette[idx % palette.length],
          }))}
        />
      </div>
    );
  }

  if (chartType === 'line') {
    return (
      <DualTrendLineChart
        data={aggregated.map((a) => ({ label: a.label, leftValue: a.value, rightValue: a.value }))}
        leftLabel={useNumericY ? `Sum(${yCol})` : 'Record Count'}
        rightLabel={useNumericY ? `Sum(${yCol})` : 'Record Count'}
      />
    );
  }

  return (
    <HorizontalBarChart
      unitSuffix=""
      items={aggregated.map((a) => ({
        label: a.label,
        value: a.value,
        displayValue: a.value.toLocaleString(undefined, { maximumFractionDigits: 1 }),
      }))}
    />
  );
}
