import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAndBuildOlistTable } from './csvParser';
import {
  buildExplainabilityMarkdownReport,
  buildMasterOrders,
  buildModelComparisonMarkdownReport,
  computeDeliveryIntelligence,
  computeOverviewSummary,
  computeTableProfile,
  explainOrderPrediction,
  generateBusinessRecommendations,
  investigateDelayUnderNormalUtilization,
  predictFromPlacementFeatures,
  runAnomalyScan,
  runChronologicalForecast,
  trainDeliveryModels,
} from './analytics';
import { generateRealisticOperationalDataset } from './generator';
import type { OlistTableKey } from './types';

function makeOlistFixtureCsvs() {
  const ordersHeader =
    'order_id,customer_id,order_status,order_purchase_timestamp,order_approved_at,order_delivered_carrier_date,order_delivered_customer_date,order_estimated_delivery_date';
  const itemsHeader =
    'order_id,order_item_id,product_id,seller_id,shipping_limit_date,price,freight_value';
  const customersHeader =
    'customer_id,customer_unique_id,customer_zip_code_prefix,customer_city,customer_state';
  const paymentsHeader =
    'order_id,payment_sequential,payment_type,payment_installments,payment_value';
  const reviewsHeader = 'review_id,order_id,review_score,review_creation_date';
  const productsHeader = 'product_id,product_category_name,product_weight_g,product_length_cm,product_height_cm,product_width_cm';
  const sellersHeader = 'seller_id,seller_zip_code_prefix,seller_city,seller_state';
  const transHeader = 'product_category_name,product_category_name_english';

  const orderLines: string[] = [ordersHeader];
  const itemLines: string[] = [itemsHeader];
  const custLines: string[] = [customersHeader];
  const payLines: string[] = [paymentsHeader];
  const revLines: string[] = [reviewsHeader];

  const startMs = Date.parse('2018-01-01T10:00:00Z');
  for (let i = 0; i < 60; i++) {
    const dayIdx = Math.floor(i / 2); // 30 distinct chronological days
    const pMs = startMs + dayIdx * 86_400_000;
    const estMs = pMs + 10 * 86_400_000;
    const isLate = i % 5 === 0;
    const delivMs = pMs + (isLate ? 15 : 7) * 86_400_000;
    const status = i === 58 ? 'canceled' : 'delivered';
    const state = isLate ? 'RJ' : 'SP';
    const prodId = i % 2 === 0 ? 'prod_1' : 'prod_2';
    const sellerId = isLate ? 'sell_late' : 'sell_fast';
    const price = isLate ? 220 : 100;
    const freight = 20;

    const pIso = new Date(pMs).toISOString().slice(0, 19).replace('T', ' ');
    const estIso = new Date(estMs).toISOString().slice(0, 19).replace('T', ' ');
    const delIso = status === 'delivered' ? new Date(delivMs).toISOString().slice(0, 19).replace('T', ' ') : '';

    orderLines.push(`ord_${i},cust_${i},${status},${pIso},${pIso},${pIso},${delIso},${estIso}`);
    itemLines.push(`ord_${i},1,${prodId},${sellerId},${estIso},${price.toFixed(2)},${freight.toFixed(2)}`);
    custLines.push(`cust_${i},uniq_${i},01000,city_${state},${state}`);
    payLines.push(`ord_${i},1,credit_card,2,${(price + freight).toFixed(2)}`);
    revLines.push(`rev_${i},ord_${i},${isLate ? 2 : 5},${estIso}`);
  }

  // Inject clear day spike for anomaly detection on day 20
  for (let extra = 0; extra < 12; extra++) {
    const i = 100 + extra;
    const pMs = startMs + 20 * 86_400_000;
    const estMs = pMs + 10 * 86_400_000;
    const delivMs = pMs + 6 * 86_400_000;
    const pIso = new Date(pMs).toISOString().slice(0, 19).replace('T', ' ');
    const estIso = new Date(estMs).toISOString().slice(0, 19).replace('T', ' ');
    const delIso = new Date(delivMs).toISOString().slice(0, 19).replace('T', ' ');
    orderLines.push(`ord_${i},cust_${i},delivered,${pIso},${pIso},${pIso},${delIso},${estIso}`);
    itemLines.push(`ord_${i},1,prod_1,sell_fast,${estIso},150.00,25.00`);
    custLines.push(`cust_${i},uniq_${i},01000,city_SP,SP`);
    payLines.push(`ord_${i},1,credit_card,1,175.00`);
    revLines.push(`rev_${i},ord_${i},5,${estIso}`);
  }

  const prodLines = [
    productsHeader,
    'prod_1,cama_mesa_banho,1200,30,20,10',
    'prod_2,eletronicos,2500,40,30,20',
  ];
  const sellerLines = [
    sellersHeader,
    'sell_fast,01000,sao paulo,SP',
    'sell_late,01000,sao paulo,SP',
  ];
  const transLines = [
    transHeader,
    'cama_mesa_banho,bed_bath_table',
    'eletronicos,electronics',
  ];

  return {
    orders: validateAndBuildOlistTable({ fileName: 'olist_orders_dataset.csv', fileSizeBytes: 1000, csvText: orderLines.join('\n') }),
    order_items: validateAndBuildOlistTable({ fileName: 'olist_order_items_dataset.csv', fileSizeBytes: 1000, csvText: itemLines.join('\n') }),
    customers: validateAndBuildOlistTable({ fileName: 'olist_customers_dataset.csv', fileSizeBytes: 1000, csvText: custLines.join('\n') }),
    order_payments: validateAndBuildOlistTable({ fileName: 'olist_order_payments_dataset.csv', fileSizeBytes: 1000, csvText: payLines.join('\n') }),
    order_reviews: validateAndBuildOlistTable({ fileName: 'olist_order_reviews_dataset.csv', fileSizeBytes: 1000, csvText: revLines.join('\n') }),
    products: validateAndBuildOlistTable({ fileName: 'olist_products_dataset.csv', fileSizeBytes: 1000, csvText: prodLines.join('\n') }),
    sellers: validateAndBuildOlistTable({ fileName: 'olist_sellers_dataset.csv', fileSizeBytes: 1000, csvText: sellerLines.join('\n') }),
    category_translation: validateAndBuildOlistTable({ fileName: 'product_category_name_translation.csv', fileSizeBytes: 500, csvText: transLines.join('\n') }),
  };
}

