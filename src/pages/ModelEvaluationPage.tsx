import React, { useState } from 'react';
import { CheckCircle2, Download, LineChart, RefreshCw, ShieldCheck } from 'lucide-react';
import { buildModelComparisonMarkdownReport, type TrainedModelArtifacts } from '../olist/analytics';
import type { RouteId, TrainedModelSummary } from '../olist/types';
import { EmptyDatasetState } from '../components/UiPrimitives';

interface ModelEvaluationPageProps {
  hasOrders: boolean;
  modelArtifacts: TrainedModelArtifacts;
  modelHistory: TrainedModelSummary[];
  onRetrainModels: () => Promise<void>;
  onNavigate: (route: RouteId) => void;
}

export function ModelEvaluationPage({
  hasOrders,
  modelArtifacts,
  modelHistory,
  onRetrainModels,
  onNavigate,
}: ModelEvaluationPageProps) {
  const models: TrainedModelSummary[] = [
    modelArtifacts.logisticModel.summary,
    modelArtifacts.boostedStumpsModel.summary,
    modelArtifacts.randomForestModel.summary,
    modelArtifacts.ridgeModel.summary,
  ];
  const classifiers: TrainedModelSummary[] = [
    modelArtifacts.logisticModel.summary,
    modelArtifacts.boostedStumpsModel.summary,
    modelArtifacts.randomForestModel.summary,
  ];

  const [selectedModelId, setSelectedModelId] = useState<string>(models[0].id);
  const [retraining, setRetraining] = useState(false);

  const handleDownloadComparisonReport = () => {
    const md = buildModelComparisonMarkdownReport(modelArtifacts);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'BusinessAI_Model_Comparison_Report.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!hasOrders) {
    return (
      <div className="space-y-4 animate-view-fade">
        <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F3F4F6]">Model Evaluation</h1>
        <EmptyDatasetState onGoToDatasets={() => onNavigate('datasets')} />
      </div>
    );
  }

  const activeModel = models.find((m) => m.id === selectedModelId) ?? models[0];

  return (
    <div className="space-y-5 animate-view-fade">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F3F4F6]">Model Evaluation</h1>
          <p className="text-xs sm:text-sm text-[#9CA3AF] mt-0.5">
            Compare 3 chronological late-delivery classifiers + Ridge duration regression with zero data leakage
          </p>
        </div>

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap sm:items-center gap-2 w-full sm:w-auto">
          <select
            aria-label="Select evaluated model"
            value={activeModel.id}
            onChange={(e) => setSelectedModelId(e.target.value)}
            className="biz-input w-full sm:w-auto px-3 py-2 rounded-lg text-xs font-medium min-h-[40px]"
          >
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.modelName}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleDownloadComparisonReport}
            className="biz-btn-secondary biz-press inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold min-h-[40px]"
          >
            <Download className="w-3.5 h-3.5 text-[#FF5533]" />
            <span>Export Report (.md)</span>
          </button>

          <button
            type="button"
            disabled={retraining}
            onClick={async () => {
              setRetraining(true);
              try {
                await onRetrainModels();
              } finally {
                setRetraining(false);
              }
            }}
            className="biz-btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md text-xs min-h-[40px]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${retraining ? 'animate-spin' : ''}`} />
            <span>{retraining ? 'Training...' : 'Retrain & Record Run'}</span>
          </button>
        </div>
      </div>

      {/* 3-Model Late-Delivery KPI Comparison Strip */}
      <div className="biz-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-[#F3F4F6]">
            Head-to-Head KPI Model Comparison (Target: Late Delivery SLA Breach)
          </h2>
          <span className="text-[11px] font-mono text-[#9CA3AF]">3 comparable classifiers · same chronological test split</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {classifiers.map((clf) => {
            const isSelected = clf.id === activeModel.id;
            return (
              <button
                key={clf.id}
                type="button"
                onClick={() => setSelectedModelId(clf.id)}
                className={`text-left p-4 rounded-xl border transition-all ${
                  isSelected
                    ? 'bg-[#FF5533]/10 border-[#FF5533]/50'
                    : 'biz-glass-subtle hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="font-semibold text-xs text-[#F3F4F6] truncate">{clf.modelName}</span>
                  <span className="font-mono text-[10px] text-emerald-400 shrink-0">{clf.status}</span>
                </div>
                {clf.status === 'Evaluated' ? (
                  <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                    <div>
                      <div className="text-[10px] text-[#9CA3AF]">F1</div>
                      <div className="font-bold text-[#FF5533]">{((clf.f1Score ?? 0) * 100).toFixed(1)}%</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#9CA3AF]">Accuracy</div>
                      <div className="font-bold text-[#F3F4F6]">{((clf.accuracy ?? 0) * 100).toFixed(1)}%</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#9CA3AF]">Brier MAE</div>
                      <div className="font-bold text-[#F3F4F6]">{clf.mae !== null ? clf.mae.toFixed(3) : '—'}</div>
                    </div>
                  </div>
                ) : (
                  <div className="text-[11px] text-amber-300">Insufficient chronological data</div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Model Performance & Confusion Matrix Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div
          className="biz-card animate-card-stagger p-5 lg:col-span-6 space-y-4"
          style={{ '--stagger': 0 } as React.CSSProperties}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-[#F3F4F6]">Model Metrics — {activeModel.modelName}</h2>
            <span
              className={`text-xs font-mono font-semibold ${
                activeModel.status === 'Evaluated' ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {activeModel.status}
            </span>
          </div>

          {activeModel.status !== 'Evaluated' ? (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
              {activeModel.reasonIfUnavailable}
            </div>
          ) : (
            <>
              <dl className="divide-y divide-white/[0.06] text-xs">
                <div className="py-2.5 flex justify-between">
                  <dt className="text-[#9CA3AF]">MAE (Test Set)</dt>
                  <dd className="font-mono font-bold text-[#F3F4F6] tabular-nums">
                    {activeModel.mae !== null ? activeModel.mae.toFixed(4) : 'N/A'}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="text-[#9CA3AF]">RMSE (Test Set)</dt>
                  <dd className="font-mono font-bold text-[#F3F4F6] tabular-nums">
                    {activeModel.rmse !== null ? activeModel.rmse.toFixed(4) : 'N/A'}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="text-[#9CA3AF]">MAPE</dt>
                  <dd className="font-mono font-bold text-[#F3F4F6] tabular-nums">
                    {activeModel.mape !== null ? `${activeModel.mape.toFixed(1)}%` : 'N/A'}
                  </dd>
                </div>
                {activeModel.target === 'late_delivery' ? (
                  <>
                    <div className="py-2.5 flex justify-between">
                      <dt className="text-[#9CA3AF]">Accuracy / Precision</dt>
                      <dd className="font-mono font-bold text-[#F3F4F6] tabular-nums">
                        {((activeModel.accuracy ?? 0) * 100).toFixed(1)}% · {((activeModel.precision ?? 0) * 100).toFixed(1)}%
                      </dd>
                    </div>
                    <div className="py-2.5 flex justify-between">
                      <dt className="text-[#9CA3AF]">Recall / F1-Score</dt>
                      <dd className="font-mono font-bold text-[#FF5533] tabular-nums">
                        {((activeModel.recall ?? 0) * 100).toFixed(1)}% · {((activeModel.f1Score ?? 0) * 100).toFixed(1)}%
                      </dd>
                    </div>
                  </>
                ) : (
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-[#9CA3AF]">R² Score (Test Set)</dt>
                    <dd className="font-mono font-bold text-[#FF5533] tabular-nums">
                      {activeModel.r2 !== null && activeModel.r2 !== undefined ? activeModel.r2.toFixed(3) : 'N/A'}
                    </dd>
                  </div>
                )}
              </dl>

              <div className="p-3 rounded-xl biz-glass-subtle border-emerald-500/30 text-xs text-emerald-300 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                <div>
                  <div className="font-semibold">
                    Trained on {activeModel.trainSamples.toLocaleString()} orders ({activeModel.trainDateRange}), evaluated on {activeModel.testSamples.toLocaleString()} future orders ({activeModel.testDateRange}).
                  </div>
                  <div className="text-[11px] text-emerald-200/80 mt-0.5">{activeModel.mapeNote}</div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Confusion Matrix OR Regression Diagnostics */}
        <div
          className="biz-card animate-card-stagger p-5 lg:col-span-6 space-y-4"
          style={{ '--stagger': 1 } as React.CSSProperties}
        >
          <h2 className="font-display text-base font-bold text-[#F3F4F6]">
            {activeModel.confusionMatrix ? 'Confusion Matrix (Test Split)' : 'Leakage & Feature Guardrails'}
          </h2>

          {activeModel.confusionMatrix ? (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2 text-xs items-center text-center max-w-md mx-auto pt-2">
                <div />
                <div className="biz-label">Pred: On-Time</div>
                <div className="biz-label">Pred: Late</div>

                <div className="biz-label text-right pr-1 sm:pr-2">Actual: On-Time</div>
                <div className="p-3.5 sm:p-5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-[#F3F4F6] font-mono text-base sm:text-lg font-bold tabular-nums transition-transform duration-150 hover:scale-[1.02]">
                  {activeModel.confusionMatrix.tn.toLocaleString()}
                  <div className="text-[10px] font-sans font-normal text-emerald-300 mt-0.5">True Negative</div>
                </div>
                <div className="p-3.5 sm:p-5 rounded-xl biz-glass-subtle text-[#E5E7EB] font-mono text-base sm:text-lg font-bold tabular-nums transition-transform duration-150 hover:scale-[1.02]">
                  {activeModel.confusionMatrix.fp.toLocaleString()}
                  <div className="text-[10px] font-sans font-normal text-[#9CA3AF] mt-0.5">False Positive</div>
                </div>

                <div className="biz-label text-right pr-1 sm:pr-2">Actual: Late</div>
                <div className="p-3.5 sm:p-5 rounded-xl biz-glass-subtle text-[#E5E7EB] font-mono text-base sm:text-lg font-bold tabular-nums transition-transform duration-150 hover:scale-[1.02]">
                  {activeModel.confusionMatrix.fn.toLocaleString()}
                  <div className="text-[10px] font-sans font-normal text-[#9CA3AF] mt-0.5">False Negative</div>
                </div>
                <div className="p-3.5 sm:p-5 rounded-xl bg-[#FF5533]/18 border border-[#FF5533]/40 text-[#F3F4F6] font-mono text-base sm:text-lg font-bold tabular-nums transition-transform duration-150 hover:scale-[1.02]">
                  {activeModel.confusionMatrix.tp.toLocaleString()}
                  <div className="text-[10px] font-sans font-normal text-[#FF8A70] mt-0.5">True Positive</div>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl biz-glass-subtle text-xs text-[#D1D5DB] space-y-2">
              <p>
                Ridge Regression predicts continuous delivery duration (days) using only purchase-time attributes.
              </p>
              <p className="font-mono text-[11px] text-[#9CA3AF]">
                Features ({activeModel.featuresUsed.length}): {activeModel.featuresUsed.join(', ')}
              </p>
            </div>
          )}

          <div className="p-3 rounded-xl biz-glass-subtle text-[11px] text-[#9CA3AF] flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-[#FF5533] shrink-0 mt-0.5" />
            <span>
              Excluded post-purchase fields (zero data leakage):{' '}
              <code className="font-mono text-[#E5E7EB]">{activeModel.excludedLeakageFields.join(', ')}</code>
            </span>
          </div>
        </div>
      </div>

      {/* Model Comparison & Recorded Run History */}
      <div className="biz-card p-5">
        <div className="flex items-center gap-2 mb-3">
          <LineChart className="w-4 h-4 text-[#FF5533]" />
          <h2 className="font-display text-base font-bold text-[#F3F4F6]">Model Comparison &amp; Run History</h2>
        </div>

        {/* Mobile Stacked Cards */}
        <div className="sm:hidden space-y-2.5">
          {(modelHistory.length > 0 ? modelHistory : models).slice(0, 15).map((run, idx) => (
            <div
              key={`mob-run-${run.id}-${run.trainedAt}-${idx}`}
              className="p-3.5 rounded-xl biz-glass-subtle text-xs space-y-1.5 animate-card-stagger"
              style={{ '--stagger': Math.min(idx, 6) } as React.CSSProperties}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#F3F4F6] truncate">{run.modelName}</span>
                <span className="text-emerald-400 font-mono font-semibold text-[11px] shrink-0">{run.status}</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono tabular-nums text-[#9CA3AF]">
                <div>Split: {run.trainSamples.toLocaleString()} / {run.testSamples.toLocaleString()}</div>
                <div className="text-right font-semibold text-[#FF5533]">
                  {run.f1Score !== null
                    ? `F1 ${(run.f1Score * 100).toFixed(1)}%`
                    : run.r2 !== undefined && run.r2 !== null
                      ? `R² ${run.r2.toFixed(3)}`
                      : 'N/A'}
                </div>
                <div>MAE: {run.mae !== null ? run.mae.toFixed(3) : 'N/A'}</div>
                <div className="text-right">RMSE: {run.rmse !== null ? run.rmse.toFixed(3) : 'N/A'}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] biz-label">
                <th className="py-2 pr-3">Model</th>
                <th className="py-2 px-3">Run Timestamp</th>
                <th className="py-2 px-3 text-right">Train / Test</th>
                <th className="py-2 px-3 text-right">MAE</th>
                <th className="py-2 px-3 text-right">RMSE</th>
                <th className="py-2 px-3 text-right">F1 / R²</th>
                <th className="py-2 pl-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {(modelHistory.length > 0 ? modelHistory : models).slice(0, 15).map((run, idx) => (
                <tr key={`${run.id}-${run.trainedAt}-${idx}`} className="hover:bg-white/[0.03] transition-colors">
                  <td className="py-2.5 pr-3 font-semibold text-[#F3F4F6]">{run.modelName}</td>
                  <td className="py-2.5 px-3 font-mono text-[#9CA3AF] whitespace-nowrap">
                    {new Date(run.trainedAt).toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#E5E7EB]">
                    {run.trainSamples.toLocaleString()} / {run.testSamples.toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#E5E7EB]">
                    {run.mae !== null ? run.mae.toFixed(3) : 'N/A'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#E5E7EB]">
                    {run.rmse !== null ? run.rmse.toFixed(3) : 'N/A'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#FF5533]">
                    {run.f1Score !== null
                      ? `F1 ${(run.f1Score * 100).toFixed(1)}%`
                      : run.r2 !== undefined && run.r2 !== null
                        ? `R² ${run.r2.toFixed(3)}`
                        : 'N/A'}
                  </td>
                  <td className="py-2.5 pl-3 text-right text-emerald-400 font-mono font-semibold">{run.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
