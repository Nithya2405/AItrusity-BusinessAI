import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  buildMasterOrders,
  computeDeliveryIntelligence,
  computeOverviewSummary,
  generateBusinessRecommendations,
  investigateDelayUnderNormalUtilization,
  runAnomalyScan,
  runChronologicalForecast,
  trainDeliveryModels,
} from './olist/analytics';
import { generateRealisticOperationalDataset } from './olist/generator';
import {
  clearAllOlistTablesFromIndexedDb,
  deleteOlistTableFromIndexedDb,
  loadAllOlistTablesFromIndexedDb,
  saveOlistTableToIndexedDb,
} from './olist/storage';
import type {
  ActivityEvent,
  BusinessRecommendation,
  ImportedOlistFile,
  OlistTableKey,
  RouteId,
  StoredOlistTable,
  TrainedModelSummary,
  WorkspaceSettings,
} from './olist/types';
import { Layout, NAV_ITEMS } from './components/Layout';
import { ModalDialog } from './components/UiPrimitives';
import { OverviewPage } from './pages/OverviewPage';
import { DatasetsPage } from './pages/DatasetsPage';
import { DataExplorerPage } from './pages/DataExplorerPage';
import { KpiAnalyticsPage } from './pages/KpiAnalyticsPage';
import { ForecastingPage } from './pages/ForecastingPage';
import { AnomalyDetectionPage } from './pages/AnomalyDetectionPage';
import { DeliveryIntelligencePage } from './pages/DeliveryIntelligencePage';
import { ExplainableAiPage } from './pages/ExplainableAiPage';
import { RecommendationsPage } from './pages/RecommendationsPage';
import { ModelEvaluationPage } from './pages/ModelEvaluationPage';
import { SettingsPage } from './pages/SettingsPage';

const VALID_ROUTES = new Set<RouteId>(NAV_ITEMS.map((n) => n.id));

