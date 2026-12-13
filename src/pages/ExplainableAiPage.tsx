import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, Lightbulb, Send, ShieldCheck } from 'lucide-react';
import {
  buildExplainabilityMarkdownReport,
  explainOrderPrediction,
  type TrainedModelArtifacts,
} from '../olist/analytics';
import type { MasterOrderRecord, OrderPredictionExplanation, RouteId } from '../olist/types';
import { HorizontalBarChart } from '../components/SvgCharts';
import { EmptyDatasetState } from '../components/UiPrimitives';

interface ExplainableAiPageProps {
  masterOrders: MasterOrderRecord[];
  modelArtifacts: TrainedModelArtifacts;
  onLogActivity: (title: string, detail: string) => void;
  onNavigate: (route: RouteId) => void;
}

export function ExplainableAiPage({
  masterOrders,
  modelArtifacts,
  onLogActivity,
  onNavigate,
}: ExplainableAiPageProps) {
  const [target, setTarget] = useState<'late_delivery' | 'delivery_days'>('late_delivery');
  const [algorithm, setAlgorithm] = useState<
    'logistic_regression' | 'boosted_stumps' | 'random_forest' | 'ridge_regression'
  >('logistic_regression');

  const sampleOrders = modelArtifacts.samplePool;
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');

  // Interactive Prediction API Simulator state
  const [apiLeadDays, setApiLeadDays] = useState<number>(14);
  const [apiRevenue, setApiRevenue] = useState<number>(185);
  const [apiFreight, setApiFreight] = useState<number>(32);
  const [apiWeightKg, setApiWeightKg] = useState<number>(3.4);
  const [apiSameState, setApiSameState] = useState<boolean>(false);
  const [apiWeekend, setApiWeekend] = useState<boolean>(false);
  const [apiLoading, setApiLoading] = useState<boolean>(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [apiResult, setApiResult] = useState<
    (OrderPredictionExplanation & { riskTier: 'High' | 'Medium' | 'Low' }) | null
  >(null);

  const activeOrder = useMemo(() => {
    if (sampleOrders.length === 0) return null;
    return sampleOrders.find((o) => o.order_id === selectedOrderId) ?? sampleOrders[0];
  }, [sampleOrders, selectedOrderId]);

  const effectiveAlg =
    target === 'delivery_days'
      ? 'ridge_regression'
      : algorithm === 'ridge_regression'
        ? 'logistic_regression'
        : algorithm;

  const modelReady =
    target === 'delivery_days'
      ? modelArtifacts.ridgeModel.summary.status === 'Evaluated'
      : modelArtifacts.logisticModel.summary.status === 'Evaluated';

  const explanation = useMemo(() => {
    if (!activeOrder || !modelReady) return null;
    return explainOrderPrediction({
      order: activeOrder,
      artifacts: modelArtifacts,
      target,
      algorithm: effectiveAlg,
    });
  }, [activeOrder, modelArtifacts, modelReady, target, effectiveAlg]);

  const activeGlobalImportance =
    effectiveAlg === 'boosted_stumps'
      ? modelArtifacts.boostedStumpsModel.summary.globalImportance
      : effectiveAlg === 'random_forest'
        ? modelArtifacts.randomForestModel.summary.globalImportance
        : effectiveAlg === 'ridge_regression'
          ? modelArtifacts.ridgeModel.summary.globalImportance
          : modelArtifacts.logisticModel.summary.globalImportance;

  const handleDownloadExplainabilityReport = () => {
    if (!explanation) return;
    const md = buildExplainabilityMarkdownReport(explanation, activeGlobalImportance);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `BusinessAI_Explainability_${explanation.orderId.slice(0, 12)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLiveApiPredict = async () => {
    setApiLoading(true);
    setApiError(null);
    try {
      const resp = await fetch('/api/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: 'live_api_probe',
          estimatedLeadDays: apiLeadDays,
          itemRevenue: apiRevenue,
          freightTotal: apiFreight,
          sameState: apiSameState,
          itemCount: 1,
          weightKg: apiWeightKg,
          isWeekend: apiWeekend,
          installments: 2,
          algorithm: effectiveAlg,
          target,
        }),
      });
      const json = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        prediction?: OrderPredictionExplanation & { riskTier: 'High' | 'Medium' | 'Low' };
      };
      if (!resp.ok || !json.prediction) {
        setApiError(json.error ?? 'Prediction API request failed.');
      } else {
        setApiResult(json.prediction);
        onLogActivity(
          `POST /api/predict executed (${json.prediction.riskTier} Risk)`,
          json.prediction.summaryText
        );
      }
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Network error calling /api/predict');
    } finally {
      setApiLoading(false);
    }
  };

  if (masterOrders.length === 0) {
    return (
      <div className="space-y-4 animate-view-fade">
        <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F3F4F6]">Explainable AI</h1>
        <EmptyDatasetState onGoToDatasets={() => onNavigate('datasets')} />
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-view-fade">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F3F4F6]">Explainable AI</h1>
          <p className="text-xs sm:text-sm text-[#9CA3AF] mt-0.5">
            Inspect exact SHAP-style additive feature attributions and run real-time scoring via POST /api/predict
          </p>
        </div>
        {explanation && (
          <button
            type="button"
            onClick={handleDownloadExplainabilityReport}
            className="biz-btn-secondary biz-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold min-h-[38px]"
          >
            <Download className="w-3.5 h-3.5 text-[#FF5533]" />
            <span>Export Explainability Report (.md)</span>
          </button>
        )}
      </div>

      {/* Controls Bar */}
      <div className="biz-card p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 items-end gap-3">
        <div className="lg:col-span-4 min-w-0">
          <label className="block biz-label mb-1">Prediction Target</label>
          <select
            value={target}
            onChange={(e) => {
              const next = e.target.value as 'late_delivery' | 'delivery_days';
              setTarget(next);
              if (next === 'delivery_days') setAlgorithm('ridge_regression');
              else if (algorithm === 'ridge_regression') setAlgorithm('logistic_regression');
            }}
            className="biz-input w-full px-3 py-2 rounded-lg text-xs font-medium min-h-[40px]"
          >
            <option value="late_delivery">Delivery Delay Classification (On-Time vs Late)</option>
            <option value="delivery_days">Delivery Time Regression (Days)</option>
          </select>
        </div>

        <div className="lg:col-span-3 min-w-0">
          <label className="block biz-label mb-1">Explainable Model</label>
          <select
            value={effectiveAlg}
            disabled={target === 'delivery_days'}
            onChange={(e) => setAlgorithm(e.target.value as typeof algorithm)}
            className="biz-input w-full px-3 py-2 rounded-lg text-xs font-medium disabled:opacity-60 min-h-[40px]"
          >
            {target === 'late_delivery' ? (
              <>
                <option value="logistic_regression">Logistic Regression (Exact Linear Log-Odds)</option>
                <option value="boosted_stumps">Gradient Boosted Stumps (Tree-Path Attribution)</option>
                <option value="random_forest">Bagged Decision Forest (TreeSHAP Attribution)</option>
              </>
            ) : (
              <option value="ridge_regression">Ridge Regression (Exact Day Contributions)</option>
            )}
          </select>
        </div>

        <div className="lg:col-span-3 min-w-0">
          <label className="block biz-label mb-1">Olist Order Record</label>
          <select
            value={activeOrder?.order_id ?? ''}
            onChange={(e) => setSelectedOrderId(e.target.value)}
            className="biz-input w-full px-3 py-2 rounded-lg text-xs font-mono min-h-[40px]"
          >
            {sampleOrders.map((o) => (
              <option key={o.order_id} value={o.order_id}>
                {o.order_id.slice(0, 14)}… · {o.customer_state} · {o.is_late ? 'Late' : 'On-Time'}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => {
            if (explanation) {
              onLogActivity(
                `Explained prediction for ${explanation.orderId.slice(0, 10)}...`,
                explanation.summaryText
              );
            }
          }}
          className="lg:col-span-2 biz-btn-primary px-5 py-2 rounded-md text-xs min-h-[40px] w-full"
        >
          Explain
        </button>
      </div>

      {!modelReady || !explanation ? (
        <div className="biz-card p-6 border-amber-500/30 bg-amber-500/10 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="font-display text-sm font-bold text-[#F3F4F6]">Cannot Generate Model Explanation Yet</h2>
            <p className="text-xs text-amber-200 mt-1">
              {modelArtifacts.logisticModel.summary.reasonIfUnavailable ??
                'At least 40 delivered orders with both purchase and delivery timestamps are required to train the explainable model.'}
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left: Prediction Summary & Key Factors */}
            <div
              className="biz-card animate-card-stagger p-5 lg:col-span-5 space-y-4"
              style={{ '--stagger': 0 } as React.CSSProperties}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Lightbulb className="w-4 h-4 text-[#FF5533]" />
                  <h2 className="font-display text-base font-bold text-[#F3F4F6]">Prediction Summary</h2>
                </div>
                <span className="text-[11px] font-mono text-[#9CA3AF]">{explanation.modelName}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl biz-glass-banner">
                  <div className="biz-label">Model Prediction</div>
                  <div className="font-display text-lg font-bold text-[#FF5533] tabular-nums mt-1">
                    {target === 'delivery_days'
                      ? `${explanation.predictedDeliveryDays.toFixed(1)} days`
                      : `${(explanation.predictedProbabilityLate * 100).toFixed(1)}% Late Risk`}
                  </div>
                </div>
                <div className="p-3 rounded-xl biz-glass-subtle">
                  <div className="biz-label">Actual Outcome</div>
                  <div className="font-display text-lg font-bold text-[#F3F4F6] tabular-nums mt-1">
                    {explanation.actualDeliveryDays !== null
                      ? `${explanation.actualDeliveryDays.toFixed(1)}d (${explanation.actualIsLate ? 'Late' : 'On-Time'})`
                      : 'Not Delivered'}
                  </div>
                </div>
              </div>

              <p className="text-xs text-[#D1D5DB] biz-glass-subtle rounded-xl p-3 leading-relaxed">
                {explanation.summaryText}
              </p>

              <div className="p-4 rounded-xl biz-glass-banner space-y-2">
                <h3 className="font-display text-xs font-bold text-[#F3F4F6]">Key Factors Influencing This Prediction</h3>
                <div className="space-y-2">
                  {explanation.contributions.slice(0, 4).map((c) => (
                    <div key={c.featureKey} className="flex items-start justify-between gap-2 text-xs">
                      <div className="flex items-start gap-1.5 min-w-0">
                        <CheckCircle2
                          className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                            c.direction === 'increases_risk' ? 'text-amber-400' : 'text-emerald-400'
                          }`}
                        />
                        <span className="text-[#D1D5DB]">
                          <strong className="text-[#F3F4F6]">{c.featureLabel}</strong> ({c.featureValueDisplay})
                        </span>
                      </div>
                      <span
                        className={`font-mono font-semibold shrink-0 tabular-nums ${
                          c.contribution >= 0 ? 'text-[#FF5533]' : 'text-emerald-400'
                        }`}
                      >
                        {c.contribution >= 0 ? '+' : ''}
                        {c.contribution.toFixed(2)}{' '}
                        {target === 'delivery_days'
                          ? 'd'
                          : effectiveAlg === 'random_forest'
                            ? 'prob'
                            : 'log-odds'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-[#9CA3AF]">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{explanation.baseValueLabel} · Strictly zero post-purchase timestamp leakage.</span>
              </div>
            </div>

            {/* Right: Local Attribution & Global Model Feature Importance */}
            <div
              className="biz-card animate-card-stagger p-5 lg:col-span-7 space-y-6"
              style={{ '--stagger': 1 } as React.CSSProperties}
            >
              <div>
                <h2 className="font-display text-base font-bold text-[#F3F4F6] mb-1">
                  Local Feature Attribution (Selected Order)
                </h2>
                <p className="text-xs text-[#9CA3AF] mb-3">
                  Exact additive shift relative to the training dataset baseline (
                  {target === 'delivery_days'
                    ? 'days'
                    : effectiveAlg === 'random_forest'
                      ? 'probability'
                      : 'log-odds'}
                  ). Coral pushes delay risk higher; emerald reduces risk.
                </p>
                <HorizontalBarChart
                  diverging
                  unitSuffix=""
                  items={explanation.contributions.map((c) => ({
                    label: c.featureLabel,
                    subLabel: c.featureValueDisplay,
                    value: c.contribution,
                    displayValue: `${c.contribution >= 0 ? '+' : ''}${c.contribution.toFixed(3)}`,
                  }))}
                />
              </div>

              <div className="pt-4 border-t border-white/[0.08]">
                <h2 className="font-display text-base font-bold text-[#F3F4F6] mb-1">
                  Global Model Feature Importance
                </h2>
                <p className="text-xs text-[#9CA3AF] mb-3">
                  Normalized parameter weights / split gain across all training orders.
                </p>
                <HorizontalBarChart
                  unitSuffix=""
                  items={activeGlobalImportance.slice(0, 6).map((g) => ({
                    label: g.featureLabel,
                    value: g.importance,
                    displayValue: g.importance.toFixed(2),
                  }))}
                />
              </div>
            </div>
          </div>

          {/* Live Server Prediction API Simulator (POST /api/predict) */}
          <div className="biz-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-[#F3F4F6]">
                  Live Prediction API Tester (<code className="font-mono text-[#FF5533]">POST /api/predict</code>)
                </h2>
                <p className="text-xs text-[#9CA3AF]">
                  Submit live order placement parameters directly to the Express inference backend and inspect calibrated risk &amp; local attributions
                </p>
              </div>
              <button
                type="button"
                disabled={apiLoading}
                onClick={() => void handleLiveApiPredict()}
                className="biz-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs min-h-[38px]"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{apiLoading ? 'Scoring...' : 'Score Order via API'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
              <div>
                <label className="block biz-label mb-1">Promised Days</label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={apiLeadDays}
                  onChange={(e) => setApiLeadDays(Number(e.target.value) || 1)}
                  className="biz-input w-full px-3 py-2 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block biz-label mb-1">Item Value (R$)</label>
                <input
                  type="number"
                  min={1}
                  step={5}
                  value={apiRevenue}
                  onChange={(e) => setApiRevenue(Number(e.target.value) || 1)}
                  className="biz-input w-full px-3 py-2 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block biz-label mb-1">Freight (R$)</label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={apiFreight}
                  onChange={(e) => setApiFreight(Number(e.target.value) || 0)}
                  className="biz-input w-full px-3 py-2 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block biz-label mb-1">Weight (kg)</label>
                <input
                  type="number"
                  min={0.1}
                  step={0.5}
                  value={apiWeightKg}
                  onChange={(e) => setApiWeightKg(Number(e.target.value) || 0.5)}
                  className="biz-input w-full px-3 py-2 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block biz-label mb-1">Shipping Route</label>
                <select
                  value={apiSameState ? 'same' : 'cross'}
                  onChange={(e) => setApiSameState(e.target.value === 'same')}
                  className="biz-input w-full px-3 py-2 rounded-lg"
                >
                  <option value="cross">Cross-State</option>
                  <option value="same">Same State</option>
                </select>
              </div>
              <div>
                <label className="block biz-label mb-1">Purchase Day</label>
                <select
                  value={apiWeekend ? 'weekend' : 'weekday'}
                  onChange={(e) => setApiWeekend(e.target.value === 'weekend')}
                  className="biz-input w-full px-3 py-2 rounded-lg"
                >
                  <option value="weekday">Weekday</option>
                  <option value="weekend">Weekend</option>
                </select>
              </div>
            </div>

            {apiError && (
              <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/30 text-xs text-rose-300">
                {apiError}
              </div>
            )}

            {apiResult && (
              <div className="p-4 rounded-xl biz-glass-banner grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div>
                  <div className="biz-label">Live API Risk Output</div>
                  <div className="font-display text-lg font-bold text-[#FF5533] tabular-nums mt-1">
                    {(apiResult.predictedProbabilityLate * 100).toFixed(1)}% Late · {apiResult.riskTier} Risk
                  </div>
                  <div className="font-mono text-[11px] text-[#9CA3AF] mt-0.5">
                    Expected Delivery: {apiResult.predictedDeliveryDays.toFixed(1)} days ({apiResult.modelName})
                  </div>
                </div>
                <div className="md:col-span-2">
                  <div className="biz-label mb-1">Top Local Attributions Returned by Backend</div>
                  <div className="flex flex-wrap gap-2">
                    {apiResult.contributions.slice(0, 4).map((c) => (
                      <span
                        key={c.featureKey}
                        className="px-2.5 py-1 rounded-md bg-white/[0.04] border border-white/[0.08] font-mono text-[11px] text-[#E5E7EB]"
                      >
                        {c.featureLabel}:{' '}
                        <strong className={c.contribution >= 0 ? 'text-[#FF5533]' : 'text-emerald-400'}>
                          {c.contribution >= 0 ? '+' : ''}
                          {c.contribution.toFixed(3)}
                        </strong>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
