import React from 'react';
import { Database, ExternalLink, Upload, X } from 'lucide-react';
import { OLIST_DATASET_SOURCE } from '../olist/schema';

export function WelcomeIllustrationSvg() {
  return (
    <svg
      viewBox="0 0 360 150"
      className="w-60 sm:w-76 h-auto select-none pointer-events-none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="screenGradDark" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#1A1C23" />
          <stop offset="100%" stopColor="#121316" />
        </linearGradient>
        <linearGradient id="barCoral" x1="0%" y1="100%" x2="0%" y2="0%">
          <stop offset="0%" stopColor="#FF5533" />
          <stop offset="100%" stopColor="#FF8A70" />
        </linearGradient>
        <linearGradient id="chipDark" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FF5533" />
          <stop offset="100%" stopColor="#D9381A" />
        </linearGradient>
      </defs>

      {/* Subtle warm radial halos */}
      <circle cx="95" cy="74" r="54" fill="#FF5533" opacity="0.08" />
      <circle cx="275" cy="68" r="46" fill="#8B5CF6" opacity="0.08" />

      {/* Floating analytics mini card left */}
      <g className="animate-ambient-float">
        <rect x="20" y="54" width="54" height="44" rx="8" fill="#1A1C23" stroke="rgba(255,255,255,0.14)" />
        <rect x="30" y="74" width="7" height="14" rx="2" fill="rgba(255,85,51,0.35)" />
        <rect x="41" y="68" width="7" height="20" rx="2" fill="rgba(255,85,51,0.65)" />
        <rect x="52" y="62" width="7" height="26" rx="2" fill="#FF5533" />
      </g>

      {/* Monitor / console bezel */}
      <path d="M98 20 L236 10 L226 112 L90 116 Z" fill="#2A2D38" stroke="rgba(255,255,255,0.14)" />
      <path d="M104 26 L229 17 L220 106 L97 110 Z" fill="url(#screenGradDark)" />

      {/* Bars inside screen */}
      <rect x="116" y="78" width="11" height="24" rx="2" fill="url(#barCoral)" opacity="0.45" />
      <rect x="133" y="68" width="11" height="33" rx="2" fill="url(#barCoral)" opacity="0.6" />
      <rect x="150" y="58" width="11" height="42" rx="2" fill="url(#barCoral)" opacity="0.75" />
      <rect x="167" y="48" width="11" height="51" rx="2" fill="url(#barCoral)" opacity="0.9" />
      <rect x="184" y="38" width="11" height="60" rx="2" fill="url(#barCoral)" />

      {/* Upward trend line */}
      <path
        d="M114 66 Q146 58 164 47 T202 27"
        pathLength={1}
        fill="none"
        stroke="#10B981"
        strokeWidth="3"
        strokeLinecap="round"
        className="animate-draw-line"
      />
      <polygon points="206,24 196,25 202,33" fill="#10B981" />

      {/* Console base */}
      <path d="M68 118 L244 114 L228 134 L50 136 Z" fill="#262933" />
      <path d="M84 120 L226 117 L218 128 L76 129 Z" fill="#323644" />

      {/* AI Compute Chip right */}
      <g className="animate-ambient-float" style={{ animationDelay: '0.8s' }}>
        <g transform="translate(248, 52)">
          <line x1="-10" y1="16" x2="0" y2="16" stroke="#FF785A" strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />
          <line x1="-10" y1="28" x2="0" y2="28" stroke="#FF785A" strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />
          <line x1="-10" y1="40" x2="0" y2="40" stroke="#FF785A" strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />
          <line x1="56" y1="16" x2="66" y2="16" stroke="#FF785A" strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />
          <line x1="56" y1="28" x2="66" y2="28" stroke="#FF785A" strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />
          <line x1="56" y1="40" x2="66" y2="40" stroke="#FF785A" strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />
          <line x1="16" y1="-10" x2="16" y2="0" stroke="#FF785A" strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />
          <line x1="28" y1="-10" x2="28" y2="0" stroke="#FF785A" strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />
          <line x1="40" y1="-10" x2="40" y2="0" stroke="#FF785A" strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />
          <line x1="16" y1="56" x2="16" y2="66" stroke="#FF785A" strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />
          <line x1="28" y1="56" x2="28" y2="66" stroke="#FF785A" strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />
          <line x1="40" y1="56" x2="40" y2="66" stroke="#FF785A" strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />

          <rect x="0" y="0" width="56" height="56" rx="10" fill="url(#chipDark)" />
          <rect x="6" y="6" width="44" height="44" rx="7" fill="#121316" opacity="0.25" />
          <text
            x="28"
            y="35"
            textAnchor="middle"
            fill="#121316"
            fontSize="19"
            fontWeight="800"
            fontFamily="Syne, sans-serif"
          >
            AI
          </text>
        </g>
      </g>
    </svg>
  );
}

