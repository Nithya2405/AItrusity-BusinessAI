import React, { useMemo, useState } from 'react';
import { CheckCircle2, Clock, Sparkles, Star, XCircle } from 'lucide-react';
import type { BusinessRecommendation, RouteId } from '../olist/types';
import { EmptyDatasetState } from '../components/UiPrimitives';

interface RecommendationsPageProps {
  hasOrders: boolean;
  recommendations: BusinessRecommendation[];
  onUpdateStatus: (recId: string, status: BusinessRecommendation['status']) => Promise<void>;
  onNavigate: (route: RouteId) => void;
}

export function RecommendationsPage({
  hasOrders,
  recommendations,
  onUpdateStatus,
  onNavigate,
}: RecommendationsPageProps) {
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [selectedId, setSelectedId] = useState<string>('');

  const categories = useMemo(() => {
    const s = new Set<string>(recommendations.map((r) => r.category));
    return ['All', ...[...s]];
  }, [recommendations]);

  const filtered = useMemo(() => {
    if (categoryFilter === 'All') return recommendations;
    return recommendations.filter((r) => r.category === categoryFilter);
  }, [recommendations, categoryFilter]);

  const primaryRec = useMemo(() => {
    if (filtered.length === 0) return null;
    return filtered.find((r) => r.id === selectedId) ?? filtered[0];
  }, [filtered, selectedId]);

  const secondaryRecs = useMemo(() => {
    if (!primaryRec) return [];
    return filtered.filter((r) => r.id !== primaryRec.id);
  }, [filtered, primaryRec]);

  if (!hasOrders) {
    return (
      <div className="space-y-4 animate-view-fade">
        <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F3F4F6]">Business Recommendations</h1>
        <EmptyDatasetState onGoToDatasets={() => onNavigate('datasets')} />
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-view-fade">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F3F4F6]">Business Recommendations</h1>
          <p className="text-xs sm:text-sm text-[#9CA3AF] mt-0.5">
            Evidence-backed recommendations generated directly from detected Olist patterns
          </p>
        </div>

        <select
          aria-label="Filter recommendation category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="biz-input w-full sm:w-auto px-3 py-2 rounded-lg text-xs font-medium min-h-[40px]"
        >
          {categories.map((c) => (
            <option key={c} value={c}>
              {c === 'All' ? 'All Categories' : c}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 || !primaryRec ? (
        <div className="biz-card p-6 text-xs text-[#9CA3AF] text-center">
          No recommendations match the current filter, or additional Olist tables are needed to detect cross-table patterns.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: Featured Priority Recommendation */}
          <div
            className="biz-card animate-card-stagger p-5 sm:p-6 lg:col-span-7 flex flex-col justify-between space-y-5"
            style={{ '--stagger': 0 } as React.CSSProperties}
          >
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <Sparkles className="w-4 h-4 text-[#FF5533]" />
                  <span className="font-mono font-semibold text-[#FF5533]">{primaryRec.category}</span>
                  <span className="text-[#4B5563]">·</span>
                  <span className="text-[#9CA3AF]">Status: {primaryRec.status}</span>
                </div>
                <span
                  className={`text-xs font-mono font-bold px-2.5 py-1 rounded-md ${
                    primaryRec.priority === 'High'
                      ? 'bg-[#FF5533]/15 text-[#FF6B4D] border border-[#FF5533]/30'
                      : primaryRec.priority === 'Medium'
                        ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                        : 'bg-white/[0.06] text-[#9CA3AF] border border-white/[0.1]'
                  }`}
                >
                  {primaryRec.priority} Priority
                </span>
              </div>

              <h2 className="font-display text-lg font-bold text-[#F3F4F6]">{primaryRec.title}</h2>

              <div className="p-3.5 rounded-xl biz-glass-banner text-xs text-[#D1D5DB] leading-relaxed">
                <strong className="text-[#F3F4F6] block mb-1">Why This Was Generated</strong>
                {primaryRec.whyGenerated}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-xl biz-glass-subtle">
                  <div className="font-bold text-[#F3F4F6] mb-2">Supporting Evidence</div>
                  <ul className="space-y-1.5 text-[#9CA3AF]">
                    {primaryRec.supportingEvidence.map((ev, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <span className="text-[#FF5533] font-bold">•</span>
                        <span>{ev}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="p-3.5 rounded-xl biz-glass-subtle">
                  <div className="font-bold text-[#F3F4F6] mb-2">Suggested Actions</div>
                  <ul className="space-y-1.5 text-[#9CA3AF]">
                    {primaryRec.suggestedActions.map((act, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{act}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-white/[0.08]">
              <button
                type="button"
                onClick={() => void onUpdateStatus(primaryRec.id, 'In Progress')}
                className="biz-btn-primary px-4 py-2 rounded-md text-xs min-h-[40px]"
              >
                Take Action
              </button>
              <button
                type="button"
                onClick={() => void onUpdateStatus(primaryRec.id, 'Resolved')}
                className="biz-press px-3.5 py-2 rounded-md border border-emerald-500/35 bg-emerald-500/12 text-emerald-300 hover:bg-emerald-500/20 text-xs font-semibold min-h-[40px]"
              >
                Mark Resolved
              </button>
              <button
                type="button"
                onClick={() => void onUpdateStatus(primaryRec.id, 'Dismissed')}
                className="biz-btn-secondary biz-press px-3.5 py-2 rounded-md text-xs font-semibold min-h-[40px]"
              >
                Dismiss
              </button>
            </div>
          </div>

          {/* Right: Other Recommendations Queue */}
          <div
            className="biz-card animate-card-stagger p-5 lg:col-span-5"
            style={{ '--stagger': 1 } as React.CSSProperties}
          >
            <h2 className="font-display text-base font-bold text-[#F3F4F6] mb-3">Other Recommendations</h2>
            <div className="space-y-2.5">
              {(secondaryRecs.length > 0 ? secondaryRecs : filtered).map((rec, idx) => (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => setSelectedId(rec.id)}
                  style={{ '--stagger': Math.min(idx, 6) } as React.CSSProperties}
                  className={`biz-press animate-card-stagger w-full text-left p-3.5 rounded-xl border transition-all flex items-start justify-between gap-3 ${
                    rec.id === primaryRec.id
                      ? 'bg-[#FF5533]/12 border-[#FF5533]/40'
                      : 'biz-glass-subtle hover:border-[#FF5533]/30 hover:bg-white/[0.05]'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="mt-0.5 shrink-0">
                      {rec.status === 'Resolved' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      ) : rec.status === 'In Progress' ? (
                        <Clock className="w-4 h-4 text-[#FF5533]" />
                      ) : rec.status === 'Dismissed' ? (
                        <XCircle className="w-4 h-4 text-[#6B7280]" />
                      ) : (
                        <Star className="w-4 h-4 text-amber-400" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#F3F4F6] leading-snug">{rec.title}</div>
                      <div className="text-[11px] font-mono text-[#9CA3AF] mt-0.5">
                        {rec.category} · {rec.priority} Priority · {rec.status}
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
