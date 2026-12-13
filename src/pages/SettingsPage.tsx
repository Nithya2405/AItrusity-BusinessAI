import React, { useState } from 'react';
import { Bell, CheckCircle2, Cpu, Database, Info, Save, Trash2, User } from 'lucide-react';
import { OLIST_DATASET_SOURCE } from '../olist/schema';
import type { AnomalyMethodKey, WorkspaceSettings } from '../olist/types';
import { ModalDialog } from '../components/UiPrimitives';

interface SettingsPageProps {
  settings: WorkspaceSettings;
  onSaveSettings: (next: WorkspaceSettings) => Promise<void>;
  onResetWorkspace: () => Promise<void>;
}

export function SettingsPage({ settings, onSaveSettings, onResetWorkspace }: SettingsPageProps) {
  const [draft, setDraft] = useState<WorkspaceSettings>(settings);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const parts = draft.userProfile.name.trim().split(/\s+/).filter(Boolean);
    const initials =
      parts.length >= 2
        ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
        : (parts[0]?.slice(0, 2) ?? 'JD').toUpperCase();

    const updated: WorkspaceSettings = {
      ...draft,
      userProfile: {
        ...draft.userProfile,
        initials,
      },
    };
    await onSaveSettings(updated);
    setDraft(updated);
    setSavedMsg('Workspace settings saved.');
    setTimeout(() => setSavedMsg(null), 3000);
  };

  return (
    <div className="space-y-5 animate-view-fade max-w-5xl">
      <div>
        <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F3F4F6]">Settings</h1>
        <p className="text-xs sm:text-sm text-[#9CA3AF] mt-0.5">
          Configure analyst profile, Olist dataset defaults, anomaly thresholds, and model evaluation parameters
        </p>
      </div>

      {savedMsg && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-500/12 border border-emerald-500/30 text-emerald-300 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{savedMsg}</span>
        </div>
      )}

      <form onSubmit={(e) => void handleSave(e)} className="space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Profile Settings */}
          <div
            className="biz-card animate-card-stagger p-5 space-y-3"
            style={{ '--stagger': 0 } as React.CSSProperties}
          >
            <div className="flex items-center gap-2 mb-1">
              <User className="w-4 h-4 text-[#FF5533]" />
              <h2 className="font-display text-base font-bold text-[#F3F4F6]">Profile Settings</h2>
            </div>

            <div>
              <label className="block biz-label mb-1">Full Name</label>
              <input
                type="text"
                required
                value={draft.userProfile.name}
                onChange={(e) =>
                  setDraft({ ...draft, userProfile: { ...draft.userProfile, name: e.target.value } })
                }
                className="biz-input w-full px-3 py-2 rounded-lg text-xs"
              />
            </div>

            <div>
              <label className="block biz-label mb-1">Workspace Email</label>
              <input
                type="email"
                required
                value={draft.userProfile.email}
                onChange={(e) =>
                  setDraft({ ...draft, userProfile: { ...draft.userProfile, email: e.target.value } })
                }
                className="biz-input w-full px-3 py-2 rounded-lg text-xs"
              />
            </div>

            <div>
              <label className="block biz-label mb-1">Role</label>
              <input
                type="text"
                value={draft.userProfile.role}
                onChange={(e) =>
                  setDraft({ ...draft, userProfile: { ...draft.userProfile, role: e.target.value } })
                }
                className="biz-input w-full px-3 py-2 rounded-lg text-xs"
              />
            </div>
          </div>

          {/* Dataset Preferences */}
          <div
            className="biz-card animate-card-stagger p-5 space-y-3"
            style={{ '--stagger': 1 } as React.CSSProperties}
          >
            <div className="flex items-center gap-2 mb-1">
              <Database className="w-4 h-4 text-[#FF5533]" />
              <h2 className="font-display text-base font-bold text-[#F3F4F6]">Dataset Preferences</h2>
            </div>

            <div>
              <label className="block biz-label mb-1">Display Currency</label>
              <input
                type="text"
                value={draft.datasetPreferences.currencyLabel}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    datasetPreferences: { ...draft.datasetPreferences, currencyLabel: e.target.value },
                  })
                }
                className="biz-input w-full px-3 py-2 rounded-lg text-xs"
              />
            </div>

            <div>
              <label className="block biz-label mb-1">Data Explorer Page Size</label>
              <select
                value={draft.datasetPreferences.pageSize}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    datasetPreferences: { ...draft.datasetPreferences, pageSize: Number(e.target.value) },
                  })
                }
                className="biz-input w-full px-3 py-2 rounded-lg text-xs"
              >
                <option value={10}>10 rows per page</option>
                <option value={15}>15 rows per page</option>
                <option value={25}>25 rows per page</option>
                <option value={50}>50 rows per page</option>
              </select>
            </div>

            <label className="flex items-center gap-2.5 text-xs text-[#D1D5DB] pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.datasetPreferences.autoRunModelsOnImport}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    datasetPreferences: {
                      ...draft.datasetPreferences,
                      autoRunModelsOnImport: e.target.checked,
                    },
                  })
                }
                className="rounded border-white/20 bg-[#121316] accent-[#FF5533]"
              />
              <span>Automatically retrain delivery models after CSV import</span>
            </label>
          </div>

          {/* Notification Settings */}
          <div
            className="biz-card animate-card-stagger p-5 space-y-3"
            style={{ '--stagger': 2 } as React.CSSProperties}
          >
            <div className="flex items-center gap-2 mb-1">
              <Bell className="w-4 h-4 text-[#FF5533]" />
              <h2 className="font-display text-base font-bold text-[#F3F4F6]">Notification Settings</h2>
            </div>

            <div>
              <label className="block biz-label mb-1">
                Late Delivery Alert Threshold (%)
              </label>
              <input
                type="number"
                step="0.5"
                min="1"
                max="50"
                value={draft.notificationPreferences.lateDeliveryThresholdPct}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    notificationPreferences: {
                      ...draft.notificationPreferences,
                      lateDeliveryThresholdPct: Number(e.target.value),
                    },
                  })
                }
                className="biz-input w-full px-3 py-2 rounded-lg text-xs font-mono"
              />
            </div>

            <div>
              <label className="block biz-label mb-1">
                Anomaly Z-Score Threshold
              </label>
              <input
                type="number"
                step="0.2"
                min="1.5"
                max="6"
                value={draft.notificationPreferences.anomalySensitivityZ}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    notificationPreferences: {
                      ...draft.notificationPreferences,
                      anomalySensitivityZ: Number(e.target.value),
                    },
                  })
                }
                className="biz-input w-full px-3 py-2 rounded-lg text-xs font-mono"
              />
            </div>

            <label className="flex items-center gap-2.5 text-xs text-[#D1D5DB] pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.notificationPreferences.enableInAppAlerts}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    notificationPreferences: {
                      ...draft.notificationPreferences,
                      enableInAppAlerts: e.target.checked,
                    },
                  })
                }
                className="rounded border-white/20 bg-[#121316] accent-[#FF5533]"
              />
              <span>Enable topbar alert notifications for anomalies &amp; SLA breaches</span>
            </label>
          </div>

          {/* Model Configuration */}
          <div
            className="biz-card animate-card-stagger p-5 space-y-3"
            style={{ '--stagger': 3 } as React.CSSProperties}
          >
            <div className="flex items-center gap-2 mb-1">
              <Cpu className="w-4 h-4 text-violet-400" />
              <h2 className="font-display text-base font-bold text-[#F3F4F6]">Model Configuration</h2>
            </div>

            <div>
              <label className="block biz-label mb-1">
                Chronological Train / Test Split
              </label>
              <select
                value={draft.modelConfiguration.chronologicalSplitRatio}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    modelConfiguration: {
                      ...draft.modelConfiguration,
                      chronologicalSplitRatio: Number(e.target.value),
                    },
                  })
                }
                className="biz-input w-full px-3 py-2 rounded-lg text-xs"
              >
                <option value={0.7}>70% Train / 30% Test (Chronological)</option>
                <option value={0.8}>80% Train / 20% Test (Chronological)</option>
                <option value={0.85}>85% Train / 15% Test (Chronological)</option>
              </select>
            </div>

            <div>
              <label className="block biz-label mb-1">
                Default Forecast Horizon
              </label>
              <select
                value={draft.modelConfiguration.defaultForecastHorizonDays}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    modelConfiguration: {
                      ...draft.modelConfiguration,
                      defaultForecastHorizonDays: Number(e.target.value),
                    },
                  })
                }
                className="biz-input w-full px-3 py-2 rounded-lg text-xs"
              >
                <option value={14}>14 Days</option>
                <option value={30}>30 Days</option>
                <option value={60}>60 Days</option>
                <option value={90}>90 Days</option>
              </select>
            </div>

            <div>
              <label className="block biz-label mb-1">
                Default Anomaly Detection Method
              </label>
              <select
                value={draft.modelConfiguration.defaultAnomalyMethod}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    modelConfiguration: {
                      ...draft.modelConfiguration,
                      defaultAnomalyMethod: e.target.value as AnomalyMethodKey,
                    },
                  })
                }
                className="biz-input w-full px-3 py-2 rounded-lg text-xs"
              >
                <option value="mad_zscore">Modified Z-Score (MAD)</option>
                <option value="iqr">Tukey IQR Fence</option>
                <option value="isolation_forest">Isolation Forest</option>
              </select>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setConfirmResetOpen(true)}
            className="biz-press inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-rose-500/35 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 text-xs font-semibold min-h-[40px]"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Imported Olist Data</span>
          </button>

          <button
            type="submit"
            className="biz-btn-primary inline-flex items-center gap-1.5 px-5 py-2 rounded-md text-xs min-h-[40px]"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Preferences</span>
          </button>
        </div>
      </form>

      {/* About BusinessAI */}
      <div className="rounded-xl p-5 biz-glass-banner text-xs text-[#9CA3AF] space-y-1.5">
        <div className="flex items-center gap-2 font-display text-sm font-bold text-[#F3F4F6]">
          <Info className="w-4 h-4 text-[#FF5533]" />
          <span>About BusinessAI (v1.0.0)</span>
        </div>
        <p>
          BusinessAI — Predictive AI &amp; Anomaly Detection System for Business Operations. Built strictly on open-source client/server execution with persistent browser IndexedDB + local workspace storage.
        </p>
        <p>
          Required Dataset Attribution: <strong className="text-[#E5E7EB]">{OLIST_DATASET_SOURCE.name}</strong> ({OLIST_DATASET_SOURCE.identifier}) · License <strong className="text-[#E5E7EB]">{OLIST_DATASET_SOURCE.license}</strong> · {OLIST_DATASET_SOURCE.historicalSpan}.
        </p>
      </div>

      <ModalDialog
        open={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        title="Clear All Imported Olist Data?"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4 text-xs text-[#9CA3AF]">
          <p>
            This removes all imported Olist CSV tables, cached model evaluation runs, and activity logs from this workspace. Your saved preferences will remain intact.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmResetOpen(false)}
              className="biz-btn-secondary px-4 py-2 rounded-lg font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                setConfirmResetOpen(false);
                await onResetWorkspace();
              }}
              className="px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-500"
            >
              Clear Dataset &amp; History
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
