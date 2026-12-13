import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  DollarSign,
  Info,
  Lightbulb,
  Search,
  ShoppingCart,
  Star,
  TrendingUp,
  Truck,
  Upload,
  XCircle,
  Zap,
} from 'lucide-react';
import type { ActivityEvent, OverviewSummary, RouteId } from '../olist/types';
import { DonutRingChart, DualTrendLineChart, HorizontalBarChart, OnTimeGaugeRing } from '../components/SvgCharts';
import { EmptyDatasetState, KpiPastelCard, WelcomeIllustrationSvg } from '../components/UiPrimitives';
import { useCountUp } from '../utils/useCountUp';

interface OverviewPageProps {
  userName: string;
  hasOrders: boolean;
  overview: OverviewSummary;
  loadedTablesCount: number;
  activityLog: ActivityEvent[];
  onNavigate: (route: RouteId) => void;
  onLoadBenchmarkDataset?: () => void;
}

export function OverviewPage({
  userName,
  hasOrders,
  overview,
  loadedTablesCount,
  activityLog,
  onNavigate,
  onLoadBenchmarkDataset,
}: OverviewPageProps) {
  const [trendRange, setTrendRange] = useState<'7D' | '30D' | '90D' | '1Y' | 'ALL'>('30D');

  const trendData = useMemo(() => {
    const src = overview.dailySeries;
    if (src.length === 0) return [];
    if (trendRange === 'ALL') {
      return overview.monthlySeries.length >= 3
        ? overview.monthlySeries.map((m) => ({ label: m.label, leftValue: m.orders, rightValue: m.itemRevenue }))
        : src.map((d) => ({ label: d.label, leftValue: d.orders, rightValue: d.itemRevenue }));
    }
    const countMap = { '7D': 7, '30D': 30, '90D': 90, '1Y': 365 } as const;
    const days = countMap[trendRange];
    const sliced = src.slice(-days);
    if (sliced.length > 60) {
      const buckets: { label: string; leftValue: number; rightValue: number }[] = [];
      for (let i = 0; i < sliced.length; i += 7) {
        const chunk = sliced.slice(i, i + 7);
        buckets.push({
          label: chunk[0].label,
          leftValue: chunk.reduce((s, p) => s + p.orders, 0),
          rightValue: chunk.reduce((s, p) => s + p.itemRevenue, 0),
        });
      }
      return buckets;
    }
    return sliced.map((d) => ({ label: d.label, leftValue: d.orders, rightValue: d.itemRevenue }));
  }, [overview.dailySeries, overview.monthlySeries, trendRange]);

  const sparkOrders = useMemo(() => overview.dailySeries.slice(-28).map((d) => d.orders), [overview.dailySeries]);
  const sparkDelivered = useMemo(() => overview.dailySeries.slice(-28).map((d) => d.deliveredOrders), [overview.dailySeries]);
  const sparkRev = useMemo(() => overview.dailySeries.slice(-28).map((d) => d.itemRevenue), [overview.dailySeries]);
  const sparkDeliveryDays = useMemo(
    () => overview.dailySeries.slice(-28).map((d) => d.avgDeliveryDays ?? 0),
    [overview.dailySeries]
  );

  const firstName = userName.split(' ')[0] || 'Analyst';
  const animatedTotalOrders = useCountUp(hasOrders ? overview.totalOrders : 0);
  const animatedDeliveredOrders = useCountUp(hasOrders ? overview.deliveredOrders : 0);
  const animatedRevenue = useCountUp(hasOrders ? overview.totalItemRevenue : 0);
  const animatedAvgDelivery = useCountUp(hasOrders && overview.avgDeliveryDays !== null ? overview.avgDeliveryDays : 0);
  const animatedLatePct = useCountUp(hasOrders && overview.lateDeliveryPct !== null ? overview.lateDeliveryPct : 0);

  return (
    <div className="space-y-5 animate-view-fade">
      {/* Variation 1 Dark Hero Banner */}
      <section className="rounded-xl biz-glass-banner px-5 sm:px-7 py-6 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="max-w-xl">
          <div className="biz-label text-[#FF5533] mb-1.5">
            {hasOrders ? `Olist Analytics · ${loadedTablesCount} Table(s) Active` : 'Olist Brazilian E-Commerce Engine'}
          </div>
          <h1 className="font-display text-2xl sm:text-[32px] font-extrabold text-[#F3F4F6] leading-tight">
            Welcome back, {firstName}!
          </h1>
          <p className="text-sm text-[#9CA3AF] mt-2 leading-relaxed">
            {hasOrders
              ? `Analyzing ${overview.totalOrders.toLocaleString()} historical Olist orders (${overview.dateMin ?? ''} to ${overview.dateMax ?? ''}) across ${loadedTablesCount} imported table(s).`
              : 'Turn your historical Olist Brazilian e-commerce data into powerful insights with predictive AI and anomaly detection.'}
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate(hasOrders ? 'kpi-analytics' : 'datasets')}
              className="biz-btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-md text-xs sm:text-sm min-h-[42px]"
            >
              <span>{hasOrders ? 'Explore Dashboard' : 'Import Olist Dataset'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            {hasOrders && (
              <div className="text-xs font-mono text-[#9CA3AF] flex items-center gap-2.5 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white/[0.04] border border-white/[0.08]">
                  <XCircle className="w-3.5 h-3.5 text-amber-400" />
                  Cancelled: <strong className="tabular-nums text-[#F3F4F6]">{overview.cancelledOrders.toLocaleString()}</strong> ({overview.cancelledRatePct.toFixed(1)}%)
                </span>
                {overview.avgReviewScore !== null && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white/[0.04] border border-white/[0.08]">
                    <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                    Avg Review: <strong className="tabular-nums text-[#F3F4F6]">{overview.avgReviewScore.toFixed(2)} / 5.0</strong>
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="shrink-0">
          <WelcomeIllustrationSvg />
        </div>
      </section>

      {!hasOrders ? (
        <EmptyDatasetState
          onGoToDatasets={() => onNavigate('datasets')}
          onLoadBenchmarkDataset={onLoadBenchmarkDataset}
        />
      ) : (
        <>
          {/* 4 Variation 1 KPI Cards */}
          <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <KpiPastelCard
              staggerIndex={0}
              tone="blue"
              title="Total Orders"
              value={Math.round(animatedTotalOrders).toLocaleString()}
              deltaText={
                overview.periodDeltas.ordersDeltaPct !== null
                  ? `${overview.periodDeltas.ordersDeltaPct >= 0 ? '↑' : '↓'} ${Math.abs(overview.periodDeltas.ordersDeltaPct).toFixed(1)}%`
                  : undefined
              }
              deltaPositive={
                overview.periodDeltas.ordersDeltaPct !== null
                  ? overview.periodDeltas.ordersDeltaPct >= 0
                  : null
              }
              icon={<ShoppingCart className="w-4 h-4" />}
              sparkValues={sparkOrders}
            />

            <KpiPastelCard
              staggerIndex={1}
              tone="green"
              title="Delivered Orders"
              value={Math.round(animatedDeliveredOrders).toLocaleString()}
              deltaText={`${overview.deliveredRatePct.toFixed(1)}% rate`}
              deltaPositive={true}
              icon={<CheckCircle2 className="w-4 h-4" />}
              sparkValues={sparkDelivered}
            />

            <KpiPastelCard
              staggerIndex={2}
              tone="purple"
              title="Item Revenue (R$)"
              value={
                overview.totalItemRevenue >= 1_000_000
                  ? `${(animatedRevenue / 1_000_000).toFixed(2)}M`
                  : Math.round(animatedRevenue).toLocaleString()
              }
              deltaText={
                overview.periodDeltas.revenueDeltaPct !== null
                  ? `${overview.periodDeltas.revenueDeltaPct >= 0 ? '↑' : '↓'} ${Math.abs(overview.periodDeltas.revenueDeltaPct).toFixed(1)}%`
                  : undefined
              }
              deltaPositive={
                overview.periodDeltas.revenueDeltaPct !== null
                  ? overview.periodDeltas.revenueDeltaPct >= 0
                  : null
              }
              subtitle={`Freight R$ ${overview.totalFreight.toLocaleString(undefined, { maximumFractionDigits: 0 })} tracked separately`}
              icon={<DollarSign className="w-4 h-4" />}
              sparkValues={sparkRev}
            />

            <KpiPastelCard
              staggerIndex={3}
              tone="amber"
              title="Avg Delivery Time"
              value={overview.avgDeliveryDays !== null ? `${animatedAvgDelivery.toFixed(1)} days` : 'N/A'}
              deltaText={
                overview.periodDeltas.deliveryDaysDelta !== null
                  ? `${overview.periodDeltas.deliveryDaysDelta <= 0 ? '↓' : '↑'} ${Math.abs(overview.periodDeltas.deliveryDaysDelta).toFixed(1)}d`
                  : undefined
              }
              deltaPositive={
                overview.periodDeltas.deliveryDaysDelta !== null
                  ? overview.periodDeltas.deliveryDaysDelta <= 0
                  : null
              }
              icon={<Clock className="w-4 h-4" />}
              sparkValues={sparkDeliveryDays}
            />
          </section>

          {/* Middle Row: Sales & Orders Trend (6) | Order Status (3) | Key Insights (3) */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="biz-card p-5 lg:col-span-6 flex flex-col justify-between">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#FF5533]" />
                  <h2 className="font-display text-base font-bold text-[#F3F4F6]">Sales &amp; Orders Trend</h2>
                </div>
                <div className="flex items-center gap-1 bg-[#121316] border border-white/[0.08] p-0.5 rounded-lg">
                  {(['7D', '30D', '90D', '1Y', 'ALL'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setTrendRange(r)}
                      className={`biz-press px-2.5 py-1.5 sm:py-1 font-mono text-[11px] font-semibold rounded-md transition-all min-h-[34px] sm:min-h-0 ${
                        trendRange === r
                          ? 'bg-[#FF5533] text-[#121316]'
                          : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
              <DualTrendLineChart data={trendData} leftLabel="Orders" rightLabel="Item Revenue (R$)" />
            </div>

            <div className="biz-card p-5 lg:col-span-3 flex flex-col justify-between">
              <div className="flex items-center gap-2 mb-3">
                <ShoppingCart className="w-4 h-4 text-[#FF5533]" />
                <h2 className="font-display text-base font-bold text-[#F3F4F6]">Order Status</h2>
              </div>
              <DonutRingChart
                centerValue={`${overview.deliveredRatePct.toFixed(1)}%`}
                centerLabel="Completed"
                segments={[
                  {
                    label: 'Delivered',
                    value: overview.deliveredOrders,
                    pct: overview.deliveredRatePct,
                    color: '#10B981',
                  },
                  {
                    label: 'Cancelled',
                    value: overview.cancelledOrders,
                    pct: overview.cancelledRatePct,
                    color: '#F59E0B',
                  },
                  {
                    label: 'Unavailable / Other',
                    value: overview.unavailableOrOtherOrders,
                    pct: overview.unavailableRatePct,
                    color: '#4B5563',
                  },
                ]}
              />
            </div>

            <div className="biz-card p-5 lg:col-span-3 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <Lightbulb className="w-4 h-4 text-amber-400" />
                  <h2 className="font-display text-base font-bold text-[#F3F4F6]">Key Insights</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('recommendations')}
                  className="text-xs font-mono font-semibold text-[#FF5533] hover:underline whitespace-nowrap"
                >
                  View All →
                </button>
              </div>
              <div className="space-y-2.5 flex-1">
                {overview.keyInsights.length === 0 ? (
                  <p className="text-xs text-[#9CA3AF] py-6 text-center">
                    Upload additional Olist tables (items, customers, reviews) to generate cross-table insights.
                  </p>
                ) : (
                  overview.keyInsights.map((ins) => (
                    <div
                      key={ins.id}
                      className="p-3 rounded-lg biz-glass-subtle flex items-start gap-2.5"
                    >
                      <div
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                          ins.tone === 'positive'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : ins.tone === 'warning'
                              ? 'bg-amber-500/15 text-amber-400'
                              : 'bg-[#FF5533]/15 text-[#FF5533]'
                        }`}
                      >
                        {ins.tone === 'positive' ? (
                          <TrendingUp className="w-3.5 h-3.5" />
                        ) : ins.tone === 'warning' ? (
                          <AlertTriangle className="w-3.5 h-3.5" />
                        ) : (
                          <Info className="w-3.5 h-3.5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#F3F4F6] leading-snug">{ins.title}</div>
                        <div className="text-[11px] text-[#9CA3AF] mt-0.5 leading-snug">{ins.detail}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>

          {/* Bottom Row: Top Product Categories (4) | Delivery Performance (5) | Quick Actions & Recent Activity (3) */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="biz-card p-5 lg:col-span-4">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2">
                  <ShoppingCart className="w-4 h-4 text-[#FF5533]" />
                  <h2 className="font-display text-base font-bold text-[#F3F4F6]">Top Product Categories</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('kpi-analytics')}
                  className="text-xs font-mono font-medium text-[#FF5533] hover:underline"
                >
                  Details
                </button>
              </div>
              {overview.topCategories.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#9CA3AF]">
                  Import <code className="font-mono text-[#E5E7EB]">olist_order_items_dataset.csv</code> and{' '}
                  <code className="font-mono text-[#E5E7EB]">olist_products_dataset.csv</code> to analyze categories.
                </div>
              ) : (
                <HorizontalBarChart
                  items={overview.topCategories.slice(0, 5).map((c) => ({
                    label: c.category,
                    value: c.sharePct,
                    displayValue: `${c.sharePct.toFixed(1)}%`,
                  }))}
                />
              )}
            </div>

            <div className="biz-card p-5 lg:col-span-5 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <Truck className="w-4 h-4 text-[#FF5533]" />
                  <h2 className="font-display text-base font-bold text-[#F3F4F6]">Delivery Performance</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('delivery-intelligence')}
                  className="text-xs font-mono font-medium text-[#FF5533] hover:underline"
                >
                  Analyze →
                </button>
              </div>

              {overview.onTimeDeliveryPct === null ? (
                <div className="py-10 text-center text-xs text-[#9CA3AF]">
                  Delivery SLA metrics require delivered orders with both purchase and customer delivery timestamps.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4 my-auto">
                  <OnTimeGaugeRing pct={overview.onTimeDeliveryPct} />
                  <div className="space-y-4 sm:border-l sm:border-white/[0.08] sm:pl-5">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-[#FF5533]/12 border border-[#FF5533]/25 text-[#FF5533] flex items-center justify-center shrink-0">
                        <Clock className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="font-display text-lg font-bold text-[#F3F4F6] tabular-nums">
                          {animatedLatePct.toFixed(1)}%
                        </div>
                        <div className="text-xs text-[#9CA3AF]">Late Deliveries</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-violet-500/12 border border-violet-500/25 text-violet-400 flex items-center justify-center shrink-0">
                        <Truck className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="font-display text-lg font-bold text-[#F3F4F6] tabular-nums">
                          {animatedAvgDelivery.toFixed(1)} days
                        </div>
                        <div className="text-xs text-[#9CA3AF]">Avg Delivery Duration</div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="biz-card p-5 lg:col-span-3 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <Zap className="w-4 h-4 text-[#FF5533]" />
                  <h2 className="font-display text-base font-bold text-[#F3F4F6]">Quick Actions</h2>
                </div>
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('datasets')}
                    className="w-full biz-btn-primary py-2 px-3 rounded-md text-xs flex items-center justify-center gap-2 min-h-[40px]"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Dataset</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('forecasting')}
                    className="biz-btn-secondary biz-press w-full py-2 px-3 rounded-md text-xs font-semibold flex items-center justify-center gap-2 min-h-[40px]"
                  >
                    <TrendingUp className="w-3.5 h-3.5 text-[#FF5533]" />
                    <span>Run Forecast</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('anomaly-detection')}
                    className="biz-btn-secondary biz-press w-full py-2 px-3 rounded-md text-xs font-semibold flex items-center justify-center gap-2 min-h-[40px]"
                  >
                    <Search className="w-3.5 h-3.5 text-[#FF5533]" />
                    <span>Detect Anomalies</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('recommendations')}
                    className="biz-btn-secondary biz-press w-full py-2 px-3 rounded-md text-xs font-semibold flex items-center justify-center gap-2 min-h-[40px]"
                  >
                    <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
                    <span>View Recommendations</span>
                  </button>
                </div>
              </div>

              <div className="border-t border-white/[0.08] pt-3">
                <div className="biz-label mb-2">Recent Activity</div>
                {activityLog.length === 0 ? (
                  <div className="text-[11px] text-[#6B7280]">No logged events yet.</div>
                ) : (
                  <div className="space-y-1.5">
                    {activityLog.slice(0, 3).map((ev) => (
                      <div key={ev.id} className="text-[11px] text-[#D1D5DB] flex items-start justify-between gap-2">
                        <span className="truncate font-medium">{ev.title}</span>
                        <span className="text-[#9CA3AF] font-mono shrink-0">
                          {new Date(ev.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