function readRouteFromUrl(): RouteId {
  const pathSeg = window.location.pathname.replace(/^\/+|\/+$/g, '') as RouteId;
  if (VALID_ROUTES.has(pathSeg)) return pathSeg;
  const hashSeg = window.location.hash.replace(/^#\/?/, '') as RouteId;
  if (VALID_ROUTES.has(hashSeg)) return hashSeg;
  return 'overview';
}

const DEFAULT_SETTINGS: WorkspaceSettings = {
  userProfile: {
    name: 'John Doe',
    email: 'analyst@businessai.local',
    role: 'Operations Analyst',
    initials: 'JD',
    signedIn: true,
  },
  datasetPreferences: {
    currencyLabel: 'R$ (BRL)',
    pageSize: 15,
    autoRunModelsOnImport: true,
  },
  notificationPreferences: {
    lateDeliveryThresholdPct: 8.0,
    anomalySensitivityZ: 3.0,
    enableInAppAlerts: true,
    enableWeeklyDigest: false,
  },
  modelConfiguration: {
    chronologicalSplitRatio: 0.8,
    defaultForecastHorizonDays: 30,
    defaultAnomalyMethod: 'mad_zscore',
  },
};

export default function App() {
  const [activeRoute, setActiveRoute] = useState<RouteId>(() => readRouteFromUrl());
  const [tablesMap, setTablesMap] = useState<Partial<Record<OlistTableKey, StoredOlistTable>>>({});
  const [importedFilesMeta, setImportedFilesMeta] = useState<ImportedOlistFile[]>([]);
  const [modelHistory, setModelHistory] = useState<TrainedModelSummary[]>([]);
  const [recStatuses, setRecStatuses] = useState<Record<string, BusinessRecommendation['status']>>({});
  const [activityLog, setActivityLog] = useState<ActivityEvent[]>([]);
  const [settings, setSettings] = useState<WorkspaceSettings>(DEFAULT_SETTINGS);
  const [bootLoaded, setBootLoaded] = useState(false);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authName, setAuthName] = useState('John Doe');
  const [authEmail, setAuthEmail] = useState('analyst@businessai.local');
  const [authRole, setAuthRole] = useState('Operations Analyst');

  // Sync browser back/forward navigation
  useEffect(() => {
    const onPopState = () => setActiveRoute(readRouteFromUrl());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((route: RouteId) => {
    setActiveRoute(route);
    const targetPath = `/${route}`;
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Load persisted IndexedDB Olist tables + backend workspace state on boot
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [storedTables, workspaceResp] = await Promise.all([
          loadAllOlistTablesFromIndexedDb(),
          fetch('/api/workspace').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        ]);

        if (cancelled) return;

        const nextMap: Partial<Record<OlistTableKey, StoredOlistTable>> = {};
        const metas: ImportedOlistFile[] = [];
        for (const t of storedTables) {
          if (t.meta.tableKey && t.meta.validationStatus !== 'Invalid') {
            nextMap[t.meta.tableKey] = t;
          }
          metas.push(t.meta);
        }

        // Merge server-side invalid/meta history if any file had errors
        if (workspaceResp && Array.isArray(workspaceResp.datasetMeta)) {
          const seenIds = new Set(metas.map((m) => m.id));
          for (const sm of workspaceResp.datasetMeta as ImportedOlistFile[]) {
            if (!seenIds.has(sm.id) && sm.validationStatus === 'Invalid') {
              metas.push(sm);
            }
          }
        }

        setTablesMap(nextMap);
        setImportedFilesMeta(metas);

        if (workspaceResp) {
          if (Array.isArray(workspaceResp.modelHistory)) setModelHistory(workspaceResp.modelHistory);
          if (workspaceResp.recommendationStatuses) setRecStatuses(workspaceResp.recommendationStatuses);
          if (Array.isArray(workspaceResp.activityLog)) setActivityLog(workspaceResp.activityLog);
          if (workspaceResp.settings) {
            setSettings(workspaceResp.settings);
            setAuthName(workspaceResp.settings.userProfile.name);
            setAuthEmail(workspaceResp.settings.userProfile.email);
            setAuthRole(workspaceResp.settings.userProfile.role);
          }
        }
      } finally {
        if (!cancelled) setBootLoaded(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const appendActivity = useCallback(async (title: string, detail: string, type: ActivityEvent['type'] = 'model') => {
    const ev: ActivityEvent = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      type,
      title,
      detail,
    };
    setActivityLog((prev) => [ev, ...prev].slice(0, 50));
    try {
      await fetch('/api/activity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ev),
      });
    } catch {
      // non-fatal
    }
  }, []);

  // Derive analytical datasets purely from imported Olist tables
  const rawTablesOnly = useMemo(() => {
    const out: Partial<Record<OlistTableKey, Record<string, string>[]>> = {};
    for (const [k, v] of Object.entries(tablesMap)) {
      if (v) out[k as OlistTableKey] = v.rows;
    }
    return out;
  }, [tablesMap]);

  const masterOrders = useMemo(() => buildMasterOrders(rawTablesOnly), [rawTablesOnly]);
  const overview = useMemo(() => computeOverviewSummary(masterOrders), [masterOrders]);
  const deliveryIntelligence = useMemo(() => computeDeliveryIntelligence(masterOrders), [masterOrders]);

  const anomalySnapshot = useMemo(
    () =>
      runAnomalyScan({
        records: masterOrders,
        dailySeries: overview.dailySeries,
        metric: 'orders',
        method: settings.modelConfiguration.defaultAnomalyMethod,
        zThreshold: settings.notificationPreferences.anomalySensitivityZ,
      }),
    [
      masterOrders,
      overview.dailySeries,
      settings.modelConfiguration.defaultAnomalyMethod,
      settings.notificationPreferences.anomalySensitivityZ,
    ]
  );

  const modelArtifacts = useMemo(
    () => trainDeliveryModels(masterOrders, settings.modelConfiguration.chronologicalSplitRatio),
    [masterOrders, settings.modelConfiguration.chronologicalSplitRatio]
  );

  const advancedChallenge = useMemo(
    () => investigateDelayUnderNormalUtilization(masterOrders, overview.dailySeries),
    [masterOrders, overview.dailySeries]
  );

  const forecastSnapshot = useMemo(
    () =>
      runChronologicalForecast({
        dailySeries: overview.dailySeries,
        metric: 'orders',
        modelKey: 'holt_winters',
        horizonDays: settings.modelConfiguration.defaultForecastHorizonDays,
        trainRatio: settings.modelConfiguration.chronologicalSplitRatio,
      }),
    [
      overview.dailySeries,
      settings.modelConfiguration.defaultForecastHorizonDays,
      settings.modelConfiguration.chronologicalSplitRatio,
    ]
  );

  // Sync compact trained models & daily series to Express inference backend when evaluated
  useEffect(() => {
    if (!bootLoaded || modelArtifacts.logisticModel.summary.status !== 'Evaluated') return;
    const syncPayload = {
      artifacts: {
        ...modelArtifacts,
        samplePool: [],
      },
      dailySeries: overview.dailySeries,
      advancedChallenge,
    };
    fetch('/api/models/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(syncPayload),
    }).catch(() => {
      // non-fatal when offline
    });
  }, [bootLoaded, modelArtifacts, overview.dailySeries, advancedChallenge]);

  const recommendations = useMemo(
    () =>
      generateBusinessRecommendations({
        records: masterOrders,
        overview,
        delivery: deliveryIntelligence,
        anomalies: anomalySnapshot,
        modelArtifacts,
        forecast: forecastSnapshot,
        advancedChallenge,
        existingStatuses: recStatuses,
      }),
    [
      masterOrders,
      overview,
      deliveryIntelligence,
      anomalySnapshot,
      modelArtifacts,
      forecastSnapshot,
      advancedChallenge,
      recStatuses,
    ]
  );

  const recordModelRuns = useCallback(async (runs: TrainedModelSummary[]) => {
    const evaluated = runs.filter((r) => r.status === 'Evaluated');
    if (evaluated.length === 0) return;
    setModelHistory((prev) => [...evaluated, ...prev].slice(0, 40));
    try {
      await fetch('/api/model-runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ runs: evaluated }),
      });
    } catch {
      // ignore network error
    }
  }, []);

  const handleImportTables = useCallback(
    async (parsedTables: StoredOlistTable[]) => {
      const nextMap = { ...tablesMap };
      const metaById = new Map(importedFilesMeta.map((m) => [m.id, m]));

      for (const tbl of parsedTables) {
        metaById.set(tbl.meta.id, tbl.meta);
        if (tbl.meta.tableKey && tbl.meta.validationStatus !== 'Invalid') {
          nextMap[tbl.meta.tableKey] = tbl;
          await saveOlistTableToIndexedDb(tbl);
        }
      }

      const nextMetas = [...metaById.values()];
      setTablesMap(nextMap);
      setImportedFilesMeta(nextMetas);

      try {
        await fetch('/api/datasets/meta', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ datasetMeta: nextMetas }),
        });
      } catch {
        // ignore
      }

      const validCount = parsedTables.filter((t) => t.meta.validationStatus !== 'Invalid').length;
      await appendActivity(
        `Imported ${parsedTables.length} CSV file(s)`,
        `${validCount} valid table(s) persisted to workspace`,
        'import'
      );

      if (settings.datasetPreferences.autoRunModelsOnImport) {
        const raw: Partial<Record<OlistTableKey, Record<string, string>[]>> = {};
        for (const [k, v] of Object.entries(nextMap)) {
          if (v) raw[k as OlistTableKey] = v.rows;
        }
        const nextOrders = buildMasterOrders(raw);
        if (nextOrders.length >= 40) {
          const trained = trainDeliveryModels(
            nextOrders,
            settings.modelConfiguration.chronologicalSplitRatio
          );
          await recordModelRuns([
            trained.logisticModel.summary,
            trained.boostedStumpsModel.summary,
            trained.randomForestModel.summary,
            trained.ridgeModel.summary,
          ]);
        }
      }
    },
    [
      tablesMap,
      importedFilesMeta,
      appendActivity,
      settings.datasetPreferences.autoRunModelsOnImport,
      settings.modelConfiguration.chronologicalSplitRatio,
      recordModelRuns,
    ]
  );

  const handleLoadBenchmarkDataset = useCallback(async () => {
    const tables = generateRealisticOperationalDataset(10500);
    await handleImportTables(tables);
    await appendActivity(
      'Loaded 10,500-record operational dataset',
      '180 chronological days with seasonality, volume spikes & normal-utilization delay surge',
      'import'
    );
  }, [handleImportTables, appendActivity]);

  const handleDeleteFile = useCallback(
    async (fileId: string) => {
      const target = importedFilesMeta.find((m) => m.id === fileId);
      const nextMetas = importedFilesMeta.filter((m) => m.id !== fileId);
      const nextMap = { ...tablesMap };

      if (target?.tableKey && nextMap[target.tableKey]?.meta.id === fileId) {
        delete nextMap[target.tableKey];
        await deleteOlistTableFromIndexedDb(target.tableKey);
      }

      setTablesMap(nextMap);
      setImportedFilesMeta(nextMetas);
      try {
        await fetch('/api/datasets/meta', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ datasetMeta: nextMetas }),
        });
      } catch {
        // ignore
      }
      if (target) {
        await appendActivity(`Removed ${target.fileName}`, 'Dataset file deleted from workspace', 'import');
      }
    },
    [importedFilesMeta, tablesMap, appendActivity]
  );

  const handleUpdateRecStatus = useCallback(
    async (recId: string, status: BusinessRecommendation['status']) => {
      setRecStatuses((prev) => ({ ...prev, [recId]: status }));
      try {
        await fetch(`/api/recommendations/${encodeURIComponent(recId)}/status`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status }),
        });
      } catch {
        // ignore
      }
      await appendActivity(`Recommendation marked ${status}`, recId, 'recommendation');
    },
    [appendActivity]
  );

  const handleSaveSettings = useCallback(
    async (next: WorkspaceSettings) => {
      setSettings(next);
      setAuthName(next.userProfile.name);
      setAuthEmail(next.userProfile.email);
      setAuthRole(next.userProfile.role);
      try {
        await fetch('/api/settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(next),
        });
      } catch {
        // ignore
      }
      await appendActivity('Settings updated', 'Preferences saved cleanly', 'settings');
    },
    [appendActivity]
  );

  const handleResetWorkspace = useCallback(async () => {
    await clearAllOlistTablesFromIndexedDb();
    setTablesMap({});
    setImportedFilesMeta([]);
    setModelHistory([]);
    setRecStatuses({});
    setActivityLog([]);
    try {
      await fetch('/api/workspace/reset', { method: 'POST' });
    } catch {
      // ignore
    }
  }, []);

  const topbarAlerts = useMemo(() => {
    if (!settings.notificationPreferences.enableInAppAlerts || masterOrders.length === 0) return [];
    const list: { id: string; title: string; detail: string; route: RouteId; tone: 'warning' | 'info' }[] = [];

    if (
      deliveryIntelligence.canRun &&
      deliveryIntelligence.latePct >= settings.notificationPreferences.lateDeliveryThresholdPct
    ) {
      list.push({
        id: 'alert-late-sla',
        title: `Late delivery rate at ${deliveryIntelligence.latePct.toFixed(1)}%`,
        detail: `Exceeds configured threshold (${settings.notificationPreferences.lateDeliveryThresholdPct.toFixed(1)}%).`,
        route: 'delivery-intelligence',
        tone: 'warning',
      });
    }

    if (anomalySnapshot.canRun && anomalySnapshot.anomalyCount > 0) {
      const latest = anomalySnapshot.recentAnomalies[0];
      list.push({
        id: 'alert-anom',
        title: `${anomalySnapshot.anomalyCount} order volume anomaly date(s)`,
        detail: `Latest on ${latest.date}: ${latest.deviationPct >= 0 ? '+' : ''}${latest.deviationPct.toFixed(1)}% vs baseline.`,
        route: 'anomaly-detection',
        tone: 'warning',
      });
    }

    if (recommendations.some((r) => r.priority === 'High' && r.status === 'Open')) {
      list.push({
        id: 'alert-rec',
        title: 'High-priority recommendation ready',
        detail: recommendations.find((r) => r.priority === 'High')?.title ?? 'Inspect operational recommendations.',
        route: 'recommendations',
        tone: 'info',
      });
    }

    return list;
  }, [
    settings.notificationPreferences.enableInAppAlerts,
    settings.notificationPreferences.lateDeliveryThresholdPct,
    masterOrders.length,
    deliveryIntelligence,
    anomalySnapshot,
    recommendations,
  ]);

  const dateSpanLabel =
    overview.dateMin && overview.dateMax
      ? `${overview.dateMin.slice(0, 4)}–${overview.dateMax.slice(0, 4)}`
      : null;

  const lastImportTimestamp = useMemo(() => {
    if (importedFilesMeta.length === 0) return null;
    return [...importedFilesMeta].sort((a, b) => b.importedAt.localeCompare(a.importedAt))[0].importedAt;
  }, [importedFilesMeta]);

  return (
    <Layout
      activeRoute={activeRoute}
      onNavigate={navigate}
      importedFiles={importedFilesMeta}
      totalOrdersCount={masterOrders.length}
      dateSpanLabel={dateSpanLabel}
      lastUpdatedAt={lastImportTimestamp}
      alerts={topbarAlerts}
      activityLog={activityLog}
      userProfile={settings.userProfile}
      onOpenAuthModal={() => setAuthModalOpen(true)}
      onSignOut={() =>
        void handleSaveSettings({
          ...settings,
          userProfile: { ...settings.userProfile, signedIn: false },
        })
      }
    >
      {!bootLoaded ? (
        <div className="biz-card p-10 text-center text-sm text-[#9CA3AF]">
          Restoring workspace metadata &amp; persisted Olist tables...
        </div>
      ) : (
        <>
          {activeRoute === 'overview' && (
            <OverviewPage
              userName={settings.userProfile.signedIn ? settings.userProfile.name : 'Analyst'}
              hasOrders={masterOrders.length > 0}
              overview={overview}
              loadedTablesCount={Object.keys(tablesMap).length}
              activityLog={activityLog}
              onNavigate={navigate}
              onLoadBenchmarkDataset={() => void handleLoadBenchmarkDataset()}
            />
          )}

          {activeRoute === 'datasets' && (
            <DatasetsPage
              tables={tablesMap}
              importedFiles={importedFilesMeta}
              totalOrdersCount={masterOrders.length}
              dateSpanLabel={dateSpanLabel}
              totalOperatingExpense={overview.totalOperatingExpense}
              avgUtilizationPct={overview.avgUtilizationPct}
              onImportTables={handleImportTables}
              onLoadBenchmarkDataset={handleLoadBenchmarkDataset}
              onDeleteFile={handleDeleteFile}
            />
          )}

          {activeRoute === 'data-explorer' && (
            <DataExplorerPage
              tables={tablesMap}
              masterOrders={masterOrders}
              defaultPageSize={settings.datasetPreferences.pageSize}
              onNavigate={navigate}
            />
          )}

          {activeRoute === 'kpi-analytics' && (
            <KpiAnalyticsPage masterOrders={masterOrders} onNavigate={navigate} />
          )}

          {activeRoute === 'forecasting' && (
            <ForecastingPage
              hasOrders={masterOrders.length > 0}
              overview={overview}
              defaultHorizonDays={settings.modelConfiguration.defaultForecastHorizonDays}
              splitRatio={settings.modelConfiguration.chronologicalSplitRatio}
              onLogActivity={(t, d) => void appendActivity(t, d, 'forecast')}
              onNavigate={navigate}
            />
          )}

          {activeRoute === 'anomaly-detection' && (
            <AnomalyDetectionPage
              masterOrders={masterOrders}
              overview={overview}
              advancedChallenge={advancedChallenge}
              defaultMethod={settings.modelConfiguration.defaultAnomalyMethod}
              zThreshold={settings.notificationPreferences.anomalySensitivityZ}
              onLogActivity={(t, d) => void appendActivity(t, d, 'anomaly')}
              onNavigate={navigate}
            />
          )}

          {activeRoute === 'delivery-intelligence' && (
            <DeliveryIntelligencePage
              masterOrders={masterOrders}
              onLogActivity={(t, d) => void appendActivity(t, d, 'model')}
              onNavigate={navigate}
            />
          )}

          {activeRoute === 'explainable-ai' && (
            <ExplainableAiPage
              masterOrders={masterOrders}
              modelArtifacts={modelArtifacts}
              onLogActivity={(t, d) => void appendActivity(t, d, 'model')}
              onNavigate={navigate}
            />
          )}

          {activeRoute === 'recommendations' && (
            <RecommendationsPage
              hasOrders={masterOrders.length > 0}
              recommendations={recommendations}
              onUpdateStatus={handleUpdateRecStatus}
              onNavigate={navigate}
            />
          )}

          {activeRoute === 'model-evaluation' && (
            <ModelEvaluationPage
              hasOrders={masterOrders.length > 0}
              modelArtifacts={modelArtifacts}
              modelHistory={modelHistory}
              onRetrainModels={async () => {
                await recordModelRuns([
                  modelArtifacts.logisticModel.summary,
                  modelArtifacts.boostedStumpsModel.summary,
                  modelArtifacts.randomForestModel.summary,
                  modelArtifacts.ridgeModel.summary,
                ]);
                await appendActivity('Models retrained & evaluated', 'Recorded chronological test metrics', 'model');
              }}
              onNavigate={navigate}
            />
          )}

          {activeRoute === 'settings' && (
            <SettingsPage
              settings={settings}
              onSaveSettings={handleSaveSettings}
              onResetWorkspace={handleResetWorkspace}
            />
          )}
        </>
      )}

      {/* User Authentication / Profile Switcher Modal */}
      <ModalDialog
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        title="Workspace Analyst Profile"
        subtitle="Sign in or update your local BusinessAI workspace identity"
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const parts = authName.trim().split(/\s+/).filter(Boolean);
            const initials =
              parts.length >= 2
                ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
                : (parts[0]?.slice(0, 2) ?? 'JD').toUpperCase();
            await handleSaveSettings({
              ...settings,
              userProfile: {
                name: authName.trim() || 'John Doe',
                email: authEmail.trim() || 'analyst@businessai.local',
                role: authRole.trim() || 'Operations Analyst',
                initials,
                signedIn: true,
              },
            });
            setAuthModalOpen(false);
          }}
          className="space-y-3 text-xs"
        >
          <div>
            <label className="block biz-label mb-1">Full Name</label>
            <input
              type="text"
              required
              value={authName}
              onChange={(e) => setAuthName(e.target.value)}
              className="biz-input w-full px-3 py-2 rounded-lg text-xs"
            />
          </div>
          <div>
            <label className="block biz-label mb-1">Email</label>
            <input
              type="email"
              required
              value={authEmail}
              onChange={(e) => setAuthEmail(e.target.value)}
              className="biz-input w-full px-3 py-2 rounded-lg text-xs"
            />
          </div>
          <div>
            <label className="block biz-label mb-1">Role</label>
            <input
              type="text"
              value={authRole}
              onChange={(e) => setAuthRole(e.target.value)}
              className="biz-input w-full px-3 py-2 rounded-lg text-xs"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAuthModalOpen(false)}
              className="biz-btn-secondary px-4 py-2 rounded-lg text-xs font-semibold"
            >
              Cancel
            </button>
            <button type="submit" className="biz-btn-primary px-4 py-2 rounded-lg text-xs">
              Save &amp; Sign In
            </button>
          </div>
        </form>
      </ModalDialog>
    </Layout>
  );
}
