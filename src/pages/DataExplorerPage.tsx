import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart2,
  ChevronLeft,
  ChevronRight,
  Database,
  Play,
  Search,
  Table as TableIcon,
} from 'lucide-react';
import { computeTableProfile } from '../olist/analytics';
import { OLIST_SCHEMAS } from '../olist/schema';
import type { MasterOrderRecord, OlistTableKey, RouteId, StoredOlistTable } from '../olist/types';
import { ExplorerDynamicChart } from '../components/SvgCharts';
import { EmptyDatasetState } from '../components/UiPrimitives';

interface DataExplorerPageProps {
  tables: Partial<Record<OlistTableKey, StoredOlistTable>>;
  masterOrders: MasterOrderRecord[];
  defaultPageSize: number;
  onNavigate: (route: RouteId) => void;
}

export function DataExplorerPage({
  tables,
  masterOrders,
  defaultPageSize,
  onNavigate,
}: DataExplorerPageProps) {
  const availableTableOptions = useMemo(() => {
    const opts: { key: string; label: string; rows: Record<string, string>[] }[] = [];
    if (masterOrders.length > 0) {
      opts.push({
        key: 'master_orders',
        label: 'Orders (Joined Analytics View)',
        rows: masterOrders.map((o) => ({
          order_id: o.order_id,
          customer_id: o.customer_id,
          customer_state: o.customer_state,
          order_status: o.order_status,
          order_purchase_date: o.order_purchase_date,
          primary_category: o.primary_category,
          primary_seller_id: o.primary_seller_id,
          item_revenue: o.item_revenue.toFixed(2),
          freight_total: o.freight_total.toFixed(2),
          payment_total: o.payment_total.toFixed(2),
          delivery_delay_days: o.delivery_delay_days !== null ? o.delivery_delay_days.toFixed(1) : '',
        })),
      });
    }
    for (const spec of OLIST_SCHEMAS) {
      const t = tables[spec.key];
      if (t && t.rows.length > 0) {
        opts.push({ key: spec.key, label: `${spec.label} (${spec.expectedFilename})`, rows: t.rows });
      }
    }
    return opts;
  }, [masterOrders, tables]);

  const [selectedTableKey, setSelectedTableKey] = useState<string>('master_orders');
  const [activeTab, setActiveTab] = useState<'table' | 'visual' | 'profile'>('table');

  const [dateRangePreset, setDateRangePreset] = useState<'all' | 'last_90d' | 'last_180d' | 'last_365d'>('all');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [sellerFilter, setSellerFilter] = useState<string>('All');
  const [appliedFilters, setAppliedFilters] = useState({
    dateRangePreset: 'all' as 'all' | 'last_90d' | 'last_180d' | 'last_365d',
    status: 'All',
    category: 'All',
    seller: 'All',
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);

  const [chartType, setChartType] = useState<'bar' | 'line' | 'pie' | 'histogram' | 'scatter'>('bar');
  const [xCol, setXCol] = useState<string>('');
  const [yCol, setYCol] = useState<string>('__count__');

  const activeTable = useMemo(() => {
    return availableTableOptions.find((t) => t.key === selectedTableKey) ?? availableTableOptions[0] ?? null;
  }, [availableTableOptions, selectedTableKey]);

  const headers = useMemo(() => {
    if (!activeTable || activeTable.rows.length === 0) return [];
    return Object.keys(activeTable.rows[0]);
  }, [activeTable]);

  const statusChoices = useMemo(() => {
    const s = new Set<string>();
    for (const r of activeTable?.rows ?? []) {
      if (r.order_status) s.add(r.order_status);
    }
    return ['All', ...[...s].sort()];
  }, [activeTable]);

  const categoryChoices = useMemo(() => {
    const s = new Set<string>();
    for (const r of activeTable?.rows ?? []) {
      const val = r.primary_category || r.product_category_name;
      if (val) s.add(val);
    }
    return ['All', ...[...s].sort().slice(0, 60)];
  }, [activeTable]);

  const sellerChoices = useMemo(() => {
    const s = new Set<string>();
    for (const r of activeTable?.rows ?? []) {
      const val = r.primary_seller_id || r.seller_id;
      if (val) s.add(val);
    }
    return ['All', ...[...s].sort().slice(0, 60)];
  }, [activeTable]);

  const filteredRows = useMemo(() => {
    const rows = activeTable?.rows ?? [];
    if (rows.length === 0) return [];

    let minDateCutoff = '';
    if (appliedFilters.dateRangePreset !== 'all') {
      const dates = rows
        .map((r) => (r.order_purchase_date || r.order_purchase_timestamp || '').slice(0, 10))
        .filter(Boolean)
        .sort();
      const maxDate = dates[dates.length - 1];
      if (maxDate) {
        const days =
          appliedFilters.dateRangePreset === 'last_90d'
            ? 90
            : appliedFilters.dateRangePreset === 'last_180d'
              ? 180
              : 365;
        const cutoffMs = Date.parse(`${maxDate}T00:00:00Z`) - days * 86_400_000;
        minDateCutoff = new Date(cutoffMs).toISOString().slice(0, 10);
      }
    }

    const q = searchTerm.trim().toLowerCase();
    return rows.filter((row) => {
      if (minDateCutoff) {
        const d = (row.order_purchase_date || row.order_purchase_timestamp || '').slice(0, 10);
        if (d && d < minDateCutoff) return false;
      }
      if (appliedFilters.status !== 'All' && row.order_status !== appliedFilters.status) {
        return false;
      }
      if (
        appliedFilters.category !== 'All' &&
        row.primary_category !== appliedFilters.category &&
        row.product_category_name !== appliedFilters.category
      ) {
        return false;
      }
      if (
        appliedFilters.seller !== 'All' &&
        row.primary_seller_id !== appliedFilters.seller &&
        row.seller_id !== appliedFilters.seller
      ) {
        return false;
      }
      if (q) {
        let hit = false;
        for (const h of headers) {
          if ((row[h] ?? '').toLowerCase().includes(q)) {
            hit = true;
            break;
          }
        }
        if (!hit) return false;
      }
      return true;
    });
  }, [activeTable, appliedFilters, headers, searchTerm]);

  const pageSize = Math.max(5, defaultPageSize);
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, pageSize, safePage]);

  const tableProfile = useMemo(() => {
    if (!activeTable || activeTab !== 'profile') return null;
    return computeTableProfile(activeTable.label, activeTable.rows);
  }, [activeTab, activeTable]);

  if (availableTableOptions.length === 0) {
    return (
      <div className="space-y-4 animate-view-fade">
        <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F3F4F6]">Data Explorer</h1>
        <EmptyDatasetState
          title="No Imported Tables Available to Explore"
          onGoToDatasets={() => onNavigate('datasets')}
        />
      </div>
    );
  }

  const effectiveXCol = xCol && headers.includes(xCol) ? xCol : headers[2] || headers[0] || '';
  const effectiveYCol = yCol === '__count__' || headers.includes(yCol) ? yCol : '__count__';

  return (
    <div className="space-y-5 animate-view-fade">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F3F4F6]">Data Explorer</h1>
          <p className="text-xs sm:text-sm text-[#9CA3AF] mt-0.5">
            Inspect imported Olist tables, generate interactive visuals, and audit data quality profiles
          </p>
        </div>

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap sm:items-center gap-2 w-full sm:w-auto">
          <select
            aria-label="Select Olist table"
            value={activeTable?.key ?? ''}
            onChange={(e) => {
              setSelectedTableKey(e.target.value);
              setPage(1);
              setXCol('');
              setYCol('__count__');
            }}
            className="biz-input w-full sm:w-auto px-3 py-2 rounded-lg text-xs font-medium min-h-[40px]"
          >
            {availableTableOptions.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              setAppliedFilters({
                dateRangePreset,
                status: statusFilter,
                category: categoryFilter,
                seller: sellerFilter,
              });
              setPage(1);
            }}
            className="biz-btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md text-xs min-h-[40px]"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Run Query</span>
          </button>
        </div>
      </div>

      {/* Three Tabs: Table View | Visual Explorer | Data Profile */}
      <div className="flex items-center gap-4 sm:gap-6 border-b border-white/[0.08] overflow-x-auto">
        {[
          { id: 'table', label: 'Table View', icon: TableIcon },
          { id: 'visual', label: 'Visual Explorer', icon: BarChart2 },
          { id: 'profile', label: 'Data Profile', icon: Database },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as 'table' | 'visual' | 'profile')}
              className={`biz-press pb-2.5 pt-1 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap min-h-[40px] ${
                active
                  ? 'border-[#FF5533] text-[#FF5533]'
                  : 'border-transparent text-[#9CA3AF] hover:text-[#F3F4F6]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'table' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Filter Sidebar */}
          <div className="biz-card p-4 lg:col-span-3 space-y-3 h-fit">
            <h2 className="font-display text-sm font-bold text-[#F3F4F6]">Filters</h2>

            <div>
              <label className="block biz-label mb-1">Date Range</label>
              <select
                value={dateRangePreset}
                onChange={(e) => setDateRangePreset(e.target.value as typeof dateRangePreset)}
                className="biz-input w-full px-3 py-2 rounded-lg text-xs"
              >
                <option value="all">All Imported Dates</option>
                <option value="last_90d">Last 90 Days (in Dataset)</option>
                <option value="last_180d">Last 180 Days (in Dataset)</option>
                <option value="last_365d">Last 12 Months (in Dataset)</option>
              </select>
            </div>

            <div>
              <label className="block biz-label mb-1">Order Status</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="biz-input w-full px-3 py-2 rounded-lg text-xs"
              >
                {statusChoices.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block biz-label mb-1">Product Category</label>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="biz-input w-full px-3 py-2 rounded-lg text-xs"
              >
                {categoryChoices.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block biz-label mb-1">Seller</label>
              <select
                value={sellerFilter}
                onChange={(e) => setSellerFilter(e.target.value)}
                className="biz-input w-full px-3 py-2 rounded-lg text-xs"
              >
                {sellerChoices.map((s) => (
                  <option key={s} value={s}>
                    {s === 'All' ? 'All Sellers' : s.slice(0, 16)}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                setAppliedFilters({
                  dateRangePreset,
                  status: statusFilter,
                  category: categoryFilter,
                  seller: sellerFilter,
                });
                setPage(1);
              }}
              className="w-full biz-btn-primary py-2 rounded-md text-xs min-h-[38px]"
            >
              Apply Filters
            </button>

            <button
              type="button"
              onClick={() => {
                setDateRangePreset('all');
                setStatusFilter('All');
                setCategoryFilter('All');
                setSellerFilter('All');
                setSearchTerm('');
                setAppliedFilters({ dateRangePreset: 'all', status: 'All', category: 'All', seller: 'All' });
                setPage(1);
              }}
              className="biz-btn-secondary w-full py-1.5 rounded-md text-xs font-medium"
            >
              Reset Filters
            </button>
          </div>

          {/* Right Data Table */}
          <div className="biz-card p-5 lg:col-span-9 flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <h2 className="font-display text-sm sm:text-base font-bold text-[#F3F4F6]">{activeTable?.label}</h2>
                  <p className="text-xs font-mono text-[#9CA3AF]">
                    Showing {pagedRows.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–
                    {(safePage - 1) * pageSize + pagedRows.length} of {filteredRows.length.toLocaleString()} matching records
                  </p>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={searchTerm}
                    onChange={(e) => {
                      setSearchTerm(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search table rows..."
                    className="biz-input w-full pl-8 pr-3 py-2 rounded-lg text-xs"
                  />
                </div>
              </div>

              {/* Mobile Row Cards */}
              <div className="sm:hidden space-y-2.5">
                {pagedRows.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[#9CA3AF] border border-white/[0.08] rounded-xl">
                    No records match the current filter criteria.
                  </div>
                ) : (
                  pagedRows.map((row, idx) => (
                    <div key={`row-card-${idx}`} className="p-3 rounded-xl biz-glass-subtle space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2 pb-1 border-b border-white/[0.08]">
                        <span className="font-mono font-bold text-[#F3F4F6] truncate">
                          {row[headers[0]] || `Record #${(safePage - 1) * pageSize + idx + 1}`}
                        </span>
                        {row.order_status && (
                          <span className="text-[11px] font-mono font-semibold text-[#FF5533] shrink-0">
                            {row.order_status}
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                        {headers.slice(1, 7).map((h) => (
                          <div key={h} className="min-w-0">
                            <span className="block text-[10px] font-mono text-[#9CA3AF] truncate">{h}</span>
                            <span className="block font-mono text-[11px] text-[#E5E7EB] truncate">{row[h] || '—'}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Desktop Table */}
              <div className="hidden sm:block overflow-x-auto border border-white/[0.08] rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-[#121316] border-b border-white/[0.08]">
                    <tr>
                      {headers.slice(0, 8).map((h) => (
                        <th key={h} className="py-2.5 px-3 font-mono font-semibold text-[#9CA3AF] whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {pagedRows.length === 0 ? (
                      <tr>
                        <td colSpan={Math.min(8, headers.length || 1)} className="py-10 text-center text-[#9CA3AF]">
                          No records match the current filter criteria.
                        </td>
                      </tr>
                    ) : (
                      pagedRows.map((row, idx) => (
                        <tr key={idx} className="hover:bg-white/[0.03] transition-colors">
                          {headers.slice(0, 8).map((h) => (
                            <td key={h} className="py-2.5 px-3 font-mono text-[#E5E7EB] whitespace-nowrap max-w-[180px] truncate">
                              {row[h] || '—'}
                            </td>
                          ))}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-white/[0.08] text-xs font-mono text-[#9CA3AF]">
              <span className="tabular-nums">
                Page {safePage} of {totalPages.toLocaleString()}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label="Previous page"
                  className="biz-btn-secondary p-2 rounded-lg disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  aria-label="Next page"
                  className="biz-btn-secondary p-2 rounded-lg disabled:opacity-40"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'visual' && (
        <div className="biz-card p-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block biz-label mb-1">Chart Type</label>
              <select
                value={chartType}
                onChange={(e) => setChartType(e.target.value as typeof chartType)}
                className="biz-input w-full px-3 py-2 rounded-lg text-xs"
              >
                <option value="bar">Bar Chart</option>
                <option value="line">Line Chart</option>
                <option value="pie">Pie / Donut Chart</option>
                <option value="histogram">Histogram (Numeric Distribution)</option>
                <option value="scatter">Scatter Plot (Numeric Correlation)</option>
              </select>
            </div>
            <div>
              <label className="block biz-label mb-1">X-Axis / Group Column</label>
              <select
                value={effectiveXCol}
                onChange={(e) => setXCol(e.target.value)}
                className="biz-input w-full px-3 py-2 rounded-lg text-xs font-mono"
              >
                {headers.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block biz-label mb-1">Y-Axis / Metric Column</label>
              <select
                value={effectiveYCol}
                onChange={(e) => setYCol(e.target.value)}
                className="biz-input w-full px-3 py-2 rounded-lg text-xs font-mono"
              >
                <option value="__count__">Row Count</option>
                {headers.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="border border-white/[0.08] rounded-xl p-4 bg-[#121316]/60">
            <ExplorerDynamicChart
              chartType={chartType}
              rows={filteredRows}
              xCol={effectiveXCol}
              yCol={effectiveYCol}
            />
          </div>
        </div>
      )}

      {activeTab === 'profile' && tableProfile && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="biz-card p-4">
              <div className="biz-label">Row Count</div>
              <div className="font-display text-xl font-bold text-[#F3F4F6] tabular-nums mt-1">
                {tableProfile.rowCount.toLocaleString()}
              </div>
            </div>
            <div className="biz-card p-4">
              <div className="biz-label">Column Count</div>
              <div className="font-display text-xl font-bold text-[#F3F4F6] tabular-nums mt-1">
                {tableProfile.columnCount}
              </div>
            </div>
            <div className="biz-card p-4">
              <div className="biz-label">Duplicate Records</div>
              <div className="font-display text-xl font-bold text-[#F3F4F6] tabular-nums mt-1">
                {tableProfile.duplicateRowCount.toLocaleString()}
              </div>
            </div>
            <div className="biz-card p-4">
              <div className="biz-label">Quality Warnings</div>
              <div className="font-display text-xl font-bold text-amber-400 tabular-nums mt-1">
                {tableProfile.qualityWarnings.length}
              </div>
            </div>
          </div>

          {tableProfile.qualityWarnings.length > 0 && (
            <div className="biz-card p-4 border-amber-500/30 bg-amber-500/10 space-y-1.5">
              <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                <span>Data Quality Warnings</span>
              </div>
              {tableProfile.qualityWarnings.map((w, i) => (
                <div key={i} className="text-xs text-amber-200">
                  • {w}
                </div>
              ))}
            </div>
          )}

          <div className="biz-card p-5">
            <h2 className="font-display text-base font-bold text-[#F3F4F6] mb-3">Column Statistics &amp; Type Profile</h2>

            {/* Mobile Column Cards */}
            <div className="sm:hidden space-y-2.5">
              {tableProfile.columns.map((col) => (
                <div key={`col-mob-${col.name}`} className="p-3 rounded-xl biz-glass-subtle text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-[#F3F4F6] truncate">{col.name}</span>
                    <span className="text-[11px] font-mono font-medium text-[#FF5533] capitalize shrink-0">{col.inferredType}</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#9CA3AF] font-mono tabular-nums">
                    <span>Missing: {col.missingCount.toLocaleString()} ({col.missingPct.toFixed(1)}%)</span>
                    <span>Unique: {col.uniqueCount.toLocaleString()}</span>
                  </div>
                  <div className="text-[11px] font-mono text-[#D1D5DB] break-words">
                    {col.numericSummary
                      ? `min ${col.numericSummary.min.toFixed(1)} · mean ${col.numericSummary.mean.toFixed(1)} · med ${col.numericSummary.median.toFixed(1)} · max ${col.numericSummary.max.toFixed(1)}`
                      : col.dateRange
                        ? `${col.dateRange.min} → ${col.dateRange.max}`
                        : col.sampleValues.slice(0, 2).join(', ') || '—'}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Column Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] biz-label">
                    <th className="py-2 pr-3">Column</th>
                    <th className="py-2 px-3">Inferred Type</th>
                    <th className="py-2 px-3 text-right">Missing</th>
                    <th className="py-2 px-3 text-right">Unique</th>
                    <th className="py-2 pl-3">Summary / Date Range</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {tableProfile.columns.map((col) => (
                    <tr key={col.name} className="hover:bg-white/[0.03] transition-colors">
                      <td className="py-2.5 pr-3 font-mono font-semibold text-[#F3F4F6]">{col.name}</td>
                      <td className="py-2.5 px-3 text-[#9CA3AF] capitalize">{col.inferredType}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#E5E7EB]">
                        {col.missingCount.toLocaleString()} ({col.missingPct.toFixed(1)}%)
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#E5E7EB]">
                        {col.uniqueCount.toLocaleString()}
                      </td>
                      <td className="py-2.5 pl-3 text-[#D1D5DB] font-mono">
                        {col.numericSummary
                          ? `min ${col.numericSummary.min.toFixed(1)} · mean ${col.numericSummary.mean.toFixed(1)} · med ${col.numericSummary.median.toFixed(1)} · max ${col.numericSummary.max.toFixed(1)}`
                          : col.dateRange
                            ? `${col.dateRange.min} → ${col.dateRange.max}`
                            : col.sampleValues.slice(0, 2).join(', ') || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
