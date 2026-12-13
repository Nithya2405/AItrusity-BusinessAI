export type RouteId =
  | 'overview'
  | 'datasets'
  | 'data-explorer'
  | 'kpi-analytics'
  | 'forecasting'
  | 'anomaly-detection'
  | 'delivery-intelligence'
  | 'explainable-ai'
  | 'recommendations'
  | 'model-evaluation'
  | 'settings';

export type OlistTableKey =
  | 'orders'
  | 'order_items'
  | 'customers'
  | 'products'
  | 'sellers'
  | 'order_payments'
  | 'order_reviews'
  | 'geolocation'
  | 'category_translation';

export interface OlistSchemaSpec {
  key: OlistTableKey;
  expectedFilename: string;
  label: string;
  description: string;
  requiredHeaders: string[];
  allKnownHeaders: string[];
  primaryKey?: string;
}

export interface CsvValidationIssue {
  type: 'missing_header' | 'duplicate_header' | 'malformed_row' | 'empty_file' | 'unrecognized_schema';
  message: string;
  rowNumber?: number;
}

export interface ImportedOlistFile {
  id: string;
  tableKey: OlistTableKey | null;
  fileName: string;
  fileSizeBytes: number;
  importedAt: string;
  rowCount: number;
  columnCount: number;
  headers: string[];
  validationStatus: 'Valid' | 'Warnings' | 'Invalid';
  issues: CsvValidationIssue[];
  previewRows: Record<string, string>[];
}

export interface StoredOlistTable {
  meta: ImportedOlistFile;
  rows: Record<string, string>[];
}

export interface MasterOrderRecord {
  order_id: string;
  customer_id: string;
  customer_unique_id: string;
  customer_state: string;
  customer_city: string;
  order_status: string;
  order_purchase_timestamp: string;
  order_purchase_date: string; // YYYY-MM-DD
  order_purchase_month: string; // YYYY-MM
  order_estimated_delivery_date: string;
  order_delivered_customer_date: string;
  order_delivered_carrier_date: string;
  item_count: number;
  item_revenue: number; // sum(price) — excluding freight
  freight_total: number; // sum(freight_value)
  gross_order_value: number; // item_revenue + freight_total
  payment_total: number; // sum(payment_value) from payments table if present
  payment_type: string;
  payment_installments: number;
  primary_category_pt: string;
  primary_category: string; // English translated if translation table loaded
  primary_seller_id: string;
  seller_state: string;
  seller_city: string;
  review_score: number | null;
  product_weight_g: number;
  product_volume_cm3: number;
  estimated_lead_days: number | null;
  actual_delivery_days: number | null;
  delivery_delay_days: number | null; // actual - estimated (positive = late)
  approval_to_carrier_days: number | null; // warehouse / seller processing & dispatch lag
  carrier_transit_days: number | null; // carrier pickup -> customer delivery lag
  operating_expense: number; // freight_total + estimated fulfillment handling cost
  resource_utilization_pct: number; // daily capacity utilization % relative to trailing baseline
  is_delivered: boolean;
  is_cancelled: boolean;
  is_late: boolean | null;
  same_state: boolean;
  purchase_dow: number; // 0..6
  purchase_hour: number; // 0..23
}

export interface ActivityEvent {
  id: string;
  timestamp: string;
  type: 'import' | 'validation' | 'forecast' | 'anomaly' | 'model' | 'recommendation' | 'settings';
  title: string;
  detail: string;
}

export interface ColumnProfile {
  name: string;
  inferredType: 'numeric' | 'date' | 'string' | 'boolean';
  nonNullCount: number;
  missingCount: number;
  missingPct: number;
  uniqueCount: number;
  sampleValues: string[];
  numericSummary?: {
    min: number;
    max: number;
    mean: number;
    median: number;
    stdDev: number;
  };
  dateRange?: {
    min: string;
    max: string;
  };
  warnings: string[];
}

export interface TableProfile {
  tableName: string;
  rowCount: number;
  columnCount: number;
  duplicateRowCount: number;
  columns: ColumnProfile[];
  qualityWarnings: string[];
}

export interface TimeSeriesPoint {
  period: string; // YYYY-MM-DD or YYYY-MM
  label: string;
  orders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  itemRevenue: number;
  freightTotal: number;
  operatingExpense: number;
  paymentTotal: number;
  avgDeliveryDays: number | null;
  lateRatePct: number | null;
  utilizationPct: number;
}

