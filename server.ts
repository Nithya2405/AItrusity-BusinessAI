import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import type {
  ActivityEvent,
  AdvancedChallengeReport,
  BusinessRecommendation,
  ForecastMetricKey,
  ForecastModelKey,
  ImportedOlistFile,
  TimeSeriesPoint,
  TrainedModelSummary,
  WorkspaceSettings,
} from './src/olist/types';
import {
  buildMasterOrders,
  computeOverviewSummary,
  investigateDelayUnderNormalUtilization,
  predictFromPlacementFeatures,
  runChronologicalForecast,
  trainDeliveryModels,
  type LivePredictionInput,
  type TrainedModelArtifacts,
} from './src/olist/analytics';
import { generateRealisticOperationalDataset } from './src/olist/generator';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '.businessai-data');
const STATE_FILE = path.join(DATA_DIR, 'workspace.json');
const MODEL_CACHE_FILE = path.join(DATA_DIR, 'model-cache.json');

interface PersistedModelCache {
  artifacts: TrainedModelArtifacts | null;
  dailySeries: TimeSeriesPoint[];
  advancedChallenge: AdvancedChallengeReport | null;
}

interface PersistedWorkspaceState {
  datasetMeta: ImportedOlistFile[];
  modelHistory: TrainedModelSummary[];
  recommendationStatuses: Record<string, BusinessRecommendation['status']>;
  activityLog: ActivityEvent[];
  settings: WorkspaceSettings;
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

function loadState(): PersistedWorkspaceState {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PersistedWorkspaceState>;
      return {
        datasetMeta: Array.isArray(parsed.datasetMeta) ? parsed.datasetMeta : [],
        modelHistory: Array.isArray(parsed.modelHistory) ? parsed.modelHistory : [],
        recommendationStatuses: parsed.recommendationStatuses ?? {},
        activityLog: Array.isArray(parsed.activityLog) ? parsed.activityLog : [],
        settings: {
          ...DEFAULT_SETTINGS,
          ...(parsed.settings ?? {}),
          userProfile: {
            ...DEFAULT_SETTINGS.userProfile,
            ...(parsed.settings?.userProfile ?? {}),
          },
          datasetPreferences: {
            ...DEFAULT_SETTINGS.datasetPreferences,
            ...(parsed.settings?.datasetPreferences ?? {}),
          },
          notificationPreferences: {
            ...DEFAULT_SETTINGS.notificationPreferences,
            ...(parsed.settings?.notificationPreferences ?? {}),
          },
          modelConfiguration: {
            ...DEFAULT_SETTINGS.modelConfiguration,
            ...(parsed.settings?.modelConfiguration ?? {}),
          },
        },
      };
    }
  } catch (err) {
    console.warn('[BusinessAI] Could not parse saved workspace state; initializing fresh.', err);
  }
  return {
    datasetMeta: [],
    modelHistory: [],
    recommendationStatuses: {},
    activityLog: [],
    settings: structuredClone(DEFAULT_SETTINGS),
  };
}

function saveState(state: PersistedWorkspaceState): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf-8');
}

function loadModelCache(): PersistedModelCache {
  try {
    if (fs.existsSync(MODEL_CACHE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(MODEL_CACHE_FILE, 'utf-8')) as Partial<PersistedModelCache>;
      return {
        artifacts: parsed.artifacts ?? null,
        dailySeries: Array.isArray(parsed.dailySeries) ? parsed.dailySeries : [],
        advancedChallenge: parsed.advancedChallenge ?? null,
      };
    }
  } catch (err) {
    console.warn('[BusinessAI] Could not parse model cache; initializing empty.', err);
  }
  return { artifacts: null, dailySeries: [], advancedChallenge: null };
}