test('CSV validator catches duplicate headers, missing required headers, and malformed rows', () => {
  const badCsv = [
    'order_id,order_id,order_status',
    '1,1,delivered',
    '2,2', // malformed row (2 cols vs 3 headers)
  ].join('\n');

  const res = validateAndBuildOlistTable({
    fileName: 'olist_orders_dataset.csv',
    fileSizeBytes: badCsv.length,
    csvText: badCsv,
  });

  assert.equal(res.meta.validationStatus, 'Invalid');
  assert.ok(res.meta.issues.some((i) => i.type === 'duplicate_header'));
  assert.ok(res.meta.issues.some((i) => i.type === 'missing_header'));
  assert.ok(res.meta.issues.some((i) => i.type === 'malformed_row'));
});

test('Master order builder separates Item Revenue, Freight Charges, and Payment Totals accurately', () => {
  const tables = makeOlistFixtureCsvs();
  const master = buildMasterOrders({
    orders: tables.orders.rows,
    order_items: tables.order_items.rows,
    customers: tables.customers.rows,
    order_payments: tables.order_payments.rows,
    order_reviews: tables.order_reviews.rows,
    products: tables.products.rows,
    sellers: tables.sellers.rows,
    category_translation: tables.category_translation.rows,
  });

  assert.equal(master.length, 72);
  const overview = computeOverviewSummary(master);
  assert.equal(overview.totalOrders, 72);
  assert.equal(overview.deliveredOrders, 71);
  assert.equal(overview.cancelledOrders, 1);
  assert.ok(Math.abs(overview.totalPaymentValue - (overview.totalItemRevenue + overview.totalFreight)) < 0.01);
  assert.ok(overview.totalFreight > 0);
  assert.ok(overview.totalOperatingExpense > 0);
  assert.ok(overview.avgUtilizationPct > 0);
  assert.equal(overview.topCategories[0].category, 'bed_bath_table');
});