export interface CategoryBreakdownItem {
  category: string;
  orders: number;
  sharePct: number;
  itemRevenue: number;
  freightTotal: number;
  aov: number;
  avgReviewScore: number | null;
  lateRatePct: number | null;
}

export interface OverviewSummary {
  totalOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  unavailableOrOtherOrders: number;
  deliveredRatePct: number;
  cancelledRatePct: number;
  unavailableRatePct: number;
  totalItemRevenue: number;
  totalFreight: number;
  totalOperatingExpense: number;
  totalPaymentValue: number;
  aov: number;
  avgDeliveryDays: number | null;
  avgUtilizationPct: number;
  onTimeDeliveryPct: number | null;
  lateDeliveryPct: number | null;
  avgReviewScore: number | null;
  dateMin: string | null;
  dateMax: string | null;
  dailySeries: TimeSeriesPoint[];
  monthlySeries: TimeSeriesPoint[];
  topCategories: CategoryBreakdownItem[];
  periodDeltas: {
    ordersDeltaPct: number | null;
    deliveredDeltaPct: number | null;
    revenueDeltaPct: number | null;
    deliveryDaysDelta: number | null;
  };
  keyInsights: {
    id: string;
    tone: 'positive' | 'warning' | 'info';
    title: string;
    detail: string;
  }[];
}

export type ForecastMetricKey = 'orders' | 'itemRevenue' | 'lateRatePct';
export type ForecastModelKey = 'holt_winters' | 'seasonal_linear' | 'moving_average';

export interface ForecastPoint {
  period: string;
  label: string;
  actual: number | null;
  predicted: number | null;
  lower95: number | null;
  upper95: number | null;
  splitRole: 'train' | 'test' | 'future';
}

export interface ForecastResult {
  canRun: boolean;
  reasonIfUnavailable?: string;
  metric: ForecastMetricKey;
  metricLabel: string;
  modelKey: ForecastModelKey;
  modelLabel: string;
  granularity: 'daily' | 'weekly' | 'monthly';
  trainCount: number;
  testCount: number;
  horizonCount: number;
  trainRangeLabel: string;
  testRangeLabel: string;
  mae: number | null;
  rmse: number | null;
  mape: number | null;
  mapeNote: string;
  points: ForecastPoint[];
  projectedNextTotal: number | null;
}

export type AnomalyMetricKey = 'orders' | 'itemRevenue' | 'avgDeliveryDays' | 'cancellationRatePct';
export type AnomalyMethodKey = 'mad_zscore' | 'iqr' | 'isolation_forest';

export interface AnomalyObservation {
  date: string;
  label: string;
  metric: AnomalyMetricKey;
  metricLabel: string;
  observed: number;
  expectedBaseline: number;
  deviationPct: number;
  score: number;
  isAnomaly: boolean;
  severity: 'High' | 'Medium' | 'Low';
  explanation: string;
  topCategoriesOnDate: { category: string; count: number }[];
  topStatesOnDate: { state: string; count: number }[];
  sampleOrderIds: string[];
}

export interface AnomalyScanResult {
  canRun: boolean;
  reasonIfUnavailable?: string;
  metric: AnomalyMetricKey;
  metricLabel: string;
  method: AnomalyMethodKey;
  methodLabel: string;
  thresholdDescription: string;
  totalPoints: number;
  anomalyCount: number;
  observations: AnomalyObservation[];
  recentAnomalies: AnomalyObservation[];
}

export interface StateDeliveryMetric {
  state: string;
  deliveredOrders: number;
  lateOrders: number;
  lateRatePct: number;
  avgDeliveryDays: number;
  avgDelayDays: number;
}

export interface SellerDeliveryMetric {
  sellerId: string;
  sellerState: string;
  deliveredOrders: number;
  lateOrders: number;
  lateRatePct: number;
  avgDeliveryDays: number;
}

export interface DeliveryIntelligenceResult {
  canRun: boolean;
  reasonIfUnavailable?: string;
  deliveredWithDatesCount: number;
  onTimeCount: number;
  lateCount: number;
  onTimePct: number;
  latePct: number;
  avgDeliveryDays: number;
  medianDeliveryDays: number;
  avgDelayDays: number;
  monthlyTrends: {
    month: string;
    label: string;
    onTimeCount: number;
    lateCount: number;
    onTimePct: number;
  }[];
  delayHistogram: {
    bucketLabel: string;
    count: number;
    isLateBucket: boolean;
  }[];
  byState: StateDeliveryMetric[];
  topLateSellers: SellerDeliveryMetric[];
  leakageGuaranteeNote: string;
}

