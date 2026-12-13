import React, { useMemo, useState } from 'react';
import { CheckCircle2, DollarSign, Info, ShoppingCart, TrendingUp } from 'lucide-react';
import { computeOverviewSummary } from '../olist/analytics';
import { KPI_DEFINITIONS } from '../olist/schema';
import type { MasterOrderRecord, RouteId } from '../olist/types';
import { DonutRingChart, DualTrendLineChart } from '../components/SvgCharts';
import { EmptyDatasetState, KpiPastelCard } from '../components/UiPrimitives';
import { useCountUp } from '../utils/useCountUp';

interface KpiAnalyticsPageProps {
  masterOrders: MasterOrderRecord[];
  onNavigate: (route: RouteId) => void;
}

export function KpiAnalyticsPage({ masterOrders, onNavigate }: KpiAnalyticsPageProps) {
  const [dateWindow, setDateWindow] = useState<'all' | '90d' | '180d' | '365d'>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const r of masterOrders) {
      if (r.primary_category) set.add(r.primary_category);
    }
    return ['All', ...[...set].sort()];
  }, [masterOrders]);

  const dateBounds = useMemo(() => {
    if (masterOrders.length === 0 || dateWindow === 'all') {
      return { startDate: undefined, endDate: undefined };
    }
    const maxDate = masterOrders[masterOrders.length - 1].order_purchase_date;
    const days = dateWindow === '90d' ? 90 : dateWindow === '180d' ? 180 : 365;
    const startMs = Date.parse(`${maxDate}T00:00:00Z`) - days * 86_400_000;
    return {
      startDate: new Date(startMs).toISOString().slice(0, 10),
      endDate: maxDate,
    };
  }, [masterOrders, dateWindow]);

  const summary = useMemo(
    () =>
      computeOverviewSummary(masterOrders, {
        categoryFilter: selectedCategory,
        startDate: dateBounds.startDate,
        endDate: dateBounds.endDate,
      }),
    [masterOrders, selectedCategory, dateBounds]
  );

  if (masterOrders.length === 0) {
    return (
      <div className="space-y-4 animate-view-fade">
        <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F3F4F6]">KPI Analytics</h1>
        <EmptyDatasetState onGoToDatasets={() => onNavigate('datasets')} />
      </div>
    );
  }

  const trendSource =
    summary.monthlySeries.length >= 3
      ? summary.monthlySeries
      : summary.dailySeries;

  const palette = ['#FF5533', '#8B5CF6', '#10B981', '#F59E0B', '#38BDF8'];
  const topFour = summary.topCategories.slice(0, 4);
  const topFourOrders = topFour.reduce((s, c) => s + c.orders, 0);
  const otherOrders = Math.max(0, summary.totalOrders - topFourOrders);
  const categorySegments = [
    ...topFour.map((c, idx) => ({
      label: c.category,
      value: c.orders,
      pct: c.sharePct,
      color: palette[idx % palette.length],
    })),
    ...(otherOrders > 0
      ? [
          {
            label: 'Other Categories',
            value: otherOrders,
            pct: summary.totalOrders > 0 ? (otherOrders / summary.totalOrders) * 100 : 0,
            color: '#4B5563',
          },
        ]
      : []),
  ];

  const animatedOrders = useCountUp(summary.totalOrders);
  const animatedRev = useCountUp(summary.totalItemRevenue);
  const animatedAov = useCountUp(summary.aov);
  const animatedDeliveredPct = useCountUp(summary.deliveredRatePct);

  return (
    <div className="space-y-5 animate-view-fade">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F3F4F6]">KPI Analytics</h1>
          <p className="text-xs sm:text-sm text-[#9CA3AF] mt-0.5">
            Analyze historical Olist business performance with separated item revenue, freight, and payment accounting
          </p>
        </div>

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap sm:items-center gap-2 w-full sm:w-auto">
          <select
            aria-label="Date range filter"
            value={dateWindow}
            onChange={(e) => setDateWindow(e.target.value as typeof dateWindow)}
            className="biz-input w-full sm:w-auto px-3 py-2 rounded-lg text-xs font-medium min-h-[40px]"
          >
            <option value="all">Full Dataset Range</option>
            <option value="90d">Last 90 Days</option>
            <option value="180d">Last 180 Days</option>
            <option value="365d">Last 12 Months</option>
          </select>

          <select
            aria-label="Category filter"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="biz-input w-full sm:w-auto px-3 py-2 rounded-lg text-xs font-medium min-h-[40px]"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c === 'All' ? 'All Categories' : c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiPastelCard
          staggerIndex={0}
          tone="blue"
          title="Total Orders"
          value={Math.round(animatedOrders).toLocaleString()}
          deltaText={
            summary.periodDeltas.ordersDeltaPct !== null
              ? `${summary.periodDeltas.ordersDeltaPct >= 0 ? '↑' : '↓'} ${Math.abs(summary.periodDeltas.ordersDeltaPct).toFixed(1)}%`
              : undefined
          }
          deltaPositive={summary.periodDeltas.ordersDeltaPct !== null ? summary.periodDeltas.ordersDeltaPct >= 0 : null}
          icon={<ShoppingCart className="w-4 h-4" />}
        />
        <KpiPastelCard
          staggerIndex={1}
          tone="purple"
          title="Item Revenue (R$)"
          value={
            summary.totalItemRevenue >= 1_000_000
              ? `${(animatedRev / 1_000_000).toFixed(2)}M`
              : Math.round(animatedRev).toLocaleString()
          }
          deltaText={
            summary.periodDeltas.revenueDeltaPct !== null
              ? `${summary.periodDeltas.revenueDeltaPct >= 0 ? '↑' : '↓'} ${Math.abs(summary.periodDeltas.revenueDeltaPct).toFixed(1)}%`
              : undefined
          }
          deltaPositive={summary.periodDeltas.revenueDeltaPct !== null ? summary.periodDeltas.revenueDeltaPct >= 0 : null}
          subtitle="Excludes freight charges"
          icon={<DollarSign className="w-4 h-4" />}
        />
        <KpiPastelCard
          staggerIndex={2}
          tone="green"
          title="AOV (Item R$)"
          value={`R$ ${animatedAov.toFixed(2)}`}
          subtitle="Item revenue / orders with items"
          icon={<TrendingUp className="w-4 h-4" />}
        />
        <KpiPastelCard
          staggerIndex={3}
          tone="amber"
          title="Delivery Rate"
          value={`${animatedDeliveredPct.toFixed(1)}%`}
          subtitle={`${summary.deliveredOrders.toLocaleString()} delivered orders`}
          icon={<CheckCircle2 className="w-4 h-4" />}
        />
      </div>

      {/* Revenue vs Freight vs Operating Expense vs Utilization Strip */}
      <div className="rounded-xl p-4 biz-glass-banner grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
        <div>
          <span className="biz-label">Merchandise Item Revenue</span>
          <div className="font-display text-base font-bold text-[#F3F4F6] tabular-nums mt-1">
            R$ {summary.totalItemRevenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>
        <div>
          <span className="biz-label">Freight Charges</span>
          <div className="font-display text-base font-bold text-[#F3F4F6] tabular-nums mt-1">
            R$ {summary.totalFreight.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>
        <div>
          <span className="biz-label">Estimated Operating Expense</span>
          <div className="font-display text-base font-bold text-[#FF6B4D] tabular-nums mt-1">
            R$ {summary.totalOperatingExpense.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>
        <div>
          <span className="biz-label">Avg Resource Utilization</span>
          <div className="font-display text-base font-bold text-emerald-400 tabular-nums mt-1">
            {summary.avgUtilizationPct.toFixed(1)}%
            <span className="text-[11px] font-mono text-[#9CA3AF] font-normal ml-1.5">
              (Settled R$ {summary.totalPaymentValue.toLocaleString(undefined, { maximumFractionDigits: 0 })})
            </span>
          </div>
        </div>
      </div>

      {/* Middle Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="biz-card p-5 lg:col-span-7">
          <h2 className="font-display text-base font-bold text-[#F3F4F6] mb-3">Revenue &amp; Orders Trend</h2>
          <DualTrendLineChart
            data={trendSource.map((p) => ({
              label: p.label,
              leftValue: p.itemRevenue,
              rightValue: p.orders,
            }))}
            leftLabel="Item Revenue (R$)"
            rightLabel="Orders"
            leftColor="#FF5533"
            rightColor="#38BDF8"
          />
        </div>

        <div className="biz-card p-5 lg:col-span-5 flex flex-col justify-between">
          <h2 className="font-display text-base font-bold text-[#F3F4F6] mb-2">By Product Category</h2>
          {categorySegments.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#9CA3AF]">
              Load <code className="font-mono text-[#E5E7EB]">olist_order_items_dataset.csv</code> and <code className="font-mono text-[#E5E7EB]">olist_products_dataset.csv</code> to view category distribution.
            </div>
          ) : (
            <DonutRingChart
              centerValue={`${categorySegments[0]?.pct.toFixed(1) ?? '0.0'}%`}
              centerLabel={categorySegments[0]?.label ?? 'Top'}
              segments={categorySegments}
            />
          )}
        </div>
      </div>

      {/* Product Category Performance Table / Mobile Cards */}
      <div className="biz-card p-5">
        <h2 className="font-display text-base font-bold text-[#F3F4F6] mb-3">Product Category Performance</h2>

        {/* Mobile Stacked Cards */}
        <div className="sm:hidden space-y-2.5">
          {summary.topCategories.slice(0, 12).map((cat, idx) => (
            <div
              key={`cat-mob-${cat.category}`}
              className="p-3.5 rounded-xl biz-glass-subtle text-xs space-y-2 animate-card-stagger"
              style={{ '--stagger': idx } as React.CSSProperties}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#F3F4F6] truncate">{cat.category}</span>
                <span className="font-mono font-bold text-[#FF5533] tabular-nums shrink-0">
                  {cat.sharePct.toFixed(1)}%
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px] font-mono tabular-nums text-[#9CA3AF]">
                <div>Orders: <strong className="text-[#F3F4F6]">{cat.orders.toLocaleString()}</strong></div>
                <div>AOV: <strong className="text-[#F3F4F6]">R$ {cat.aov.toFixed(2)}</strong></div>
                <div>Rev: <strong className="text-[#F3F4F6]">R$ {cat.itemRevenue.toLocaleString(undefined, { maximumFractionDigits: 0 })}</strong></div>
                <div>Late: <strong className="text-[#F3F4F6]">{cat.lateRatePct !== null ? `${cat.lateRatePct.toFixed(1)}%` : '—'}</strong></div>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] biz-label">
                <th className="py-2 pr-3">Category</th>
                <th className="py-2 px-3 text-right">Orders</th>
                <th className="py-2 px-3 text-right">Order Share</th>
                <th className="py-2 px-3 text-right">Item Revenue (R$)</th>
                <th className="py-2 px-3 text-right">Freight (R$)</th>
                <th className="py-2 px-3 text-right">AOV (R$)</th>
                <th className="py-2 pl-3 text-right">Late Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {summary.topCategories.slice(0, 12).map((cat) => (
                <tr key={cat.category} className="hover:bg-white/[0.03] transition-colors">
                  <td className="py-2.5 pr-3 font-medium text-[#F3F4F6]">{cat.category}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#E5E7EB]">{cat.orders.toLocaleString()}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#FF5533] font-semibold">{cat.sharePct.toFixed(1)}%</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#E5E7EB]">
                    R$ {cat.itemRevenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#9CA3AF]">
                    R$ {cat.freightTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#E5E7EB]">R$ {cat.aov.toFixed(2)}</td>
                  <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-[#E5E7EB]">
                    {cat.lateRatePct !== null ? `${cat.lateRatePct.toFixed(1)}%` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Documented Calculation Definitions */}
      <div className="biz-card p-5">
        <div className="flex items-center gap-2 mb-3">
          <Info className="w-4 h-4 text-[#FF5533]" />
          <h2 className="font-display text-base font-bold text-[#F3F4F6]">Documented KPI Calculation Definitions</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {KPI_DEFINITIONS.map((def) => (
            <div key={def.name} className="p-3 rounded-lg biz-glass-subtle text-xs">
              <div className="font-bold text-[#F3F4F6]">{def.name}</div>
              <div className="font-mono text-[11px] text-[#FF5533] mt-0.5">{def.formula}</div>
              <div className="text-[#9CA3AF] mt-1">{def.notes}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
