import React, { useMemo, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, GitCompare, Search } from 'lucide-react';
import { runAnomalyScan } from '../olist/analytics';
import type {
  AdvancedChallengeReport,
  AnomalyMethodKey,
  AnomalyMetricKey,
  AnomalyObservation,
  MasterOrderRecord,
  OverviewSummary,
  RouteId,
} from '../olist/types';
import { AnomalySeriesChart } from '../components/SvgCharts';
import { EmptyDatasetState, ModalDialog } from '../components/UiPrimitives';

interface AnomalyDetectionPageProps {
  masterOrders: MasterOrderRecord[];
  overview: OverviewSummary;
  advancedChallenge: AdvancedChallengeReport;
  defaultMethod: AnomalyMethodKey;
  zThreshold: number;
  onLogActivity: (title: string, detail: string) => void;
  onNavigate: (route: RouteId) => void;
}

export function AnomalyDetectionPage({
  masterOrders,
  overview,
  advancedChallenge,
  defaultMethod,
  zThreshold,
  onLogActivity,
  onNavigate,
}: AnomalyDetectionPageProps) {
  const [metric, setMetric] = useState<AnomalyMetricKey>('orders');
  const [method, setMethod] = useState<AnomalyMethodKey>(defaultMethod);
  const [dateWindow, setDateWindow] = useState<'all' | '180d' | '90d'>('all');
  const [scanNonce, setScanNonce] = useState(0);
  const [inspected, setInspected] = useState<AnomalyObservation | null>(null);

  const dateBounds = useMemo(() => {
    if (overview.dailySeries.length === 0 || dateWindow === 'all') {
      return { startDate: undefined, endDate: undefined };
    }
    const maxDate = overview.dailySeries[overview.dailySeries.length - 1].period;
    const days = dateWindow === '90d' ? 90 : 180;
    const startMs = Date.parse(`${maxDate}T00:00:00Z`) - days * 86_400_000;
    return { startDate: new Date(startMs).toISOString().slice(0, 10), endDate: maxDate };
  }, [overview.dailySeries, dateWindow]);

  const scanResult = useMemo(() => {
    void scanNonce;
    return runAnomalyScan({
      records: masterOrders,
      dailySeries: overview.dailySeries,
      metric,
      method,
      zThreshold,
      startDate: dateBounds.startDate,
      endDate: dateBounds.endDate,
    });
  }, [masterOrders, overview.dailySeries, metric, method, zThreshold, dateBounds, scanNonce]);

  if (masterOrders.length === 0) {
    return (
      <div className="space-y-4 animate-view-fade">
        <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F3F4F6]">Anomaly Detection</h1>
        <EmptyDatasetState onGoToDatasets={() => onNavigate('datasets')} />
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-view-fade">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F3F4F6]">Anomaly Detection</h1>
          <p className="text-xs sm:text-sm text-[#9CA3AF] mt-0.5">
            Detect statistically unusual daily operational behavior across Olist records ({scanResult.methodLabel})
          </p>
        </div>

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap sm:items-center gap-2 w-full sm:w-auto">
          <select
            aria-label="Anomaly Metric"
            value={metric}
            onChange={(e) => setMetric(e.target.value as AnomalyMetricKey)}
            className="biz-input w-full sm:w-auto px-3 py-2 rounded-lg text-xs font-medium min-h-[40px]"
          >
            <option value="orders">Order Volume</option>
            <option value="itemRevenue">Item Revenue (R$)</option>
            <option value="avgDeliveryDays">Avg Delivery Time (days)</option>
            <option value="cancellationRatePct">Cancellation Rate (%)</option>
          </select>

          <select
            aria-label="Anomaly Method"
            value={method}
            onChange={(e) => setMethod(e.target.value as AnomalyMethodKey)}
            className="biz-input w-full sm:w-auto px-3 py-2 rounded-lg text-xs font-medium min-h-[40px]"
          >
            <option value="mad_zscore">Modified Z-Score (MAD)</option>
            <option value="iqr">Tukey IQR Fence</option>
            <option value="isolation_forest">Isolation Forest</option>
          </select>

          <select
            aria-label="Anomaly Date Range"
            value={dateWindow}
            onChange={(e) => setDateWindow(e.target.value as typeof dateWindow)}
            className="biz-input w-full sm:w-auto px-3 py-2 rounded-lg text-xs font-medium min-h-[40px]"
          >
            <option value="all">All Imported Dates</option>
            <option value="180d">Last 6 Months</option>
            <option value="90d">Last 3 Months</option>
          </select>

          <button
            type="button"
            onClick={() => {
              setScanNonce((n) => n + 1);
              onLogActivity(
                `Anomaly scan executed (${scanResult.metricLabel})`,
                `${scanResult.anomalyCount} anomalies flagged via ${scanResult.methodLabel}`
              );
            }}
            className="biz-btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md text-xs min-h-[40px]"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Scan Data</span>
          </button>
        </div>
      </div>

      {!scanResult.canRun ? (
        <div className="biz-card p-6 border-amber-500/30 bg-amber-500/10 text-xs text-amber-200">
          {scanResult.reasonIfUnavailable}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Chart */}
          <div
            className="biz-card animate-card-stagger p-4 sm:p-5 lg:col-span-7"
            style={{ '--stagger': 0 } as React.CSSProperties}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#FF5533]" />
                <h2 className="font-display text-base font-bold text-[#F3F4F6]">Anomaly Alerts</h2>
              </div>
              <span className="text-[11px] font-mono text-[#9CA3AF]">
                Rule: {scanResult.thresholdDescription} · {scanResult.anomalyCount} flagged / {scanResult.totalPoints} days
              </span>
            </div>
            <AnomalySeriesChart
              observations={scanResult.observations}
              selectedDate={inspected?.date ?? null}
              onSelectObservation={(obs) => setInspected(obs)}
            />
          </div>

          {/* Right Recent Anomalies List */}
          <div
            className="biz-card animate-card-stagger p-4 sm:p-5 lg:col-span-5 flex flex-col"
            style={{ '--stagger': 1 } as React.CSSProperties}
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="font-display text-base font-bold text-[#F3F4F6]">Recent Anomalies</h2>
              <span className="text-xs font-mono text-[#9CA3AF]">Tap row to inspect</span>
            </div>

            {scanResult.recentAnomalies.length === 0 ? (
              <div className="py-10 text-center text-xs text-emerald-300 biz-glass-subtle rounded-xl border-emerald-500/30 px-4">
                <CheckCircle2 className="w-6 h-6 mx-auto mb-2 text-emerald-400" />
                No statistical anomalies detected for <strong className="text-[#F3F4F6]">{scanResult.metricLabel}</strong> under{' '}
                {scanResult.methodLabel}.
              </div>
            ) : (
              <>
                {/* Mobile Tap-to-Inspect Cards */}
                <div className="sm:hidden space-y-2 max-h-[340px] overflow-y-auto">
                  {scanResult.recentAnomalies.slice(0, 15).map((an, idx) => (
                    <button
                      key={`an-mob-${an.date}`}
                      type="button"
                      onClick={() => setInspected(an)}
                      className="biz-press w-full text-left p-3 rounded-xl biz-glass-subtle hover:border-[#FF5533]/40 space-y-1.5 text-xs animate-card-stagger"
                      style={{ '--stagger': Math.min(idx, 6) } as React.CSSProperties}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-[#F3F4F6]">{an.date}</span>
                        <span
                          className={`text-[11px] font-mono font-bold ${
                            an.severity === 'High'
                              ? 'text-rose-400'
                              : an.severity === 'Medium'
                                ? 'text-amber-400'
                                : 'text-[#9CA3AF]'
                          }`}
                        >
                          {an.severity}
                        </span>
                      </div>
                      <div className="flex items-center justify-between font-mono tabular-nums text-[11px] text-[#9CA3AF]">
                        <span>Obs: <strong className="text-[#F3F4F6]">{an.observed.toFixed(1)}</strong></span>
                        <span>Exp: {an.expectedBaseline.toFixed(1)}</span>
                        <span className={an.deviationPct >= 0 ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>
                          {an.deviationPct >= 0 ? '+' : ''}
                          {an.deviationPct.toFixed(1)}%
                        </span>
                      </div>
                    </button>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden sm:block overflow-x-auto max-h-[320px] overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.08] biz-label">
                        <th className="py-2 pr-2">Date</th>
                        <th className="py-2 px-2 text-right">Observed</th>
                        <th className="py-2 px-2 text-right">Expected</th>
                        <th className="py-2 px-2 text-right">Deviation</th>
                        <th className="py-2 pl-2 text-right">Severity</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {scanResult.recentAnomalies.slice(0, 15).map((an) => (
                        <tr
                          key={an.date}
                          onClick={() => setInspected(an)}
                          className="hover:bg-white/[0.04] cursor-pointer transition-colors"
                        >
                          <td className="py-2.5 pr-2 font-mono font-medium text-[#F3F4F6] whitespace-nowrap">
                            {an.date}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#F3F4F6]">
                            {an.observed.toFixed(1)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#9CA3AF]">
                            {an.expectedBaseline.toFixed(1)}
                          </td>
                          <td
                            className={`py-2.5 px-2 text-right font-mono tabular-nums font-semibold ${
                              an.deviationPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {an.deviationPct >= 0 ? '+' : ''}
                            {an.deviationPct.toFixed(1)}%
                          </td>
                          <td className="py-2.5 pl-2 text-right">
                            <span
                              className={`text-[11px] font-mono font-bold ${
                                an.severity === 'High'
                                  ? 'text-rose-400'
                                  : an.severity === 'Medium'
                                    ? 'text-amber-400'
                                    : 'text-[#9CA3AF]'
                              }`}
                            >
                              {an.severity}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Advanced Challenge: Delay Surge Under Normal Utilization & Correlation vs. Causation */}
      <div className="biz-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <GitCompare className="w-4 h-4 text-[#FF5533]" />
            <div>
              <h2 className="font-display text-base font-bold text-[#F3F4F6]">
                Causal Delay Investigation (Normal Resource Utilization Check)
              </h2>
              <p className="text-xs text-[#9CA3AF]">
                Isolates sudden operational delay surges while utilization stays normal and separates causal drivers from spurious correlations
              </p>
            </div>
          </div>
          {advancedChallenge.canRun && (
            <span
              className={`px-2.5 py-1 rounded-md font-mono text-[11px] font-semibold border ${
                advancedChallenge.detected
                  ? 'bg-[#FF5533]/15 text-[#FF6B4D] border-[#FF5533]/35'
                  : 'bg-emerald-500/12 text-emerald-400 border-emerald-500/30'
              }`}
            >
              {advancedChallenge.detected
                ? `Surge Detected (${advancedChallenge.windowStart} → ${advancedChallenge.windowEnd})`
                : 'Normal Variance Baseline'}
            </span>
          )}
        </div>

        {!advancedChallenge.canRun ? (
          <div className="p-4 rounded-xl biz-glass-subtle text-xs text-[#9CA3AF]">
            {advancedChallenge.reasonIfUnavailable}
          </div>
        ) : (
          <>
            {/* Stage Decomposition & Utilization Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="p-3.5 rounded-xl biz-glass-subtle">
                <div className="biz-label">Late Rate (Surge vs Base)</div>
                <div className="font-display text-lg font-bold text-[#FF5533] tabular-nums mt-1">
                  {advancedChallenge.surgeDelayRatePct.toFixed(1)}%
                  <span className="text-xs font-mono text-[#9CA3AF] font-normal ml-1.5">
                    vs {advancedChallenge.baselineDelayRatePct.toFixed(1)}%
                  </span>
                </div>
                <div className="text-[11px] font-mono text-amber-300 mt-0.5">
                  +{advancedChallenge.delayJumpPctPoints.toFixed(1)} pp jump
                </div>
              </div>

              <div className="p-3.5 rounded-xl biz-glass-subtle">
                <div className="biz-label">Resource Utilization</div>
                <div className="font-display text-lg font-bold text-emerald-400 tabular-nums mt-1 flex items-center gap-1.5">
                  <Activity className="w-4 h-4 shrink-0" />
                  <span>{advancedChallenge.surgeUtilizationPct.toFixed(1)}%</span>
                </div>
                <div className="text-[11px] font-mono text-[#9CA3AF] mt-0.5">
                  Status: {advancedChallenge.utilizationStatus} (base {advancedChallenge.baselineUtilizationPct.toFixed(1)}%)
                </div>
              </div>

              <div className="p-3.5 rounded-xl biz-glass-subtle">
                <div className="biz-label">Warehouse Handoff Lag</div>
                <div className="font-display text-lg font-bold text-[#F3F4F6] tabular-nums mt-1">
                  {advancedChallenge.warehouseLagSurgeDays.toFixed(1)}d
                  <span className="text-xs font-mono text-[#9CA3AF] font-normal ml-1.5">
                    vs {advancedChallenge.warehouseLagBaselineDays.toFixed(1)}d
                  </span>
                </div>
                <div className="text-[11px] font-mono text-[#9CA3AF] mt-0.5">Approval → Carrier drop-off</div>
              </div>

              <div className="p-3.5 rounded-xl biz-glass-subtle">
                <div className="biz-label">Carrier Line-Haul Transit</div>
                <div className="font-display text-lg font-bold text-[#F3F4F6] tabular-nums mt-1">
                  {advancedChallenge.carrierLagSurgeDays.toFixed(1)}d
                  <span className="text-xs font-mono text-[#9CA3AF] font-normal ml-1.5">
                    vs {advancedChallenge.carrierLagBaselineDays.toFixed(1)}d
                  </span>
                </div>
                <div className="text-[11px] font-mono text-[#9CA3AF] mt-0.5">Carrier → Customer delivery</div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl biz-glass-banner text-xs text-[#D1D5DB] leading-relaxed">
              {advancedChallenge.summaryNarrative}
            </div>

            {/* Correlation vs Causation Factor Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] biz-label">
                    <th className="py-2 pr-3">Operational Factor</th>
                    <th className="py-2 px-3 text-right">Raw Corr (r)</th>
                    <th className="py-2 px-3 text-right">Controlled Lift</th>
                    <th className="py-2 px-3">Stratified Control</th>
                    <th className="py-2 pl-3 text-right">Causal Verdict</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {advancedChallenge.factors.map((f) => (
                    <tr key={f.key} className="hover:bg-white/[0.03] transition-colors">
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-[#F3F4F6]">{f.label}</div>
                        <div className="text-[11px] text-[#9CA3AF] mt-0.5">{f.explanation}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#E5E7EB]">
                        {f.pearsonR >= 0 ? '+' : ''}
                        {f.pearsonR.toFixed(3)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#F3F4F6]">
                        {f.causalLiftPctPoints >= 0 ? '+' : ''}
                        {f.causalLiftPctPoints.toFixed(1)} pp
                      </td>
                      <td className="py-2.5 px-3 text-[11px] font-mono text-[#9CA3AF]">{f.controlComparison}</td>
                      <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded font-mono text-[11px] font-semibold border ${
                            f.verdict === 'Causal Driver'
                              ? 'bg-[#FF5533]/15 text-[#FF6B4D] border-[#FF5533]/35'
                              : f.verdict === 'Confounded / Spurious'
                                ? 'bg-amber-500/12 text-amber-300 border-amber-500/30'
                                : 'bg-white/[0.05] text-[#9CA3AF] border-white/[0.08]'
                          }`}
                        >
                          {f.verdict}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Evidence-Backed Actions */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {advancedChallenge.recommendedActions.map((act, idx) => (
                <div key={idx} className="p-3.5 rounded-xl biz-glass-subtle space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="biz-label">Recommended Action</span>
                    <span className="font-mono text-[11px] font-semibold text-[#FF5533]">{act.priority}</span>
                  </div>
                  <div className="font-semibold text-[#F3F4F6] leading-snug">{act.action}</div>
                  <div className="text-[11px] text-[#9CA3AF] leading-snug">{act.evidence}</div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Detailed Anomaly Record Inspector */}
      <ModalDialog
        open={inspected !== null}
        onClose={() => setInspected(null)}
        title={inspected ? `Anomaly Record: ${inspected.date}` : 'Anomaly Inspector'}
        subtitle={inspected ? `${inspected.metricLabel} · ${scanResult.methodLabel}` : undefined}
        maxWidthClass="max-w-xl"
      >
        {inspected && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 rounded-xl biz-glass-subtle">
                <div className="text-[#9CA3AF]">Observed Value</div>
                <div className="font-display text-lg font-bold text-[#F3F4F6] tabular-nums mt-0.5">
                  {inspected.observed.toFixed(2)}
                </div>
              </div>
              <div className="p-3 rounded-xl biz-glass-subtle">
                <div className="text-[#9CA3AF]">Expected Baseline</div>
                <div className="font-display text-lg font-bold text-[#F3F4F6] tabular-nums mt-0.5">
                  {inspected.expectedBaseline.toFixed(2)}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#FF5533]/12 border border-[#FF5533]/30">
                <div className="text-[#FF6B4D]">Severity / Score</div>
                <div className="font-display text-lg font-bold text-[#FF5533] tabular-nums mt-0.5">
                  {inspected.severity} ({inspected.score.toFixed(2)})
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl biz-glass-subtle">
              <div className="font-semibold text-[#F3F4F6] mb-1">Statistical Explanation</div>
              <p className="text-[#D1D5DB] leading-relaxed">{inspected.explanation}</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl border border-white/[0.08] bg-[#1A1C23]">
                <div className="font-semibold text-[#F3F4F6] mb-1.5">Top Categories on {inspected.date}</div>
                {inspected.topCategoriesOnDate.map((c) => (
                  <div key={c.category} className="flex justify-between py-0.5 text-[#9CA3AF]">
                    <span className="truncate pr-2">{c.category}</span>
                    <span className="font-mono text-[#E5E7EB] tabular-nums">{c.count}</span>
                  </div>
                ))}
              </div>
              <div className="p-3 rounded-xl border border-white/[0.08] bg-[#1A1C23]">
                <div className="font-semibold text-[#F3F4F6] mb-1.5">Top Customer States</div>
                {inspected.topStatesOnDate.map((s) => (
                  <div key={s.state} className="flex justify-between py-0.5 text-[#9CA3AF]">
                    <span>{s.state}</span>
                    <span className="font-mono text-[#E5E7EB] tabular-nums">{s.count}</span>
                  </div>
                ))}
              </div>
            </div>

            {inspected.sampleOrderIds.length > 0 && (
              <div>
                <div className="font-semibold text-[#F3F4F6] mb-1.5">Sample Olist Order IDs on {inspected.date}</div>
                <div className="flex flex-wrap gap-1.5">
                  {inspected.sampleOrderIds.map((oid) => (
                    <span key={oid} className="font-mono text-[11px] bg-white/[0.05] border border-white/[0.08] px-2 py-1 rounded text-[#E5E7EB]">
                      {oid}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