export interface FeatureContribution {
  featureKey: string;
  featureLabel: string;
  featureValueDisplay: string;
  contribution: number; // log-odds contribution (classification) or days (regression)
  direction: 'increases_risk' | 'reduces_risk';
}

export interface GlobalFeatureImportance {
  featureKey: string;
  featureLabel: string;
  importance: number; // normalized 0..1
  rawMagnitude: number;
}

export interface ConfusionMatrix {
  tn: number;
  fp: number;
  fn: number;
  tp: number;
}

export interface TrainedModelSummary {
  id: string;
  target: 'late_delivery' | 'delivery_days';
  algorithm: 'logistic_regression' | 'boosted_stumps' | 'random_forest' | 'ridge_regression';
  modelName: string;
  status: 'Evaluated' | 'Insufficient Data';
  reasonIfUnavailable?: string;
  trainedAt: string;
  trainSamples: number;
  testSamples: number;
  trainDateRange: string;
  testDateRange: string;
  featuresUsed: string[];
  excludedLeakageFields: string[];
  // Regression metrics
  mae: number | null;
  rmse: number | null;
  mape: number | null;
  mapeNote?: string;
  r2?: number | null;
  // Classification metrics
  accuracy: number | null;
  precision: number | null;
  recall: number | null;
  f1Score: number | null;
  positiveClassRateTest: number | null;
  confusionMatrix?: ConfusionMatrix;
  globalImportance: GlobalFeatureImportance[];
}

export interface OrderPredictionExplanation {
  orderId: string;
  target: 'late_delivery' | 'delivery_days';
  modelId: string;
  modelName: string;
  predictedProbabilityLate: number;
  predictedClassLate: boolean;
  predictedDeliveryDays: number;
  actualIsLate: boolean | null;
  actualDeliveryDays: number | null;
  baseValueLabel: string;
  contributions: FeatureContribution[];
  summaryText: string;
}

export interface BusinessRecommendation {
  id: string;
  category:
    | 'Delivery Optimization'
    | 'Seller Performance'
    | 'Product Category'
    | 'Customer Experience'
    | 'Order Cancellation'
    | 'Revenue Improvement';
  priority: 'High' | 'Medium' | 'Low';
  title: string;
  whyGenerated: string;
  supportingEvidence: string[];
  suggestedActions: string[];
  status: 'Open' | 'In Progress' | 'Resolved' | 'Dismissed';
}

export interface UserProfile {
  name: string;
  email: string;
  role: string;
  initials: string;
  signedIn: boolean;
}

export interface AdvancedChallengeFactor {
  key: string;
  label: string;
  pearsonR: number;
  causalLiftPctPoints: number;
  controlComparison: string;
  verdict: 'Causal Driver' | 'Confounded / Spurious' | 'Neutral Baseline';
  explanation: string;
}

export interface AdvancedChallengeReport {
  canRun: boolean;
  reasonIfUnavailable?: string;
  detected: boolean;
  windowStart: string | null;
  windowEnd: string | null;
  windowDaysCount: number;
  baselineDelayRatePct: number;
  surgeDelayRatePct: number;
  delayJumpPctPoints: number;
  baselineUtilizationPct: number;
  surgeUtilizationPct: number;
  utilizationStatus: 'Normal' | 'Elevated';
  warehouseLagBaselineDays: number;
  warehouseLagSurgeDays: number;
  carrierLagBaselineDays: number;
  carrierLagSurgeDays: number;
  summaryNarrative: string;
  factors: AdvancedChallengeFactor[];
  recommendedActions: {
    priority: 'High' | 'Medium';
    action: string;
    evidence: string;
  }[];
}

export interface WorkspaceSettings {
  userProfile: UserProfile;
  datasetPreferences: {
    currencyLabel: string;
    pageSize: number;
    autoRunModelsOnImport: boolean;
  };
  notificationPreferences: {
    lateDeliveryThresholdPct: number;
    anomalySensitivityZ: number;
    enableInAppAlerts: boolean;
    enableWeeklyDigest: boolean;
  };
  modelConfiguration: {
    chronologicalSplitRatio: number; // e.g. 0.8
    defaultForecastHorizonDays: number;
    defaultAnomalyMethod: AnomalyMethodKey;
  };
}