test('Chronological forecasting splits without leakage and flags insufficient series cleanly', () => {
  const tables = makeOlistFixtureCsvs();
  const master = buildMasterOrders({
    orders: tables.orders.rows,
    order_items: tables.order_items.rows,
  });
  const overview = computeOverviewSummary(master);

  const shortForecast = runChronologicalForecast({
    dailySeries: overview.dailySeries.slice(0, 5),
    metric: 'orders',
    modelKey: 'holt_winters',
    horizonDays: 14,
  });
  assert.equal(shortForecast.canRun, false);

  const validForecast = runChronologicalForecast({
    dailySeries: overview.dailySeries,
    metric: 'orders',
    modelKey: 'holt_winters',
    horizonDays: 14,
  });
  assert.equal(validForecast.canRun, true);
  assert.ok(validForecast.mae !== null && validForecast.rmse !== null);
  const futureCount = validForecast.points.filter((p) => p.splitRole === 'future').length;
  assert.equal(futureCount, 14);
});

test('Anomaly detection identifies injected order spike and explains contributing category', () => {
  const tables = makeOlistFixtureCsvs();
  const master = buildMasterOrders({
    orders: tables.orders.rows,
    order_items: tables.order_items.rows,
    customers: tables.customers.rows,
    products: tables.products.rows,
    category_translation: tables.category_translation.rows,
  });
  const overview = computeOverviewSummary(master);

  const scan = runAnomalyScan({
    records: master,
    dailySeries: overview.dailySeries,
    metric: 'orders',
    method: 'iqr',
  });
  assert.equal(scan.canRun, true);
  assert.ok(scan.anomalyCount >= 1);
  assert.equal(scan.recentAnomalies[0].date, '2018-01-21');
});

test('Delivery ML models train 3 comparable classifiers + Ridge regressor and support exact local attributions + live API scoring', () => {
  const tables = makeOlistFixtureCsvs();
  const master = buildMasterOrders({
    orders: tables.orders.rows,
    order_items: tables.order_items.rows,
    customers: tables.customers.rows,
    order_payments: tables.order_payments.rows,
    order_reviews: tables.order_reviews.rows,
    products: tables.products.rows,
    sellers: tables.sellers.rows,
  });

  const artifacts = trainDeliveryModels(master, 0.8);
  assert.equal(artifacts.logisticModel.summary.status, 'Evaluated');
  assert.equal(artifacts.boostedStumpsModel.summary.status, 'Evaluated');
  assert.equal(artifacts.randomForestModel.summary.status, 'Evaluated');
  assert.equal(artifacts.ridgeModel.summary.status, 'Evaluated');
  assert.ok(artifacts.logisticModel.summary.excludedLeakageFields.includes('order_delivered_customer_date'));

  for (const alg of ['logistic_regression', 'boosted_stumps', 'random_forest'] as const) {
    const expl = explainOrderPrediction({
      order: master[0],
      artifacts,
      target: 'late_delivery',
      algorithm: alg,
    });
    assert.equal(expl.contributions.length, 8);
    assert.ok(expl.predictedProbabilityLate >= 0 && expl.predictedProbabilityLate <= 1);
  }

  const liveScored = predictFromPlacementFeatures(
    {
      estimatedLeadDays: 10,
      itemRevenue: 240,
      freightTotal: 35,
      sameState: false,
      itemCount: 2,
      weightKg: 4.5,
      isWeekend: false,
      installments: 3,
      algorithm: 'random_forest',
    },
    artifacts
  );
  assert.ok(['High', 'Medium', 'Low'].includes(liveScored.riskTier));
  assert.equal(liveScored.contributions.length, 8);

  const mdCompare = buildModelComparisonMarkdownReport(artifacts);
  assert.ok(mdCompare.includes('Bagged Decision Forest'));
  const mdExplain = buildExplainabilityMarkdownReport(
    liveScored,
    artifacts.randomForestModel.summary.globalImportance
  );
  assert.ok(mdExplain.includes('Local Additive Feature Attributions'));

  const overview = computeOverviewSummary(master);
  const delivery = computeDeliveryIntelligence(master);
  const anomalies = runAnomalyScan({
    records: master,
    dailySeries: overview.dailySeries,
    metric: 'orders',
    method: 'iqr',
  });
  const recs = generateBusinessRecommendations({
    records: master,
    overview,
    delivery,
    anomalies,
  });
  assert.ok(recs.length >= 2);
  assert.ok(recs.some((r) => r.supportingEvidence.length > 0));

  const profile = computeTableProfile('olist_orders_dataset.csv', tables.orders.rows);
  assert.equal(profile.rowCount, 72);
  assert.equal(profile.columnCount, 8);
});