export function SidebarAiBrainSvg() {
  return (
    <svg viewBox="0 0 120 72" className="w-20 h-12 mx-auto mb-1.5 animate-ambient-float" aria-hidden="true">
      <defs>
        <radialGradient id="brainGlowOrange" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FF5533" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#1A1C23" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="60" cy="36" r="34" fill="url(#brainGlowOrange)" />
      <path d="M18 24 H36 L44 30 M14 38 H34 M20 50 H38 L46 42" stroke="#FF785A" strokeWidth="1.2" fill="none" opacity="0.65" />
      <path d="M102 24 H84 L76 30 M106 38 H86 M100 50 H82 L74 42" stroke="#10B981" strokeWidth="1.2" fill="none" opacity="0.65" />
      <circle cx="18" cy="24" r="2" fill="#FF785A" />
      <circle cx="14" cy="38" r="2" fill="#FF785A" />
      <circle cx="20" cy="50" r="2" fill="#FF785A" />
      <circle cx="102" cy="24" r="2" fill="#10B981" />
      <circle cx="106" cy="38" r="2" fill="#10B981" />
      <circle cx="100" cy="50" r="2" fill="#10B981" />
      <path
        d="M46 50 C40 48 37 42 38 35 C36 27 42 18 52 17 C55 14 65 14 68 17 C78 18 84 27 82 35 C83 42 80 48 74 50 L72 56 H48 Z"
        fill="#121316"
        stroke="#FF5533"
        strokeWidth="1.5"
      />
      <path
        d="M60 18 V52 M48 28 C53 28 55 32 52 36 M72 28 C67 28 65 32 68 36 M48 42 C53 41 56 44 54 48 M72 42 C67 41 64 44 66 48"
        stroke="#FF8A70"
        strokeWidth="1.2"
        fill="none"
        strokeLinecap="round"
      />
    </svg>
  );
}

interface EmptyDatasetStateProps {
  title?: string;
  description?: string;
  missingTables?: string[];
  onGoToDatasets: () => void;
  onLoadBenchmarkDataset?: () => void;
}

