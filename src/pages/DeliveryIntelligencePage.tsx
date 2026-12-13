import React, { useMemo, useState } from 'react';
import { Calendar, Clock, Play, ShieldCheck, Truck } from 'lucide-react';
import { computeDeliveryIntelligence } from '../olist/analytics';
import type { MasterOrderRecord, RouteId } from '../olist/types';
import { GroupedDeliveryBarChart, OnTimeGaugeRing } from '../components/SvgCharts';
import { EmptyDatasetState } from '../components/UiPrimitives';
import { useCountUp } from '../utils/useCountUp';

interface DeliveryIntelligencePageProps {
  masterOrders: MasterOrderRecord[];
  onLogActivity: (title: string, detail: string) => void;
  onNavigate: (route: RouteId) => void;
}

export function DeliveryIntelligencePage({
  masterOrders,
  onLogActivity,
  onNavigate,
}: DeliveryIntelligencePageProps) {
  const [stateFilter, setStateFilter] = useState<string>('All');
  const [dateWindow, setDateWindow] = useState<'all' | '90d' | '180d'>('all');

  const states = useMemo(() => {
    const s = new Set<string>();
    for (const r of masterOrders) {
      if (r.customer_state && r.customer_state !== 'Unknown') s.add(r.customer_state);
    }
    return ['All', ...[...s].sort()];
  }, [masterOrders]);

  const dateBounds = useMemo(() => {
    if (masterOrders.length === 0 || dateWindow === 'all') {
      return { startDate: undefined, endDate: undefined };
    }
    const maxDate = masterOrders[masterOrders.length - 1].order_purchase_date;
    const days = dateWindow === '90d' ? 90 : 180;
    const startMs = Date.parse(`${maxDate}T00:00:00Z`) - days * 86_400_000;
    return { startDate: new Date(startMs).toISOString().slice(0, 10), endDate: maxDate };
  }, [masterOrders, dateWindow]);

  const result = useMemo(
    () =>
      computeDeliveryIntelligence(masterOrders, {
        stateFilter,
        startDate: dateBounds.startDate,
        endDate: dateBounds.endDate,
      }),
    [masterOrders, stateFilter, dateBounds]
  );

  if (masterOrders.length === 0) {
    return (
      <div className="space-y-4 animate-view-fade">
        <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F3F4F6]">Delivery Intelligence</h1>
        <EmptyDatasetState onGoToDatasets={() => onNavigate('datasets')} />
      </div>
    );
  }

  const maxHistCount = Math.max(1, ...result.delayHistogram.map((b) => b.count));
  const animatedLatePct = useCountUp(result.canRun ? result.latePct : 0);
  const animatedAvgDays = useCountUp(result.canRun ? result.avgDeliveryDays : 0);

  return (
    <div className="space-y-5 animate-view-fade">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F3F4F6]">Delivery Intelligence</h1>
          <p className="text-xs sm:text-sm text-[#9CA3AF] mt-0.5">
            Analyze historical Olist delivery SLA performance from real customer &amp; estimated timestamps
          </p>
        </div>

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap sm:items-center gap-2 w-full sm:w-auto">
          <select
            aria-label="Filter by state"
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            className="biz-input w-full sm:w-auto px-3 py-2 rounded-lg text-xs font-medium min-h-[40px]"
          >
            {states.map((s) => (
              <option key={s} value={s}>
                {s === 'All' ? 'All States' : `State: ${s}`}
              </option>
            ))}
          </select>

          <select
            aria-label="Delivery date range"
            value={dateWindow}
            onChange={(e) => setDateWindow(e.target.value as typeof dateWindow)}
            className="biz-input w-full sm:w-auto px-3 py-2 rounded-lg text-xs font-medium min-h-[40px]"
          >
            <option value="all">Full Dataset Range</option>
            <option value="180d">Last 6 Months</option>
            <option value="90d">Last 3 Months</option>
          </select>

          <button
            type="button"
            onClick={() =>
              onLogActivity(
                'Delivery SLA analysis refreshed',
                `${result.onTimePct.toFixed(1)}% on-time across ${result.deliveredWithDatesCount.toLocaleString()} delivered orders`
              )
            }
            className="biz-btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md text-xs min-h-[40px]"
          >
            <Play className="w-3.5 h-3.5" />
            <span>+ Analyze</span>
          </button>
        </div>
      </div>

      {/* Anti-Leakage & Timestamp Definition Note */}
      <div className="rounded-xl p-3.5 biz-glass-banner flex items-start gap-2.5 text-xs text-[#D1D5DB]">
        <ShieldCheck className="w-4 h-4 text-[#FF5533] shrink-0 mt-0.5" />
        <span>{result.leakageGuaranteeNote}</span>
      </div>

      {!result.canRun ? (
        <div className="biz-card p-6 text-xs text-amber-200 bg-amber-500/10 border-amber-500/30">
          {result.reasonIfUnavailable}
        </div>
      ) : (
        <>
          {/* Top 4-part Delivery Row */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-4">
            <div
              className="biz-card biz-card-interactive animate-card-stagger p-5 xl:col-span-3 flex flex-col justify-between text-center"
              style={{ '--stagger': 0 } as React.CSSProperties}
            >
              <h2 className="font-display text-sm font-bold text-[#F3F4F6] mb-2">Delivery Performance</h2>
              <OnTimeGaugeRing pct={result.onTimePct} />
              <div className="text-[11px] text-[#9CA3AF] mt-2 font-mono tabular-nums">
                {result.onTimeCount.toLocaleString()} on-time / {result.deliveredWithDatesCount.toLocaleString()} evaluated
              </div>
            </div>

            <div
              className="biz-card biz-card-interactive animate-card-stagger p-5 xl:col-span-2 flex flex-col items-center justify-center text-center"
              style={{ '--stagger': 1 } as React.CSSProperties}
            >
              <div className="biz-label mb-3">Late Deliveries</div>
              <div className="w-11 h-11 rounded-lg bg-[#FF5533]/12 text-[#FF5533] border border-[#FF5533]/25 flex items-center justify-center mb-2">
                <Clock className="w-5 h-5" />
              </div>
              <div className="font-display text-2xl font-bold text-[#F3F4F6] tabular-nums">
                {animatedLatePct.toFixed(1)}%
              </div>
              <div className="text-xs text-rose-400 font-medium mt-1 font-mono tabular-nums">
                {result.lateCount.toLocaleString()} late orders
              </div>
            </div>

            <div
              className="biz-card biz-card-interactive animate-card-stagger p-5 xl:col-span-2 flex flex-col items-center justify-center text-center"
              style={{ '--stagger': 2 } as React.CSSProperties}
            >
              <div className="biz-label mb-3">Avg Delivery Time</div>
              <div className="w-11 h-11 rounded-lg bg-violet-500/12 text-violet-400 border border-violet-500/25 flex items-center justify-center mb-2">
                <Calendar className="w-5 h-5" />
              </div>
              <div className="font-display text-2xl font-bold text-[#F3F4F6] tabular-nums">
                {animatedAvgDays.toFixed(1)} days
              </div>
              <div className="text-xs text-[#9CA3AF] mt-1 font-mono tabular-nums">
                Median: {result.medianDeliveryDays.toFixed(1)}d
              </div>
            </div>

            <div
              className="biz-card animate-card-stagger p-5 xl:col-span-5"
              style={{ '--stagger': 3 } as React.CSSProperties}
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <h2 className="font-display text-sm font-bold text-[#F3F4F6]">Delivery Trends</h2>
                <button
                  type="button"
                  onClick={() => onNavigate('explainable-ai')}
                  className="text-xs font-mono font-semibold text-[#FF5533] hover:underline"
                >
                  Predict &amp; Explain Delays →
                </button>
              </div>
              <GroupedDeliveryBarChart data={result.monthlyTrends} />
            </div>
          </div>

          {/* Bottom Row: Delay Histogram & State / Seller Analysis */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="biz-card p-5 lg:col-span-5">
              <div className="flex items-center gap-2 mb-3">
                <Truck className="w-4 h-4 text-[#FF5533]" />
                <h2 className="font-display text-base font-bold text-[#F3F4F6]">Delivery Delay Distribution</h2>
              </div>
              <p className="text-xs text-[#9CA3AF] mb-4">
                Actual minus estimated delivery days (negative = delivered early, positive = late).
              </p>
              <div className="space-y-3">
                {result.delayHistogram.map((b, idx) => (
                  <div key={b.bucketLabel} className="flex items-center gap-3 text-xs">
                    <span className="w-24 sm:w-28 font-mono text-[#9CA3AF] shrink-0">{b.bucketLabel}</span>
                    <div className="flex-1 h-4 rounded-full bg-white/[0.07] overflow-hidden">
                      <div
                        className={`h-full rounded-full animate-bar-scale-x ${b.isLateBucket ? 'bg-[#FF5533]' : 'bg-emerald-500'}`}
                        style={{
                          width: `${Math.max(2, (b.count / maxHistCount) * 100)}%`,
                          animationDelay: `${idx * 45}ms`,
                        }}
                      />
                    </div>
                    <span className="w-14 sm:w-16 text-right font-mono tabular-nums text-[#E5E7EB]">
                      {b.count.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="biz-card p-5 lg:col-span-7">
              <h2 className="font-display text-base font-bold text-[#F3F4F6] mb-3">Regional &amp; Seller Delay Analysis</h2>

              {/* Mobile Stacked State Cards */}
              <div className="sm:hidden space-y-2 mb-5">
                {result.byState.slice(0, 8).map((st, idx) => (
                  <div
                    key={`st-mob-${st.state}`}
                    className="p-3 rounded-xl biz-glass-subtle text-xs flex items-center justify-between gap-3 animate-card-stagger"
                    style={{ '--stagger': idx } as React.CSSProperties}
                  >
                    <div>
                      <div className="font-bold text-[#F3F4F6]">{st.state}</div>
                      <div className="text-[11px] font-mono text-[#9CA3AF] tabular-nums">
                        {st.deliveredOrders.toLocaleString()} delivered · {st.lateOrders.toLocaleString()} late
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className={`font-bold ${st.lateRatePct > result.latePct + 2 ? 'text-[#FF5533]' : 'text-[#F3F4F6]'}`}>
                        {st.lateRatePct.toFixed(1)}% late
                      </div>
                      <div className="text-[11px] text-[#9CA3AF]">{st.avgDeliveryDays.toFixed(1)}d avg</div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden sm:block overflow-x-auto mb-5">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.08] biz-label">
                      <th className="py-2 pr-3">Customer State</th>
                      <th className="py-2 px-3 text-right">Delivered Orders</th>
                      <th className="py-2 px-3 text-right">Late Orders</th>
                      <th className="py-2 px-3 text-right">Late Rate</th>
                      <th className="py-2 pl-3 text-right">Avg Delivery</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {result.byState.slice(0, 8).map((st) => (
                      <tr key={st.state} className="hover:bg-white/[0.03] transition-colors">
                        <td className="py-2 pr-3 font-semibold text-[#F3F4F6]">{st.state}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#E5E7EB]">{st.deliveredOrders.toLocaleString()}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#E5E7EB]">{st.lateOrders.toLocaleString()}</td>
                        <td
                          className={`py-2 px-3 text-right font-mono tabular-nums font-semibold ${
                            st.lateRatePct > result.latePct + 2 ? 'text-[#FF5533]' : 'text-[#E5E7EB]'
                          }`}
                        >
                          {st.lateRatePct.toFixed(1)}%
                        </td>
                        <td className="py-2 pl-3 text-right font-mono tabular-nums text-[#E5E7EB]">
                          {st.avgDeliveryDays.toFixed(1)}d
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {result.topLateSellers.length > 0 && (
                <div>
                  <h3 className="biz-label mb-2">
                    Highest Late-Rate Sellers (min 3 delivered orders)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {result.topLateSellers.slice(0, 4).map((sel) => (
                      <div key={sel.sellerId} className="p-2.5 rounded-lg biz-glass-subtle text-xs flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-mono font-semibold text-[#F3F4F6] truncate">{sel.sellerId}</div>
                          <div className="text-[11px] text-[#9CA3AF]">
                            {sel.sellerState} · {sel.deliveredOrders} orders
                          </div>
                        </div>
                        <span className="font-mono font-bold text-[#FF5533] shrink-0">
                          {sel.lateRatePct.toFixed(1)}% late
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