function saveModelCache(cache: PersistedModelCache): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(MODEL_CACHE_FILE, JSON.stringify(cache), 'utf-8');
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '5mb' }));

  let state = loadState();
  let modelCache = loadModelCache();

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      datasetFiles: state.datasetMeta.length,
      modelRuns: state.modelHistory.length,
      predictionModelReady: modelCache.artifacts?.logisticModel.summary.status === 'Evaluated',
      version: '1.0.0',
    });
  });

  app.get('/api/workspace', (_req, res) => {
    res.json(state);
  });

  app.put('/api/datasets/meta', (req, res) => {
    const body = req.body as { datasetMeta?: ImportedOlistFile[] } | undefined;
    if (!body || !Array.isArray(body.datasetMeta)) {
      res.status(400).json({ error: 'datasetMeta array is required.' });
      return;
    }
    state.datasetMeta = body.datasetMeta;
    saveState(state);
    res.json({ ok: true, count: state.datasetMeta.length });
  });

  app.post('/api/model-runs', (req, res) => {
    const body = req.body as { runs?: TrainedModelSummary[] } | undefined;
    if (!body || !Array.isArray(body.runs)) {
      res.status(400).json({ error: 'runs array is required.' });
      return;
    }
    state.modelHistory = [...body.runs, ...state.modelHistory].slice(0, 40);
    saveState(state);
    res.json({ ok: true, modelHistory: state.modelHistory });
  });

  app.post('/api/models/sync', (req, res) => {
    const body = req.body as Partial<PersistedModelCache> | undefined;
    if (!body || !body.artifacts || !body.artifacts.logisticModel) {
      res.status(400).json({ error: 'Valid trained model artifacts are required.' });
      return;
    }
    modelCache = {
      artifacts: {
        ...body.artifacts,
        samplePool: [], // keep server cache lightweight
      },
      dailySeries: Array.isArray(body.dailySeries) ? body.dailySeries : modelCache.dailySeries,
      advancedChallenge: body.advancedChallenge ?? modelCache.advancedChallenge,
    };
    saveModelCache(modelCache);
    res.json({
      ok: true,
      logisticStatus: modelCache.artifacts?.logisticModel.summary.status ?? 'Insufficient Data',
      dailyPoints: modelCache.dailySeries.length,
    });
  });

  app.post('/api/predict', (req, res) => {
    const body = req.body as (Partial<LivePredictionInput> & { useBenchmarkFallback?: boolean }) | undefined;
    if (!body) {
      res.status(400).json({ error: 'JSON request body is required.' });
      return;
    }

    const estLead = Number(body.estimatedLeadDays);
    const itemRevenue = Number(body.itemRevenue);
    const freightTotal = Number(body.freightTotal);
    const itemCount = Number(body.itemCount ?? 1);
    const weightKg = Number(body.weightKg ?? 1);
    const installments = Number(body.installments ?? 1);

    if (
      !Number.isFinite(estLead) ||
      estLead <= 0 ||
      !Number.isFinite(itemRevenue) ||
      itemRevenue <= 0 ||
      !Number.isFinite(freightTotal) ||
      freightTotal < 0
    ) {
      res.status(400).json({
        error: 'Valid numeric features required: estimatedLeadDays > 0, itemRevenue > 0, freightTotal >= 0.',
      });
      return;
    }

    let artifacts = modelCache.artifacts;
    if ((!artifacts || artifacts.logisticModel.summary.status !== 'Evaluated') && body.useBenchmarkFallback) {
      const tables = generateRealisticOperationalDataset(10500);
      const rawMap: Record<string, Record<string, string>[]> = {};
      for (const tbl of tables) {
        if (tbl.meta.tableKey) rawMap[tbl.meta.tableKey] = tbl.rows;
      }
      const orders = buildMasterOrders(rawMap);
      const overview = computeOverviewSummary(orders);
      const trained = trainDeliveryModels(orders, state.settings.modelConfiguration.chronologicalSplitRatio);
      artifacts = { ...trained, samplePool: [] };
      modelCache = {
        artifacts,
        dailySeries: overview.dailySeries,
        advancedChallenge: investigateDelayUnderNormalUtilization(orders, overview.dailySeries),
      };
      saveModelCache(modelCache);
    }

    if (!artifacts || artifacts.logisticModel.summary.status !== 'Evaluated') {
      res.status(409).json({
        error:
          'No evaluated model loaded in workspace yet. Import an Olist dataset or load the 10,500-record dataset first (or pass useBenchmarkFallback: true).',
      });
      return;
    }

    const input: LivePredictionInput = {
      orderId: body.orderId,
      estimatedLeadDays: estLead,
      itemRevenue,
      freightTotal,
      sameState: Boolean(body.sameState),
      itemCount: Number.isFinite(itemCount) && itemCount >= 1 ? itemCount : 1,
      weightKg: Number.isFinite(weightKg) && weightKg >= 0 ? weightKg : 1,
      isWeekend: Boolean(body.isWeekend),
      installments: Number.isFinite(installments) && installments >= 1 ? installments : 1,
      algorithm: body.algorithm ?? 'logistic_regression',
      target: body.target ?? 'late_delivery',
    };

    const prediction = predictFromPlacementFeatures(input, artifacts);
    res.json({
      ok: true,
      prediction,
      evaluatedOnSamples: artifacts.logisticModel.summary.testSamples,
      trainedAt: artifacts.logisticModel.summary.trainedAt,
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/forecast', (req, res) => {
    const body = req.body as {
      metric?: ForecastMetricKey;
      modelKey?: ForecastModelKey;
      horizonDays?: number;
      trainRatio?: number;
      dailySeries?: TimeSeriesPoint[];
    } | undefined;

    const series = Array.isArray(body?.dailySeries) ? body.dailySeries : modelCache.dailySeries;
    if (series.length === 0) {
      res.status(409).json({ error: 'No chronological daily series synced yet. Load an Olist dataset first.' });
      return;
    }

    const result = runChronologicalForecast({
      dailySeries: series,
      metric: body?.metric ?? 'orders',
      modelKey: body?.modelKey ?? 'holt_winters',
      horizonDays: Math.max(7, Math.min(90, Number(body?.horizonDays ?? 30))),
      trainRatio: Number(body?.trainRatio ?? state.settings.modelConfiguration.chronologicalSplitRatio),
    });

    res.json({ ok: true, forecast: result });
  });

  app.post('/api/anomalies/investigate', (_req, res) => {
    if (!modelCache.advancedChallenge) {
      res.status(409).json({
        error: 'No operational diagnostics synced yet. Load an Olist dataset first.',
      });
      return;
    }
    res.json({ ok: true, report: modelCache.advancedChallenge });
  });

  app.put('/api/recommendations/:id/status', (req, res) => {
    const recId = req.params.id;
    const status = req.body?.status as BusinessRecommendation['status'] | undefined;
    if (!status || !['Open', 'In Progress', 'Resolved', 'Dismissed'].includes(status)) {
      res.status(400).json({ error: 'Valid recommendation status is required.' });
      return;
    }
    state.recommendationStatuses[recId] = status;
    saveState(state);
    res.json({ ok: true, recommendationStatuses: state.recommendationStatuses });
  });

  app.post('/api/activity', (req, res) => {
    const ev = req.body as ActivityEvent | undefined;
    if (!ev || !ev.title) {
      res.status(400).json({ error: 'Activity event title is required.' });
      return;
    }
    state.activityLog = [ev, ...state.activityLog].slice(0, 50);
    saveState(state);
    res.json({ ok: true, activityLog: state.activityLog });
  });

  app.put('/api/settings', (req, res) => {
    const next = req.body as WorkspaceSettings | undefined;
    if (!next || !next.userProfile) {
      res.status(400).json({ error: 'Valid settings payload is required.' });
      return;
    }
    state.settings = next;
    saveState(state);
    res.json({ ok: true, settings: state.settings });
  });

  app.post('/api/workspace/reset', (_req, res) => {
    state = {
      datasetMeta: [],
      modelHistory: [],
      recommendationStatuses: {},
      activityLog: [],
      settings: state.settings,
    };
    modelCache = { artifacts: null, dailySeries: [], advancedChallenge: null };
    saveState(state);
    if (fs.existsSync(MODEL_CACHE_FILE)) {
      try {
        fs.unlinkSync(MODEL_CACHE_FILE);
      } catch {
        // ignore
      }
    }
    res.json({ ok: true, state });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Production build not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[BusinessAI] Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start BusinessAI server:', err);
  process.exit(1);
});