export function EmptyDatasetState({
  title = 'Import the Olist Brazilian E-Commerce Dataset to Begin',
  description = 'BusinessAI calculates every KPI, forecast, anomaly scan, and explainable ML prediction strictly from your imported Olist CSV files—no synthetic or placeholder metrics are ever fabricated.',
  missingTables,
  onGoToDatasets,
  onLoadBenchmarkDataset,
}: EmptyDatasetStateProps) {
  return (
    <div className="biz-card animate-card-stagger p-6 sm:p-8 max-w-3xl mx-auto my-4 text-center">
      <div className="w-14 h-14 rounded-xl bg-[#FF5533]/12 border border-[#FF5533]/25 text-[#FF5533] flex items-center justify-center mx-auto mb-4">
        <Database className="w-7 h-7" />
      </div>
      <h2 className="font-display text-xl font-bold text-[#F3F4F6] mb-2">{title}</h2>
      <p className="text-sm text-[#9CA3AF] max-w-xl mx-auto mb-5 leading-relaxed">{description}</p>

      {missingTables && missingTables.length > 0 && (
        <div className="biz-glass-subtle rounded-xl p-4 mb-5 text-left max-w-xl mx-auto">
          <p className="text-xs font-semibold text-[#F3F4F6] mb-2">
            Required / Recommended Olist CSV files:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs font-mono text-[#9CA3AF]">
            {missingTables.map((name) => (
              <div key={name} className="truncate">
                • {name}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={onGoToDatasets}
          className="biz-btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs sm:text-sm min-h-[42px]"
        >
          <Upload className="w-4 h-4" />
          <span>Go to Dataset Management</span>
        </button>
        {onLoadBenchmarkDataset && (
          <button
            type="button"
            onClick={onLoadBenchmarkDataset}
            className="biz-btn-secondary biz-press inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold min-h-[42px]"
          >
            <Database className="w-4 h-4 text-[#FF5533]" />
            <span>Load 10,500-Record Benchmark</span>
          </button>
        )}
        <a
          href={OLIST_DATASET_SOURCE.url}
          target="_blank"
          rel="noopener noreferrer"
          className="biz-btn-secondary biz-press inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-medium min-h-[42px]"
        >
          <span>Official Kaggle Source ({OLIST_DATASET_SOURCE.license})</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    </div>
  );
}

interface KpiPastelCardProps {
  title: string;
  value: string;
  deltaText?: string;
  deltaPositive?: boolean | null;
  subtitle?: string;
  tone: 'blue' | 'green' | 'purple' | 'amber';
  icon: React.ReactNode;
  sparkValues?: number[];
  staggerIndex?: number;
}

export function KpiPastelCard({
  title,
  value,
  deltaText,
  deltaPositive,
  subtitle,
  tone,
  icon,
  sparkValues = [],
  staggerIndex = 0,
}: KpiPastelCardProps) {
  const toneStyles = {
    blue: {
      iconBg: 'bg-[#FF5533]/12 text-[#FF6B4D] border-[#FF5533]/25',
      stroke: '#FF5533',
      fill: '#FF5533',
    },
    green: {
      iconBg: 'bg-emerald-500/12 text-emerald-400 border-emerald-500/25',
      stroke: '#10B981',
      fill: '#10B981',
    },
    purple: {
      iconBg: 'bg-violet-500/12 text-violet-400 border-violet-500/25',
      stroke: '#8B5CF6',
      fill: '#8B5CF6',
    },
    amber: {
      iconBg: 'bg-amber-500/12 text-amber-400 border-amber-500/25',
      stroke: '#F59E0B',
      fill: '#F59E0B',
    },
  }[tone];

  const renderSpark = () => {
    const pts = sparkValues.length >= 2 ? sparkValues : [0, 0];
    const min = Math.min(...pts);
    const max = Math.max(...pts);
    const span = max - min;
    const width = 180;
    const height = 28;
    const coords = pts.map((v, i) => {
      const x = (i / (pts.length - 1)) * width;
      const y = span === 0 ? height / 2 : height - 4 - ((v - min) / span) * (height - 8);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const linePath = `M ${coords.join(' L ')}`;
    const areaPath = `${linePath} L ${width},${height} L 0,${height} Z`;

    return (
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-7 overflow-visible mt-2" preserveAspectRatio="none" aria-hidden="true">
        <path d={areaPath} fill={toneStyles.fill} opacity="0.14" />
        <path
          d={linePath}
          pathLength={1}
          fill="none"
          stroke={toneStyles.stroke}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="animate-draw-line"
        />
      </svg>
    );
  };

  return (
    <div
      className="biz-card biz-card-interactive animate-card-stagger p-5 flex flex-col justify-between"
      style={{ '--stagger': staggerIndex } as React.CSSProperties}
    >
      <div>
        <div className="flex items-center justify-between gap-2.5 mb-2.5">
          <span className="biz-label leading-snug">{title}</span>
          <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${toneStyles.iconBg}`}>
            {icon}
          </div>
        </div>
        <div className="flex items-baseline justify-between gap-2 flex-wrap">
          <div className="font-display text-2xl sm:text-[1.75rem] font-bold text-[#F3F4F6] tabular-nums leading-tight">
            {value}
          </div>
          {deltaText && (
            <span
              className={`px-2 py-0.5 rounded font-mono text-[11px] font-semibold tabular-nums shrink-0 ${
                deltaPositive === true
                  ? 'bg-emerald-500/12 text-emerald-400 border border-emerald-500/20'
                  : deltaPositive === false
                    ? 'bg-rose-500/12 text-rose-400 border border-rose-500/20'
                    : 'bg-white/[0.06] text-[#9CA3AF] border border-white/[0.08]'
              }`}
            >
              {deltaText}
            </span>
          )}
        </div>
        {subtitle && <div className="text-[11px] font-mono text-[#9CA3AF] mt-1.5 leading-snug">{subtitle}</div>}
      </div>
      {sparkValues.length >= 2 && renderSpark()}
    </div>
  );
}

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export function ModalDialog({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-3xl',
  children,
}: ModalDialogProps) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3.5 sm:p-4 bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`biz-glass-popover rounded-2xl w-full ${maxWidthClass} max-h-[88vh] flex flex-col overflow-hidden animate-popover-enter`}
        style={{ transformOrigin: 'center center' }}
      >
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-white/[0.08] flex items-start justify-between gap-4 bg-[#1A1C23]/90">
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold text-[#F3F4F6] truncate">{title}</h3>
            {subtitle && <p className="text-xs text-[#9CA3AF] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="biz-press p-2 rounded-lg text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-white/[0.08] min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 bg-[#16181E] text-[#F3F4F6]">{children}</div>
      </div>
    </div>
  );
}
