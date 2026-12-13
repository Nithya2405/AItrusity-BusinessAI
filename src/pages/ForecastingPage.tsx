import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Play, TrendingUp } from 'lucide-react';
import { runChronologicalForecast } from '../olist/analytics';
import type {
  ForecastMetricKey,
  ForecastModelKey,
  OverviewSummary,
  RouteId,
} from '../olist/types';
import { ForecastConfidenceChart } from '../components/SvgCharts';
import { EmptyDatasetState } from '../components/UiPrimitives';

interface ForecastingPageProps {
  hasOrders: boolean;
  overview: OverviewSummary;
  defaultHorizonDays: number;
  splitRatio: number;
  onLogActivity: (title: string, detail: string) => void;
  onNavigate: (route: RouteId) => void;
}

export function ForecastingPage({
  hasOrders,
  overview,
  defaultHorizonDays,
  splitRatio,
  onLogActivity,
  onNavigate,
}: ForecastingPageProps) {
  const [metric, setMetric] = useState<ForecastMetricKey>('orders');
  const [horizonDays, setHorizonDays] = useState<number>(defaultHorizonDays || 30);
  const [modelKey, setModelKey] = useState<ForecastModelKey>('holt_winters');

  const forecast = useMemo(() => {
    return runChronologicalForecast({
      dailySeries: overview.dailySeries,
      metric,
      modelKey,
      horizonDays,
      trainRatio: splitRatio,
    });
  }, [overview.dailySeries, metric, modelKey, horizonDays, splitRatio]);

  if (!hasOrders) {
    return (
      <div className="space-y-4 animate-view-fade">
        <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F3F4F6]">KPI Forecasting</h1>
        <EmptyDatasetState onGoToDatasets={() => onNavigate('datasets')} />
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-view-fade">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F3F4F6]">KPI Forecasting</h1>
          <p className="text-xs sm:text-sm text-[#9CA3AF] mt-0.5">
            Predict future Olist business trends using strict chronological train/test splits (no data leakage)
          </p>
        </div>

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap sm:items-center gap-2 w-full sm:w-auto">
          <select
            aria-label="Forecast KPI"
            value={metric}
            onChange={(e) => setMetric(e.target.value as ForecastMetricKey)}
            className="biz-input w-full sm:w-auto px-3 py-2 rounded-lg text-xs font-medium min-h-[40px]"
          >
            <option value="orders">Order Volume</option>
            <option value="itemRevenue">Item Revenue (R$)</option>
            <option value="lateRatePct">Late Delivery Rate (%)</option>
          </select>

          <select
            aria-label="Forecast Horizon"
            value={horizonDays}
            onChange={(e) => setHorizonDays(Number(e.target.value))}
            className="biz-input w-full sm:w-auto px-3 py-2 rounded-lg text-xs font-medium min-h-[40px]"
          >
            <option value={14}>14 Days Ahead</option>
            <option value={30}>30 Days Ahead</option>
            <option value={60}>60 Days Ahead</option>
            <option value={90}>90 Days Ahead</option>
          </select>

          <select
            aria-label="Forecast Model"
            value={modelKey}
            onChange={(e) => setModelKey(e.target.value as ForecastModelKey)}
            className="biz-input w-full sm:w-auto px-3 py-2 rounded-lg text-xs font-medium min-h-[40px]"
          >
            <option value="holt_winters">Holt-Winters Exponential Smoothing</option>
            <option value="seasonal_linear">Linear Trend + Seasonality</option>
            <option value="moving_average">Moving Average Baseline</option>
          </select>

          <button
            type="button"
            onClick={() =>
              onLogActivity(
                `Forecast evaluated (${forecast.metricLabel})`,
                `${forecast.modelLabel} · ${horizonDays}d horizon · RMSE ${forecast.rmse?.toFixed(2) ?? 'N/A'}`
              )
            }
            className="biz-btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md text-xs min-h-[40px]"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Run Forecast</span>
          </button>
        </div>
      </div>

      {!forecast.canRun ? (
        <div className="biz-card p-6 border-amber-500/30 bg-amber-500/10 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="font-display text-sm font-bold text-[#F3F4F6]">Forecasting Cannot Run on Current Series</h2>
            <p className="text-xs text-amber-200 mt-1">{forecast.reasonIfUnavailable}</p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Chart Card */}
          <div
            className="biz-card animate-card-stagger p-4 sm:p-5 lg:col-span-8"
            style={{ '--stagger': 0 } as React.CSSProperties}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#FF5533]" />
                <h2 className="font-display text-base font-bold text-[#F3F4F6]">{forecast.metricLabel} Forecast</h2>
              </div>
              <span className="text-[11px] font-mono text-[#9CA3AF]">
                Train: {forecast.trainCount}d · Holdout Test: {forecast.testCount}d · Horizon: +{forecast.horizonCount}d
              </span>
            </div>
            <ForecastConfidenceChart points={forecast.points} />
          </div>

          {/* Right Forecast Results Panel */}
          <div
            className="biz-card animate-card-stagger p-4 sm:p-5 lg:col-span-4 flex flex-col justify-between"
            style={{ '--stagger': 1 } as React.CSSProperties}
          >
            <div>
              <h2 className="font-display text-base font-bold text-[#F3F4F6] mb-3">Forecast Results</h2>
              <dl className="divide-y divide-white/[0.06] text-xs">
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-[#9CA3AF]">Model</dt>
                  <dd className="font-semibold text-[#F3F4F6] text-right">{forecast.modelLabel}</dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-[#9CA3AF]">Train Split</dt>
                  <dd className="font-mono text-[#D1D5DB] text-right">{forecast.trainRangeLabel}</dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-[#9CA3AF]">Test Holdout</dt>
                  <dd className="font-mono text-[#D1D5DB] text-right">{forecast.testRangeLabel}</dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-[#9CA3AF]">MAE (Test)</dt>
                  <dd className="font-mono font-bold text-[#F3F4F6] tabular-nums">
                    {forecast.mae !== null ? forecast.mae.toFixed(2) : 'N/A'}
                  </dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-[#9CA3AF]">RMSE (Test)</dt>
                  <dd className="font-mono font-bold text-[#F3F4F6] tabular-nums">
                    {forecast.rmse !== null ? forecast.rmse.toFixed(2) : 'N/A'}
                  </dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-[#9CA3AF]">MAPE (Test)</dt>
                  <dd className="font-mono font-bold text-[#F3F4F6] tabular-nums">
                    {forecast.mape !== null ? `${forecast.mape.toFixed(1)}%` : 'N/A'}
                  </dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-[#9CA3AF]">
                    {metric === 'lateRatePct' ? 'Projected Avg Rate' : `Projected ${horizonDays}d Total`}
                  </dt>
                  <dd className="font-mono font-bold text-[#FF5533] tabular-nums">
                    {forecast.projectedNextTotal !== null
                      ? metric === 'itemRevenue'
                        ? `R$ ${forecast.projectedNextTotal.toLocaleString(undefined, { maximumFractionDigits: 0 })}`
                        : metric === 'lateRatePct'
                          ? `${forecast.projectedNextTotal.toFixed(1)}%`
                          : Math.round(forecast.projectedNextTotal).toLocaleString()
                      : 'N/A'}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="mt-3 p-3 rounded-xl biz-glass-subtle border-emerald-500/30 text-xs text-emerald-300 space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                <span>Chronological evaluation completed</span>
              </div>
              <div className="text-[11px] text-emerald-200/80">{forecast.mapeNote}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