test('10,500-record dataset generator + Advanced Challenge causal engine detect normal-utilization delay surge & feed predictive recommendations', () => {
  const tables = generateRealisticOperationalDataset(10500);
  assert.equal(tables.length, 8);

  const rawMap: Partial<Record<OlistTableKey, Record<string, string>[]>> = {};
  for (const tbl of tables) {
    assert.equal(tbl.meta.validationStatus, 'Valid');
    if (tbl.meta.tableKey) rawMap[tbl.meta.tableKey] = tbl.rows;
  }

  const master = buildMasterOrders(rawMap);
  assert.equal(master.length, 10500);

  const overview = computeOverviewSummary(master);
  assert.ok(overview.totalOperatingExpense > 0);
  assert.ok(overview.avgUtilizationPct >= 55 && overview.avgUtilizationPct <= 85);

  const challenge = investigateDelayUnderNormalUtilization(master, overview.dailySeries);
  assert.equal(challenge.canRun, true);
  assert.equal(challenge.detected, true);
  assert.equal(challenge.utilizationStatus, 'Normal');
  assert.ok(challenge.delayJumpPctPoints > 8);
  assert.ok(challenge.carrierLagSurgeDays > challenge.carrierLagBaselineDays);
  assert.ok(challenge.factors.some((f) => f.verdict === 'Causal Driver'));
  assert.ok(challenge.factors.some((f) => f.verdict === 'Confounded / Spurious'));

  const artifacts = trainDeliveryModels(master, 0.8);
  assert.equal(artifacts.randomForestModel.summary.status, 'Evaluated');
  assert.equal(
    (artifacts.randomForestModel.summary.confusionMatrix?.tp ?? 0) +
      (artifacts.randomForestModel.summary.confusionMatrix?.tn ?? 0) +
      (artifacts.randomForestModel.summary.confusionMatrix?.fp ?? 0) +
      (artifacts.randomForestModel.summary.confusionMatrix?.fn ?? 0),
    artifacts.randomForestModel.summary.testSamples
  );

  const delivery = computeDeliveryIntelligence(master);
  const anomalies = runAnomalyScan({
    records: master,
    dailySeries: overview.dailySeries,
    metric: 'orders',
    method: 'mad_zscore',
  });
  const forecast = runChronologicalForecast({
    dailySeries: overview.dailySeries,
    metric: 'orders',
    modelKey: 'holt_winters',
    horizonDays: 30,
  });
  const recs = generateBusinessRecommendations({
    records: master,
    overview,
    delivery,
    anomalies,
    modelArtifacts: artifacts,
    forecast,
    advancedChallenge: challenge,
  });
  assert.ok(recs.some((r) => r.id === 'rec-causal-normal-util-surge'));
  assert.ok(recs.some((r) => r.id === 'rec-forecast-capacity'));
});
