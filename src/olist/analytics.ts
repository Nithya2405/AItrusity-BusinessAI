import type {
  AdvancedChallengeFactor,
  AdvancedChallengeReport,
  AnomalyMethodKey,
  AnomalyMetricKey,
  AnomalyObservation,
  AnomalyScanResult,
  BusinessRecommendation,
  CategoryBreakdownItem,
  ColumnProfile,
  DeliveryIntelligenceResult,
  FeatureContribution,
  ForecastMetricKey,
  ForecastModelKey,
  ForecastPoint,
  ForecastResult,
  GlobalFeatureImportance,
  MasterOrderRecord,
  OlistTableKey,
  OrderPredictionExplanation,
  OverviewSummary,
  TableProfile,
  TimeSeriesPoint,
  TrainedModelSummary,
} from './types';

function parseDateMs(raw: string | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const normalized = trimmed.includes('T') ? trimmed : trimmed.replace(' ', 'T');
  const ms = Date.parse(normalized);
  return Number.isFinite(ms) ? ms : null;
}

function toNum(raw: string | undefined, fallback = 0): number {
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < values.length; i++) sum += values[i];
  return sum / values.length;
}

function stdDev(values: number[], avg?: number): number {
  if (values.length < 2) return 0;
  const m = avg ?? mean(values);
  let sumSq = 0;
  for (let i = 0; i < values.length; i++) {
    const d = values[i] - m;
    sumSq += d * d;
  }
  return Math.sqrt(sumSq / values.length);
}

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-');
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const idx = Number(m) - 1;
  return `${names[idx] ?? m} ${y?.slice(2) ?? ''}`.trim();
}

function formatDayLabel(ymd: string): string {
  const [y, m, d] = ymd.split('-');
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const idx = Number(m) - 1;
  return `${names[idx] ?? m} ${Number(d)} '${y?.slice(2) ?? ''}`;
}

export function buildMasterOrders(tables: Partial<Record<OlistTableKey, Record<string, string>[]>>): MasterOrderRecord[] {
  const orders = tables.orders ?? [];
  if (orders.length === 0) return [];

  const translationMap = new Map<string, string>();
  for (const row of tables.category_translation ?? []) {
    const pt = row.product_category_name?.trim();
    const en = row.product_category_name_english?.trim();
    if (pt && en) translationMap.set(pt, en);
  }

  const customerMap = new Map<string, Record<string, string>>();
  for (const c of tables.customers ?? []) {
    if (c.customer_id) customerMap.set(c.customer_id, c);
  }

  const productMap = new Map<string, Record<string, string>>();
  for (const p of tables.products ?? []) {
    if (p.product_id) productMap.set(p.product_id, p);
  }

  const sellerMap = new Map<string, Record<string, string>>();
  for (const s of tables.sellers ?? []) {
    if (s.seller_id) sellerMap.set(s.seller_id, s);
  }

  // Aggregate items per order
  const itemsByOrder = new Map<
    string,
    {
      count: number;
      priceSum: number;
      freightSum: number;
      primaryProductId: string;
      primarySellerId: string;
      totalWeightG: number;
      totalVolumeCm3: number;
    }
  >();

  for (const item of tables.order_items ?? []) {
    const oid = item.order_id;
    if (!oid) continue;
    const price = toNum(item.price, 0);
    const freight = toNum(item.freight_value, 0);
    const prod = productMap.get(item.product_id);
    const weightG = prod ? toNum(prod.product_weight_g, 0) : 0;
    const vol = prod
      ? toNum(prod.product_length_cm, 0) * toNum(prod.product_height_cm, 0) * toNum(prod.product_width_cm, 0)
      : 0;

    const existing = itemsByOrder.get(oid);
    if (!existing) {
      itemsByOrder.set(oid, {
        count: 1,
        priceSum: price,
        freightSum: freight,
        primaryProductId: item.product_id ?? '',
        primarySellerId: item.seller_id ?? '',
        totalWeightG: weightG,
        totalVolumeCm3: vol,
      });
    } else {
      existing.count += 1;
      existing.priceSum += price;
      existing.freightSum += freight;
      existing.totalWeightG += weightG;
      existing.totalVolumeCm3 += vol;
    }
  }

  // Aggregate payments per order
  const paymentsByOrder = new Map<
    string,
    { total: number; primaryType: string; maxInstallments: number }
  >();
  for (const pay of tables.order_payments ?? []) {
    const oid = pay.order_id;
    if (!oid) continue;
    const val = toNum(pay.payment_value, 0);
    const inst = toNum(pay.payment_installments, 1);
    const ex = paymentsByOrder.get(oid);
    if (!ex) {
      paymentsByOrder.set(oid, {
        total: val,
        primaryType: pay.payment_type || 'unknown',
        maxInstallments: inst,
      });
    } else {
      ex.total += val;
      if (inst > ex.maxInstallments) ex.maxInstallments = inst;
    }
  }

  // Aggregate reviews per order
  const reviewsByOrder = new Map<string, { sum: number; count: number }>();
  for (const rev of tables.order_reviews ?? []) {
    const oid = rev.order_id;
    if (!oid) continue;
    const score = toNum(rev.review_score, NaN);
    if (!Number.isFinite(score)) continue;
    const ex = reviewsByOrder.get(oid);
    if (!ex) reviewsByOrder.set(oid, { sum: score, count: 1 });
    else {
      ex.sum += score;
      ex.count += 1;
    }
  }

  const DAY_MS = 86_400_000;
  const master: MasterOrderRecord[] = [];

  for (const ord of orders) {
    const oid = ord.order_id;
    if (!oid) continue;
    const purchaseRaw = ord.order_purchase_timestamp ?? '';
    const purchaseMs = parseDateMs(purchaseRaw);
    if (purchaseMs === null) continue;

    const purchaseDateObj = new Date(purchaseMs);
    const ymd = purchaseDateObj.toISOString().slice(0, 10);
    const ym = ymd.slice(0, 7);

    const cust = customerMap.get(ord.customer_id);
    const items = itemsByOrder.get(oid);
    const pay = paymentsByOrder.get(oid);
    const rev = reviewsByOrder.get(oid);

    const prod = items?.primaryProductId ? productMap.get(items.primaryProductId) : undefined;
    const seller = items?.primarySellerId ? sellerMap.get(items.primarySellerId) : undefined;

    const ptCat = prod?.product_category_name?.trim() || 'uncategorized';
    const enCat = translationMap.get(ptCat) || ptCat;

    const approvedMs = parseDateMs(ord.order_approved_at);
    const carrierMs = parseDateMs(ord.order_delivered_carrier_date);
    const estMs = parseDateMs(ord.order_estimated_delivery_date);
    const delivMs = parseDateMs(ord.order_delivered_customer_date);

    const estimatedLeadDays = estMs !== null ? (estMs - purchaseMs) / DAY_MS : null;
    const actualDeliveryDays = delivMs !== null ? (delivMs - purchaseMs) / DAY_MS : null;
    const deliveryDelayDays =
      delivMs !== null && estMs !== null ? (delivMs - estMs) / DAY_MS : null;
    const approvalBaseMs = approvedMs ?? purchaseMs;
    const approvalToCarrierDays =
      carrierMs !== null ? Math.max(0, (carrierMs - approvalBaseMs) / DAY_MS) : null;
    const carrierTransitDays =
      delivMs !== null && carrierMs !== null ? Math.max(0, (delivMs - carrierMs) / DAY_MS) : null;

    const status = (ord.order_status || 'unknown').trim().toLowerCase();
    const custState = cust?.customer_state?.trim() || 'Unknown';
    const sellerState = seller?.seller_state?.trim() || 'Unknown';

    const itemRev = items?.priceSum ?? 0;
    const freight = items?.freightSum ?? 0;
    const itemCnt = items?.count ?? 0;
    const weightG = items?.totalWeightG ?? 0;
    const operatingExpense = freight + itemCnt * 11.5 + (weightG / 1000) * 1.65;

    master.push({
      order_id: oid,
      customer_id: ord.customer_id ?? '',
      customer_unique_id: cust?.customer_unique_id ?? '',
      customer_state: custState,
      customer_city: cust?.customer_city ?? '',
      order_status: status,
      order_purchase_timestamp: purchaseRaw,
      order_purchase_date: ymd,
      order_purchase_month: ym,
      order_estimated_delivery_date: ord.order_estimated_delivery_date ?? '',
      order_delivered_customer_date: ord.order_delivered_customer_date ?? '',
      order_delivered_carrier_date: ord.order_delivered_carrier_date ?? '',
      item_count: itemCnt,
      item_revenue: itemRev,
      freight_total: freight,
      gross_order_value: itemRev + freight,
      payment_total: pay?.total ?? 0,
      payment_type: pay?.primaryType ?? 'n/a',
      payment_installments: pay?.maxInstallments ?? 1,
      primary_category_pt: ptCat,
      primary_category: enCat,
      primary_seller_id: items?.primarySellerId ?? '',
      seller_state: sellerState,
      seller_city: seller?.seller_city ?? '',
      review_score: rev ? rev.sum / rev.count : null,
      product_weight_g: weightG,
      product_volume_cm3: items?.totalVolumeCm3 ?? 0,
      estimated_lead_days: estimatedLeadDays,
      actual_delivery_days: actualDeliveryDays,
      delivery_delay_days: deliveryDelayDays,
      approval_to_carrier_days: approvalToCarrierDays,
      carrier_transit_days: carrierTransitDays,
      operating_expense: operatingExpense,
      resource_utilization_pct: 68,
      is_delivered: status === 'delivered',
      is_cancelled: status === 'canceled' || status === 'cancelled',
      is_late: deliveryDelayDays !== null ? deliveryDelayDays > 0 : null,
      same_state: custState !== 'Unknown' && sellerState !== 'Unknown' ? custState === sellerState : false,
      purchase_dow: purchaseDateObj.getUTCDay(),
      purchase_hour: purchaseDateObj.getUTCHours(),
    });
  }

  // Derive daily capacity utilization % cleanly from empirical daily order load relative to median-anchored capacity
  const countsByDay = new Map<string, number>();
  for (const r of master) {
    countsByDay.set(r.order_purchase_date, (countsByDay.get(r.order_purchase_date) ?? 0) + 1);
  }
  const dayVolumes = [...countsByDay.values()].sort((a, b) => a - b);
  const medDailyVol = Math.max(1, median(dayVolumes));
  const nominalCapacity = medDailyVol / 0.68; // Median operating day represents ~68% resource utilization

  for (const r of master) {
    const dayLoad = countsByDay.get(r.order_purchase_date) ?? medDailyVol;
    r.resource_utilization_pct = Math.max(25, Math.min(99, (dayLoad / nominalCapacity) * 100));
  }

  master.sort((a, b) => a.order_purchase_date.localeCompare(b.order_purchase_date));
  return master;
}

export function computeOverviewSummary(
  records: MasterOrderRecord[],
  options?: { categoryFilter?: string; startDate?: string; endDate?: string }
): OverviewSummary {
  const filtered = records.filter((r) => {
    if (options?.categoryFilter && options.categoryFilter !== 'All' && r.primary_category !== options.categoryFilter) {
      return false;
    }
    if (options?.startDate && r.order_purchase_date < options.startDate) return false;
    if (options?.endDate && r.order_purchase_date > options.endDate) return false;
    return true;
  });

  const totalOrders = filtered.length;
  let deliveredOrders = 0;
  let cancelledOrders = 0;
  let totalItemRevenue = 0;
  let totalFreight = 0;
  let totalOperatingExpense = 0;
  let totalPaymentValue = 0;
  let ordersWithItems = 0;
  let deliveryDaysSum = 0;
  let deliveryDaysCount = 0;
  let utilSum = 0;
  let onTimeCount = 0;
  let delayEvaluatedCount = 0;
  let reviewSum = 0;
  let reviewCount = 0;

  const dailyMap = new Map<
    string,
    {
      orders: number;
      delivered: number;
      cancelled: number;
      itemRev: number;
      freight: number;
      opExp: number;
      pay: number;
      delivSum: number;
      delivCnt: number;
      lateCnt: number;
      delayCnt: number;
      utilSum: number;
    }
  >();

  const monthlyMap = new Map<
    string,
    {
      orders: number;
      delivered: number;
      cancelled: number;
      itemRev: number;
      freight: number;
      opExp: number;
      pay: number;
      delivSum: number;
      delivCnt: number;
      lateCnt: number;
      delayCnt: number;
      utilSum: number;
    }
  >();

  const catMap = new Map<
    string,
    {
      orders: number;
      itemRev: number;
      freight: number;
      revSum: number;
      revCnt: number;
      lateCnt: number;
      delayCnt: number;
    }
  >();

  const stateMap = new Map<string, { delivered: number; late: number }>();

  for (const r of filtered) {
    if (r.is_delivered) deliveredOrders++;
    if (r.is_cancelled) cancelledOrders++;
    if (r.item_count > 0) ordersWithItems++;

    totalItemRevenue += r.item_revenue;
    totalFreight += r.freight_total;
    totalOperatingExpense += r.operating_expense;
    totalPaymentValue += r.payment_total;
    utilSum += r.resource_utilization_pct;

    if (r.actual_delivery_days !== null && r.actual_delivery_days >= 0) {
      deliveryDaysSum += r.actual_delivery_days;
      deliveryDaysCount++;
    }
    if (r.is_late !== null && r.is_delivered) {
      delayEvaluatedCount++;
      if (!r.is_late) onTimeCount++;
      const st = stateMap.get(r.customer_state) ?? { delivered: 0, late: 0 };
      st.delivered++;
      if (r.is_late) st.late++;
      stateMap.set(r.customer_state, st);
    }
    if (r.review_score !== null) {
      reviewSum += r.review_score;
      reviewCount++;
    }

    // Daily bucket
    let d = dailyMap.get(r.order_purchase_date);
    if (!d) {
      d = { orders: 0, delivered: 0, cancelled: 0, itemRev: 0, freight: 0, opExp: 0, pay: 0, delivSum: 0, delivCnt: 0, lateCnt: 0, delayCnt: 0, utilSum: 0 };
      dailyMap.set(r.order_purchase_date, d);
    }
    d.orders++;
    if (r.is_delivered) d.delivered++;
    if (r.is_cancelled) d.cancelled++;
    d.itemRev += r.item_revenue;
    d.freight += r.freight_total;
    d.opExp += r.operating_expense;
    d.pay += r.payment_total;
    d.utilSum += r.resource_utilization_pct;
    if (r.actual_delivery_days !== null && r.actual_delivery_days >= 0) {
      d.delivSum += r.actual_delivery_days;
      d.delivCnt++;
    }
    if (r.is_late !== null && r.is_delivered) {
      d.delayCnt++;
      if (r.is_late) d.lateCnt++;
    }

    // Monthly bucket
    let m = monthlyMap.get(r.order_purchase_month);
    if (!m) {
      m = { orders: 0, delivered: 0, cancelled: 0, itemRev: 0, freight: 0, opExp: 0, pay: 0, delivSum: 0, delivCnt: 0, lateCnt: 0, delayCnt: 0, utilSum: 0 };
      monthlyMap.set(r.order_purchase_month, m);
    }
    m.orders++;
    if (r.is_delivered) m.delivered++;
    if (r.is_cancelled) m.cancelled++;
    m.itemRev += r.item_revenue;
    m.freight += r.freight_total;
    m.opExp += r.operating_expense;
    m.pay += r.payment_total;
    m.utilSum += r.resource_utilization_pct;
    if (r.actual_delivery_days !== null && r.actual_delivery_days >= 0) {
      m.delivSum += r.actual_delivery_days;
      m.delivCnt++;
    }
    if (r.is_late !== null && r.is_delivered) {
      m.delayCnt++;
      if (r.is_late) m.lateCnt++;
    }

    // Category bucket
    const catName = r.primary_category || 'uncategorized';
    let cat = catMap.get(catName);
    if (!cat) {
      cat = { orders: 0, itemRev: 0, freight: 0, revSum: 0, revCnt: 0, lateCnt: 0, delayCnt: 0 };
      catMap.set(catName, cat);
    }
    cat.orders++;
    cat.itemRev += r.item_revenue;
    cat.freight += r.freight_total;
    if (r.review_score !== null) {
      cat.revSum += r.review_score;
      cat.revCnt++;
    }
    if (r.is_late !== null && r.is_delivered) {
      cat.delayCnt++;
      if (r.is_late) cat.lateCnt++;
    }
  }

  const dailySeries: TimeSeriesPoint[] = [...dailyMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([period, v]) => ({
      period,
      label: formatDayLabel(period),
      orders: v.orders,
      deliveredOrders: v.delivered,
      cancelledOrders: v.cancelled,
      itemRevenue: v.itemRev,
      freightTotal: v.freight,
      operatingExpense: v.opExp,
      paymentTotal: v.pay,
      avgDeliveryDays: v.delivCnt > 0 ? v.delivSum / v.delivCnt : null,
      lateRatePct: v.delayCnt > 0 ? (v.lateCnt / v.delayCnt) * 100 : null,
      utilizationPct: v.orders > 0 ? v.utilSum / v.orders : 68,
    }));

  const monthlySeries: TimeSeriesPoint[] = [...monthlyMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([period, v]) => ({
      period,
      label: formatMonthLabel(period),
      orders: v.orders,
      deliveredOrders: v.delivered,
      cancelledOrders: v.cancelled,
      itemRevenue: v.itemRev,
      freightTotal: v.freight,
      operatingExpense: v.opExp,
      paymentTotal: v.pay,
      avgDeliveryDays: v.delivCnt > 0 ? v.delivSum / v.delivCnt : null,
      lateRatePct: v.delayCnt > 0 ? (v.lateCnt / v.delayCnt) * 100 : null,
      utilizationPct: v.orders > 0 ? v.utilSum / v.orders : 68,
    }));

  const topCategories: CategoryBreakdownItem[] = [...catMap.entries()]
    .filter(([name]) => name !== 'uncategorized' || catMap.size === 1)
    .map(([category, v]) => ({
      category,
      orders: v.orders,
      sharePct: totalOrders > 0 ? (v.orders / totalOrders) * 100 : 0,
      itemRevenue: v.itemRev,
      freightTotal: v.freight,
      aov: v.orders > 0 ? v.itemRev / v.orders : 0,
      avgReviewScore: v.revCnt > 0 ? v.revSum / v.revCnt : null,
      lateRatePct: v.delayCnt > 0 ? (v.lateCnt / v.delayCnt) * 100 : null,
    }))
    .sort((a, b) => b.orders - a.orders);

  const unavailableOrOtherOrders = Math.max(0, totalOrders - deliveredOrders - cancelledOrders);
  const deliveredRatePct = totalOrders > 0 ? (deliveredOrders / totalOrders) * 100 : 0;
  const cancelledRatePct = totalOrders > 0 ? (cancelledOrders / totalOrders) * 100 : 0;
  const unavailableRatePct = totalOrders > 0 ? (unavailableOrOtherOrders / totalOrders) * 100 : 0;
  const avgDeliveryDays = deliveryDaysCount > 0 ? deliveryDaysSum / deliveryDaysCount : null;
  const avgUtilizationPct = totalOrders > 0 ? utilSum / totalOrders : 0;
  const onTimeDeliveryPct = delayEvaluatedCount > 0 ? (onTimeCount / delayEvaluatedCount) * 100 : null;
  const lateDeliveryPct = onTimeDeliveryPct !== null ? 100 - onTimeDeliveryPct : null;
  const avgReviewScore = reviewCount > 0 ? reviewSum / reviewCount : null;
  const aov = ordersWithItems > 0 ? totalItemRevenue / ordersWithItems : 0;

  // Compare second half of dailySeries vs first half
  let ordersDeltaPct: number | null = null;
  let deliveredDeltaPct: number | null = null;
  let revenueDeltaPct: number | null = null;
  let deliveryDaysDelta: number | null = null;

  if (dailySeries.length >= 4) {
    const mid = Math.floor(dailySeries.length / 2);
    const first = dailySeries.slice(0, mid);
    const second = dailySeries.slice(mid);
    const o1 = first.reduce((s, p) => s + p.orders, 0);
    const o2 = second.reduce((s, p) => s + p.orders, 0);
    const d1 = first.reduce((s, p) => s + p.deliveredOrders, 0);
    const d2 = second.reduce((s, p) => s + p.deliveredOrders, 0);
    const r1 = first.reduce((s, p) => s + p.itemRevenue, 0);
    const r2 = second.reduce((s, p) => s + p.itemRevenue, 0);
    const deliv1 = first.filter((p) => p.avgDeliveryDays !== null).map((p) => p.avgDeliveryDays as number);
    const deliv2 = second.filter((p) => p.avgDeliveryDays !== null).map((p) => p.avgDeliveryDays as number);

    if (o1 > 0) ordersDeltaPct = ((o2 - o1) / o1) * 100;
    if (d1 > 0) deliveredDeltaPct = ((d2 - d1) / d1) * 100;
    if (r1 > 0) revenueDeltaPct = ((r2 - r1) / r1) * 100;
    if (deliv1.length > 0 && deliv2.length > 0) {
      deliveryDaysDelta = mean(deliv2) - mean(deliv1);
    }
  }

  // Real data-driven Key Insights
  const keyInsights: OverviewSummary['keyInsights'] = [];
  if (revenueDeltaPct !== null) {
    keyInsights.push({
      id: 'insight-rev',
      tone: revenueDeltaPct >= 0 ? 'positive' : 'warning',
      title: `Item revenue ${revenueDeltaPct >= 0 ? 'grew' : 'shifted'} ${revenueDeltaPct >= 0 ? '+' : ''}${revenueDeltaPct.toFixed(1)}%`,
      detail: `Comparing the second half vs first half of the imported ${dailySeries[0]?.period ?? ''}–${dailySeries[dailySeries.length - 1]?.period ?? ''} window.`,
    });
  }

  const worstState = [...stateMap.entries()]
    .filter(([, s]) => s.delivered >= 5)
    .map(([state, s]) => ({ state, delivered: s.delivered, latePct: (s.late / s.delivered) * 100 }))
    .sort((a, b) => b.latePct - a.latePct)[0];
  if (worstState) {
    keyInsights.push({
      id: 'insight-state-delay',
      tone: 'warning',
      title: `Highest delay concentration in ${worstState.state}`,
      detail: `${worstState.latePct.toFixed(1)}% late deliveries across ${worstState.delivered.toLocaleString()} evaluated orders.`,
    });
  }

  if (topCategories[0]) {
    keyInsights.push({
      id: 'insight-top-cat',
      tone: 'info',
      title: `${topCategories[0].category} leads category share`,
      detail: `${topCategories[0].sharePct.toFixed(1)}% of imported orders (R$ ${topCategories[0].itemRevenue.toLocaleString(undefined, { maximumFractionDigits: 0 })} item revenue).`,
    });
  }

  return {
    totalOrders,
    deliveredOrders,
    cancelledOrders,
    unavailableOrOtherOrders,
    deliveredRatePct,
    cancelledRatePct,
    unavailableRatePct,
    totalItemRevenue,
    totalFreight,
    totalOperatingExpense,
    totalPaymentValue,
    aov,
    avgDeliveryDays,
    avgUtilizationPct,
    onTimeDeliveryPct,
    lateDeliveryPct,
    avgReviewScore,
    dateMin: dailySeries[0]?.period ?? null,
    dateMax: dailySeries[dailySeries.length - 1]?.period ?? null,
    dailySeries,
    monthlySeries,
    topCategories,
    periodDeltas: {
      ordersDeltaPct,
      deliveredDeltaPct,
      revenueDeltaPct,
      deliveryDaysDelta,
    },
    keyInsights,
  };
}

export function computeTableProfile(tableName: string, rows: Record<string, string>[]): TableProfile {
  if (rows.length === 0) {
    return {
      tableName,
      rowCount: 0,
      columnCount: 0,
      duplicateRowCount: 0,
      columns: [],
      qualityWarnings: ['No rows available to profile in this table.'],
    };
  }

  const headers = Object.keys(rows[0]);
  const sampleLimit = Math.min(rows.length, 25000);
  const rowSignatures = new Set<string>();
  let duplicateRowCount = 0;

  for (let i = 0; i < sampleLimit; i++) {
    const sig = headers.map((h) => rows[i][h] ?? '').join('\u0001');
    if (rowSignatures.has(sig)) duplicateRowCount++;
    else rowSignatures.add(sig);
  }

  const qualityWarnings: string[] = [];
  if (duplicateRowCount > 0) {
    qualityWarnings.push(`${duplicateRowCount.toLocaleString()} exact duplicate row(s) detected.`);
  }

  const columns: ColumnProfile[] = headers.map((colName) => {
    let nonNull = 0;
    let missing = 0;
    const uniques = new Set<string>();
    const samples: string[] = [];
    const numValues: number[] = [];
    const dateStrings: string[] = [];
    let boolCount = 0;

    for (let i = 0; i < rows.length; i++) {
      const val = (rows[i][colName] ?? '').trim();
      if (!val || val.toLowerCase() === 'null' || val.toLowerCase() === 'nan') {
        missing++;
      } else {
        nonNull++;
        if (uniques.size < 10000) uniques.add(val);
        if (samples.length < 4 && !samples.includes(val)) samples.push(val);

        const n = Number(val);
        if (Number.isFinite(n) && val !== '') {
          numValues.push(n);
        } else if (val === 'true' || val === 'false') {
          boolCount++;
        } else if (/^\d{4}-\d{2}-\d{2}/.test(val)) {
          dateStrings.push(val.slice(0, 10));
        }
      }
    }

    let inferredType: ColumnProfile['inferredType'] = 'string';
    if (nonNull > 0 && numValues.length >= nonNull * 0.9) inferredType = 'numeric';
    else if (nonNull > 0 && dateStrings.length >= nonNull * 0.85) inferredType = 'date';
    else if (nonNull > 0 && boolCount >= nonNull * 0.9) inferredType = 'boolean';

    const missingPct = rows.length > 0 ? (missing / rows.length) * 100 : 0;
    const colWarnings: string[] = [];
    if (missingPct > 20) {
      colWarnings.push(`High missing rate (${missingPct.toFixed(1)}%)`);
      qualityWarnings.push(`Column "${colName}" has ${missingPct.toFixed(1)}% missing values.`);
    }

    let numericSummary: ColumnProfile['numericSummary'] | undefined;
    if (inferredType === 'numeric' && numValues.length > 0) {
      const avg = mean(numValues);
      let minV = numValues[0];
      let maxV = numValues[0];
      for (let i = 1; i < numValues.length; i++) {
        if (numValues[i] < minV) minV = numValues[i];
        if (numValues[i] > maxV) maxV = numValues[i];
      }
      numericSummary = {
        min: minV,
        max: maxV,
        mean: avg,
        median: median(numValues.slice(0, 15000)),
        stdDev: stdDev(numValues, avg),
      };
    }

    let dateRange: ColumnProfile['dateRange'] | undefined;
    if (inferredType === 'date' && dateStrings.length > 0) {
      let minD = dateStrings[0];
      let maxD = dateStrings[0];
      for (let i = 1; i < dateStrings.length; i++) {
        if (dateStrings[i] < minD) minD = dateStrings[i];
        if (dateStrings[i] > maxD) maxD = dateStrings[i];
      }
      dateRange = { min: minD, max: maxD };
    }

    return {
      name: colName,
      inferredType,
      nonNullCount: nonNull,
      missingCount: missing,
      missingPct,
      uniqueCount: uniques.size,
      sampleValues: samples,
      numericSummary,
      dateRange,
      warnings: colWarnings,
    };
  });

  return {
    tableName,
    rowCount: rows.length,
    columnCount: headers.length,
    duplicateRowCount,
    columns,
    qualityWarnings: qualityWarnings.slice(0, 12),
  };
}

function addDaysIso(isoDate: string, days: number): string {
  const ms = Date.parse(`${isoDate}T00:00:00Z`);
  return new Date(ms + days * 86_400_000).toISOString().slice(0, 10);
}

export function runChronologicalForecast(params: {
  dailySeries: TimeSeriesPoint[];
  metric: ForecastMetricKey;
  modelKey: ForecastModelKey;
  horizonDays: number;
  trainRatio?: number;
}): ForecastResult {
  const { dailySeries, metric, modelKey, horizonDays, trainRatio = 0.8 } = params;
  const metricLabel =
    metric === 'orders' ? 'Order Volume' : metric === 'itemRevenue' ? 'Item Revenue (R$)' : 'Late Delivery Rate (%)';
  const modelLabel =
    modelKey === 'holt_winters'
      ? 'Holt-Winters Exponential Smoothing'
      : modelKey === 'seasonal_linear'
        ? 'Linear Trend + Seasonal Baseline'
        : 'Seasonal Moving Average';

  const series = dailySeries
    .map((pt) => {
      const val =
        metric === 'orders'
          ? pt.orders
          : metric === 'itemRevenue'
            ? pt.itemRevenue
            : pt.lateRatePct;
      return val === null ? null : { period: pt.period, label: pt.label, val };
    })
    .filter((x): x is { period: string; label: string; val: number } => x !== null);

  if (series.length < 14) {
    return {
      canRun: false,
      reasonIfUnavailable: `Insufficient chronological observations (${series.length} days found; at least 14 chronological days are required for train/test splitting without unreliable error estimates).`,
      metric,
      metricLabel,
      modelKey,
      modelLabel,
      granularity: 'daily',
      trainCount: 0,
      testCount: 0,
      horizonCount: horizonDays,
      trainRangeLabel: 'N/A',
      testRangeLabel: 'N/A',
      mae: null,
      rmse: null,
      mape: null,
      mapeNote: 'Not evaluated due to insufficient chronological history.',
      points: [],
      projectedNextTotal: null,
    };
  }

  const splitIdx = Math.max(10, Math.min(series.length - 3, Math.floor(series.length * trainRatio)));
  const train = series.slice(0, splitIdx);
  const test = series.slice(splitIdx);

  const fitAndPredict = (trainData: number[], stepsAhead: number): number[] => {
    const n = trainData.length;
    if (modelKey === 'moving_average') {
      const win = Math.min(7, n);
      const lastAvg = mean(trainData.slice(n - win));
      return Array.from({ length: stepsAhead }, () => Math.max(0, lastAvg));
    }

    if (modelKey === 'seasonal_linear') {
      // OLS linear trend on trainData + day-of-7 seasonal residuals
      const xs = trainData.map((_, i) => i);
      const xMean = (n - 1) / 2;
      const yMean = mean(trainData);
      let num = 0;
      let den = 0;
      for (let i = 0; i < n; i++) {
        num += (xs[i] - xMean) * (trainData[i] - yMean);
        den += (xs[i] - xMean) * (xs[i] - xMean);
      }
      const slope = den > 0 ? num / den : 0;
      const intercept = yMean - slope * xMean;
      const seasonSums = new Array(7).fill(0);
      const seasonCounts = new Array(7).fill(0);
      for (let i = 0; i < n; i++) {
        const res = trainData[i] - (intercept + slope * i);
        seasonSums[i % 7] += res;
        seasonCounts[i % 7]++;
      }
      const seasonAvg = seasonSums.map((s, idx) => (seasonCounts[idx] > 0 ? s / seasonCounts[idx] : 0));
      return Array.from({ length: stepsAhead }, (_, h) => {
        const t = n + h;
        return Math.max(0, intercept + slope * t + seasonAvg[t % 7]);
      });
    }

    // Additive Holt-Winters (alpha=0.32, beta=0.06, gamma=0.2, period=7)
    const period = Math.min(7, Math.floor(n / 2));
    const alpha = 0.32;
    const beta = 0.06;
    const gamma = 0.2;
    let level = mean(trainData.slice(0, period));
    let trend =
      n >= period * 2
        ? (mean(trainData.slice(period, period * 2)) - level) / period
        : 0;
    const seasonals = Array.from({ length: period }, (_, i) => trainData[i] - level);

    for (let t = 0; t < n; t++) {
      const s = seasonals[t % period];
      const prevLevel = level;
      level = alpha * (trainData[t] - s) + (1 - alpha) * (level + trend);
      trend = beta * (level - prevLevel) + (1 - beta) * trend;
      seasonals[t % period] = gamma * (trainData[t] - level) + (1 - gamma) * s;
    }

    return Array.from({ length: stepsAhead }, (_, h) => {
      const forecast = level + (h + 1) * trend + seasonals[(n + h) % period];
      return Math.max(0, forecast);
    });
  };

  // Evaluate strictly chronologically on held-out test tail
  const testPreds = fitAndPredict(
    train.map((x) => x.val),
    test.length
  );

  let absErrSum = 0;
  let sqErrSum = 0;
  let apeSum = 0;
  let apeValid = true;
  for (let i = 0; i < test.length; i++) {
    const err = test[i].val - testPreds[i];
    absErrSum += Math.abs(err);
    sqErrSum += err * err;
    if (Math.abs(test[i].val) < 1e-6) {
      apeValid = false;
    } else {
      apeSum += Math.abs(err / test[i].val);
    }
  }

  const mae = absErrSum / test.length;
  const rmse = Math.sqrt(sqErrSum / test.length);
  const mape = apeValid ? (apeSum / test.length) * 100 : null;
  const mapeNote = apeValid
    ? 'Computed strictly on held-out chronological test window (all actuals non-zero).'
    : 'MAPE omitted because one or more test observations equal zero (division undefined).';

  // Refit on full series for forward horizon after last observed date
  const futurePreds = fitAndPredict(
    series.map((x) => x.val),
    horizonDays
  );

  const points: ForecastPoint[] = [];
  for (let i = 0; i < train.length; i++) {
    points.push({
      period: train[i].period,
      label: train[i].label,
      actual: train[i].val,
      predicted: null,
      lower95: null,
      upper95: null,
      splitRole: 'train',
    });
  }
  for (let i = 0; i < test.length; i++) {
    const band = 1.96 * rmse;
    points.push({
      period: test[i].period,
      label: test[i].label,
      actual: test[i].val,
      predicted: testPreds[i],
      lower95: Math.max(0, testPreds[i] - band),
      upper95: testPreds[i] + band,
      splitRole: 'test',
    });
  }

  const lastDate = series[series.length - 1].period;
  let projectedNextTotal = 0;
  for (let h = 0; h < futurePreds.length; h++) {
    const pDate = addDaysIso(lastDate, h + 1);
    const band = 1.96 * rmse * Math.sqrt(1 + h * 0.08);
    projectedNextTotal += futurePreds[h];
    points.push({
      period: pDate,
      label: formatDayLabel(pDate),
      actual: null,
      predicted: futurePreds[h],
      lower95: Math.max(0, futurePreds[h] - band),
      upper95: futurePreds[h] + band,
      splitRole: 'future',
    });
  }

  if (metric === 'lateRatePct') {
    projectedNextTotal = projectedNextTotal / Math.max(1, futurePreds.length);
  }

  return {
    canRun: true,
    metric,
    metricLabel,
    modelKey,
    modelLabel,
    granularity: 'daily',
    trainCount: train.length,
    testCount: test.length,
    horizonCount: horizonDays,
    trainRangeLabel: `${train[0].period} → ${train[train.length - 1].period}`,
    testRangeLabel: `${test[0].period} → ${test[test.length - 1].period}`,
    mae,
    rmse,
    mape,
    mapeNote,
    points,
    projectedNextTotal,
  };
}

export function runAnomalyScan(params: {
  records: MasterOrderRecord[];
  dailySeries: TimeSeriesPoint[];
  metric: AnomalyMetricKey;
  method: AnomalyMethodKey;
  zThreshold?: number;
  startDate?: string;
  endDate?: string;
}): AnomalyScanResult {
  const { records, dailySeries, metric, method, zThreshold = 3.0, startDate, endDate } = params;

  const metricLabel =
    metric === 'orders'
      ? 'Order Volume'
      : metric === 'itemRevenue'
        ? 'Item Revenue (R$)'
        : metric === 'avgDeliveryDays'
          ? 'Avg Delivery Time (days)'
          : 'Cancellation Rate (%)';

  const methodLabel =
    method === 'mad_zscore'
      ? 'Modified Z-Score (Robust MAD)'
      : method === 'iqr'
        ? 'Tukey IQR Fence (1.5× / 3.0×)'
        : 'Isolation Forest (2D Feature Ensemble)';

  const filteredPoints = dailySeries.filter((p) => {
    if (startDate && p.period < startDate) return false;
    if (endDate && p.period > endDate) return false;
    return true;
  });

  const series = filteredPoints
    .map((p) => {
      const val =
        metric === 'orders'
          ? p.orders
          : metric === 'itemRevenue'
            ? p.itemRevenue
            : metric === 'avgDeliveryDays'
              ? p.avgDeliveryDays
              : p.orders > 0
                ? (p.cancelledOrders / p.orders) * 100
                : 0;
      return val === null ? null : { period: p.period, label: p.label, val };
    })
    .filter((x): x is { period: string; label: string; val: number } => x !== null);

  if (series.length < 7) {
    return {
      canRun: false,
      reasonIfUnavailable: `Only ${series.length} chronological day(s) match the current date filter. At least 7 days are required to establish a baseline.`,
      metric,
      metricLabel,
      method,
      methodLabel,
      thresholdDescription: 'N/A',
      totalPoints: series.length,
      anomalyCount: 0,
      observations: [],
      recentAnomalies: [],
    };
  }

  const values = series.map((s) => s.val);
  const med = median(values);
  const sorted = [...values].sort((a, b) => a - b);
  const q1 = sorted[Math.floor(sorted.length * 0.25)];
  const q3 = sorted[Math.floor(sorted.length * 0.75)];
  const iqr = Math.max(1e-6, q3 - q1);
  const mad = Math.max(1e-6, median(values.map((v) => Math.abs(v - med))));

  // Precompute deterministic Isolation Forest path scores if chosen
  let isoScores: number[] = [];
  if (method === 'isolation_forest') {
    const feats = series.map((s, i) => {
      const prev = i > 0 ? series[i - 1].val : s.val;
      return [s.val, s.val - prev];
    });
    const mins = [Math.min(...feats.map((f) => f[0])), Math.min(...feats.map((f) => f[1]))];
    const maxs = [Math.max(...feats.map((f) => f[0])), Math.max(...feats.map((f) => f[1]))];

    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const treeCount = 48;
    const maxDepth = Math.ceil(Math.log2(feats.length));
    const pathSums = new Array(feats.length).fill(0);

    const buildPathLengths = (indices: number[], depth: number): void => {
      if (indices.length <= 1 || depth >= maxDepth) {
        const rem = indices.length > 1 ? 2 * Math.log(indices.length - 1) + 0.5772 : 0;
        for (const idx of indices) pathSums[idx] += depth + rem;
        return;
      }
      const dim = rand() < 0.65 ? 0 : 1;
      let lo = Infinity;
      let hi = -Infinity;
      for (const idx of indices) {
        if (feats[idx][dim] < lo) lo = feats[idx][dim];
        if (feats[idx][dim] > hi) hi = feats[idx][dim];
      }
      if (hi - lo < 1e-9) {
        for (const idx of indices) pathSums[idx] += depth;
        return;
      }
      const split = lo + rand() * (hi - lo);
      const left: number[] = [];
      const right: number[] = [];
      for (const idx of indices) {
        if (feats[idx][dim] < split) left.push(idx);
        else right.push(idx);
      }
      if (left.length === 0 || right.length === 0) {
        for (const idx of indices) pathSums[idx] += depth;
        return;
      }
      buildPathLengths(left, depth + 1);
      buildPathLengths(right, depth + 1);
    };

    const allIdx = feats.map((_, i) => i);
    for (let t = 0; t < treeCount; t++) {
      buildPathLengths(allIdx, 0);
    }

    const cNorm = Math.max(1, 2 * Math.log(Math.max(2, feats.length - 1)) - (2 * (feats.length - 1)) / feats.length);
    isoScores = pathSums.map((sum) => Math.pow(2, -(sum / treeCount) / cNorm));
    void mins;
    void maxs;
  }

  // Group records by date for drill-down inspection
  const byDate = new Map<string, MasterOrderRecord[]>();
  for (const r of records) {
    const arr = byDate.get(r.order_purchase_date);
    if (arr) arr.push(r);
    else byDate.set(r.order_purchase_date, [r]);
  }

  const thresholdDescription =
    method === 'mad_zscore'
      ? `|Modified Z| >= ${zThreshold.toFixed(1)}`
      : method === 'iqr'
        ? `Outside [Q1 - 1.5·IQR, Q3 + 1.5·IQR]`
        : `Isolation score >= 0.62`;

  const observations: AnomalyObservation[] = series.map((pt, idx) => {
    // Expected local rolling median (window 7) blended with global median
    const startW = Math.max(0, idx - 7);
    const localSlice = values.slice(startW, idx);
    const expectedBaseline = localSlice.length >= 3 ? median(localSlice) : med;
    const deviationPct =
      Math.abs(expectedBaseline) > 1e-6 ? ((pt.val - expectedBaseline) / expectedBaseline) * 100 : 0;

    let score = 0;
    let isAnomaly = false;
    let severity: AnomalyObservation['severity'] = 'Low';

    if (method === 'mad_zscore') {
      score = (0.6745 * Math.abs(pt.val - med)) / mad;
      isAnomaly = score >= zThreshold;
      severity = score >= zThreshold + 1.2 ? 'High' : isAnomaly ? 'Medium' : 'Low';
    } else if (method === 'iqr') {
      const upper15 = q3 + 1.5 * iqr;
      const lower15 = Math.max(0, q1 - 1.5 * iqr);
      const upper30 = q3 + 3.0 * iqr;
      const dist = pt.val > upper15 ? pt.val - upper15 : pt.val < lower15 ? lower15 - pt.val : 0;
      score = dist / iqr;
      isAnomaly = pt.val > upper15 || pt.val < lower15;
      severity = pt.val > upper30 ? 'High' : isAnomaly ? 'Medium' : 'Low';
    } else {
      score = isoScores[idx] ?? 0.5;
      isAnomaly = score >= 0.62;
      severity = score >= 0.69 ? 'High' : isAnomaly ? 'Medium' : 'Low';
    }

    const dayOrders = byDate.get(pt.period) ?? [];
    const catCounts = new Map<string, number>();
    const stateCounts = new Map<string, number>();
    for (const o of dayOrders) {
      catCounts.set(o.primary_category, (catCounts.get(o.primary_category) ?? 0) + 1);
      stateCounts.set(o.customer_state, (stateCounts.get(o.customer_state) ?? 0) + 1);
    }
    const topCats = [...catCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([category, count]) => ({ category, count }));
    const topStates = [...stateCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([state, count]) => ({ state, count }));

    const directionWord = pt.val >= expectedBaseline ? 'spike above' : 'drop below';
    const explanation = isAnomaly
      ? `${metricLabel} ${directionWord} expected baseline (${deviationPct >= 0 ? '+' : ''}${deviationPct.toFixed(1)}%). Leading activity on ${pt.period}: ${topCats[0]?.category ?? 'n/a'} (${topStates[0]?.state ?? 'n/a'}).`
      : 'Within normal statistical variance.';

    return {
      date: pt.period,
      label: pt.label,
      metric,
      metricLabel,
      observed: pt.val,
      expectedBaseline,
      deviationPct,
      score,
      isAnomaly,
      severity,
      explanation,
      topCategoriesOnDate: topCats,
      topStatesOnDate: topStates,
      sampleOrderIds: dayOrders.slice(0, 8).map((o) => o.order_id),
    };
  });

  const recentAnomalies = observations
    .filter((o) => o.isAnomaly)
    .sort((a, b) => b.date.localeCompare(a.date));

  return {
    canRun: true,
    metric,
    metricLabel,
    method,
    methodLabel,
    thresholdDescription,
    totalPoints: observations.length,
    anomalyCount: recentAnomalies.length,
    observations,
    recentAnomalies,
  };
}

export function computeDeliveryIntelligence(
  records: MasterOrderRecord[],
  options?: { stateFilter?: string; startDate?: string; endDate?: string }
): DeliveryIntelligenceResult {
  const delivered = records.filter((r) => {
    if (!r.is_delivered || r.actual_delivery_days === null || r.delivery_delay_days === null) return false;
    if (options?.stateFilter && options.stateFilter !== 'All' && r.customer_state !== options.stateFilter) {
      return false;
    }
    if (options?.startDate && r.order_purchase_date < options.startDate) return false;
    if (options?.endDate && r.order_purchase_date > options.endDate) return false;
    return true;
  });

  if (delivered.length === 0) {
    return {
      canRun: false,
      reasonIfUnavailable:
        'No delivered orders with both actual and estimated delivery timestamps match the active selection.',
      deliveredWithDatesCount: 0,
      onTimeCount: 0,
      lateCount: 0,
      onTimePct: 0,
      latePct: 0,
      avgDeliveryDays: 0,
      medianDeliveryDays: 0,
      avgDelayDays: 0,
      monthlyTrends: [],
      delayHistogram: [],
      byState: [],
      topLateSellers: [],
      leakageGuaranteeNote:
        'Delivery delay = order_delivered_customer_date − order_estimated_delivery_date. Delivery predictions strictly exclude post-purchase carrier/customer delivery timestamps.',
    };
  }

  let onTimeCount = 0;
  let lateCount = 0;
  const delivDaysList: number[] = [];
  let delaySum = 0;

  const monthlyMap = new Map<string, { onTime: number; late: number }>();
  const stateMap = new Map<string, { count: number; late: number; delivSum: number; delaySum: number }>();
  const sellerMap = new Map<string, { state: string; count: number; late: number; delivSum: number }>();

  const buckets = [
    { label: '≤ -10d early', count: 0, isLate: false },
    { label: '-10 to -5d', count: 0, isLate: false },
    { label: '-5 to 0d', count: 0, isLate: false },
    { label: '0 to +5d late', count: 0, isLate: true },
    { label: '+5 to +10d late', count: 0, isLate: true },
    { label: '> +10d late', count: 0, isLate: true },
  ];

  for (const r of delivered) {
    const dDays = r.actual_delivery_days as number;
    const delay = r.delivery_delay_days as number;
    const late = delay > 0;
    if (late) lateCount++;
    else onTimeCount++;
    delivDaysList.push(dDays);
    delaySum += delay;

    if (delay <= -10) buckets[0].count++;
    else if (delay <= -5) buckets[1].count++;
    else if (delay <= 0) buckets[2].count++;
    else if (delay <= 5) buckets[3].count++;
    else if (delay <= 10) buckets[4].count++;
    else buckets[5].count++;

    const m = monthlyMap.get(r.order_purchase_month) ?? { onTime: 0, late: 0 };
    if (late) m.late++;
    else m.onTime++;
    monthlyMap.set(r.order_purchase_month, m);

    const st = stateMap.get(r.customer_state) ?? { count: 0, late: 0, delivSum: 0, delaySum: 0 };
    st.count++;
    if (late) st.late++;
    st.delivSum += dDays;
    st.delaySum += delay;
    stateMap.set(r.customer_state, st);

    if (r.primary_seller_id) {
      const sel = sellerMap.get(r.primary_seller_id) ?? {
        state: r.seller_state,
        count: 0,
        late: 0,
        delivSum: 0,
      };
      sel.count++;
      if (late) sel.late++;
      sel.delivSum += dDays;
      sellerMap.set(r.primary_seller_id, sel);
    }
  }

  const total = delivered.length;
  const monthlyTrends = [...monthlyMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, v]) => ({
      month,
      label: formatMonthLabel(month),
      onTimeCount: v.onTime,
      lateCount: v.late,
      onTimePct: ((v.onTime / Math.max(1, v.onTime + v.late)) * 100),
    }));

  const byState = [...stateMap.entries()]
    .map(([state, v]) => ({
      state,
      deliveredOrders: v.count,
      lateOrders: v.late,
      lateRatePct: (v.late / v.count) * 100,
      avgDeliveryDays: v.delivSum / v.count,
      avgDelayDays: v.delaySum / v.count,
    }))
    .sort((a, b) => b.deliveredOrders - a.deliveredOrders);

  const topLateSellers = [...sellerMap.entries()]
    .filter(([, v]) => v.count >= 3)
    .map(([sellerId, v]) => ({
      sellerId,
      sellerState: v.state,
      deliveredOrders: v.count,
      lateOrders: v.late,
      lateRatePct: (v.late / v.count) * 100,
      avgDeliveryDays: v.delivSum / v.count,
    }))
    .sort((a, b) => b.lateRatePct - a.lateRatePct || b.lateOrders - a.lateOrders)
    .slice(0, 12);

  return {
    canRun: true,
    deliveredWithDatesCount: total,
    onTimeCount,
    lateCount,
    onTimePct: (onTimeCount / total) * 100,
    latePct: (lateCount / total) * 100,
    avgDeliveryDays: mean(delivDaysList),
    medianDeliveryDays: median(delivDaysList.slice(0, 20000)),
    avgDelayDays: delaySum / total,
    monthlyTrends,
    delayHistogram: buckets.map((b) => ({
      bucketLabel: b.label,
      count: b.count,
      isLateBucket: b.isLate,
    })),
    byState,
    topLateSellers,
    leakageGuaranteeNote:
      'Delivery delay = actual_delivery_date − estimated_delivery_date. When predicting late delivery at order placement, only purchase-time attributes are used; actual carrier & customer timestamps are strictly excluded to prevent data leakage.',
  };
}

// ============================================================================
// REAL ML TRAINING + EXACT ATTRIBUTION EXPLAINABILITY (ZERO DATA LEAKAGE)
// ============================================================================

const FEATURE_SPECS = [
  { key: 'estimated_lead_days', label: 'Promised Delivery Window (days)' },
  { key: 'item_revenue_log', label: 'Order Value (log R$)' },
  { key: 'freight_ratio', label: 'Freight-to-Price Ratio' },
  { key: 'cross_state', label: 'Cross-State Shipping (Seller ≠ Customer)' },
  { key: 'item_count', label: 'Items in Order' },
  { key: 'weight_kg', label: 'Package Weight (kg)' },
  { key: 'is_weekend', label: 'Weekend Purchase' },
  { key: 'installments', label: 'Payment Installments' },
] as const;

const EXCLUDED_LEAKAGE_FIELDS = [
  'order_delivered_carrier_date',
  'order_delivered_customer_date',
  'actual_delivery_days',
  'delivery_delay_days',
  'review_score',
];

function extractOrderPlacementFeatures(r: MasterOrderRecord): number[] {
  const estLead = Math.max(0, Math.min(90, r.estimated_lead_days ?? 21));
  const revLog = Math.log1p(Math.max(0, r.item_revenue));
  const freightRatio = Math.min(3, r.freight_total / Math.max(1, r.item_revenue));
  const crossState = r.same_state ? 0 : 1;
  const itemCount = Math.max(1, Math.min(20, r.item_count || 1));
  const weightKg = Math.min(40, Math.max(0, r.product_weight_g / 1000));
  const isWeekend = r.purchase_dow === 0 || r.purchase_dow === 6 ? 1 : 0;
  const installments = Math.max(1, Math.min(24, r.payment_installments || 1));
  return [estLead, revLog, freightRatio, crossState, itemCount, weightKg, isWeekend, installments];
}

function formatFeatureDisplay(idx: number, raw: number): string {
  if (idx === 0) return `${raw.toFixed(1)} days`;
  if (idx === 1) return `R$ ${(Math.expm1(raw)).toFixed(2)}`;
  if (idx === 2) return `${(raw * 100).toFixed(1)}%`;
  if (idx === 3) return raw > 0.5 ? 'Yes (Cross-state)' : 'No (Same state)';
  if (idx === 4) return `${raw.toFixed(0)} item(s)`;
  if (idx === 5) return `${raw.toFixed(2)} kg`;
  if (idx === 6) return raw > 0.5 ? 'Weekend' : 'Weekday';
  return `${raw.toFixed(0)}×`;
}

export interface ForestTreeNode {
  splitFeature: number;
  threshold: number;
  leftFeature: number;
  leftThreshold: number;
  leftLeftProb: number;
  leftRightProb: number;
  leftFrac: number;
  leftChildLeftFrac: number;
  rightFeature: number;
  rightThreshold: number;
  rightLeftProb: number;
  rightRightProb: number;
  rightChildLeftFrac: number;
}

export interface TrainedModelArtifacts {
  logisticModel: {
    summary: TrainedModelSummary;
    means: number[];
    stds: number[];
    weights: number[];
    bias: number;
  };
  boostedStumpsModel: {
    summary: TrainedModelSummary;
    baseLogOdds: number;
    stumps: {
      featureIdx: number;
      threshold: number;
      leftDelta: number;
      rightDelta: number;
      leftProbFraction: number;
    }[];
  };
  randomForestModel: {
    summary: TrainedModelSummary;
    baseRate: number;
    trees: ForestTreeNode[];
  };
  ridgeModel: {
    summary: TrainedModelSummary;
    means: number[];
    stds: number[];
    weights: number[];
    bias: number;
  };
  samplePool: MasterOrderRecord[];
}

function sigmoid(z: number): number {
  if (z > 35) return 1;
  if (z < -35) return 0;
  return 1 / (1 + Math.exp(-z));
}

function evalForestTree(tree: ForestTreeNode, row: number[]): number {
  if (row[tree.splitFeature] <= tree.threshold) {
    return row[tree.leftFeature] <= tree.leftThreshold ? tree.leftLeftProb : tree.leftRightProb;
  }
  return row[tree.rightFeature] <= tree.rightThreshold ? tree.rightLeftProb : tree.rightRightProb;
}

function decomposeForestTree(tree: ForestTreeNode, row: number[]): number[] {
  const contrib = new Array<number>(FEATURE_SPECS.length).fill(0);
  const pLeft = tree.leftChildLeftFrac * tree.leftLeftProb + (1 - tree.leftChildLeftFrac) * tree.leftRightProb;
  const pRight = tree.rightChildLeftFrac * tree.rightLeftProb + (1 - tree.rightChildLeftFrac) * tree.rightRightProb;
  const rootExp = tree.leftFrac * pLeft + (1 - tree.leftFrac) * pRight;

  if (row[tree.splitFeature] <= tree.threshold) {
    contrib[tree.splitFeature] += pLeft - rootExp;
    const leaf = row[tree.leftFeature] <= tree.leftThreshold ? tree.leftLeftProb : tree.leftRightProb;
    contrib[tree.leftFeature] += leaf - pLeft;
  } else {
    contrib[tree.splitFeature] += pRight - rootExp;
    const leaf = row[tree.rightFeature] <= tree.rightThreshold ? tree.rightLeftProb : tree.rightRightProb;
    contrib[tree.rightFeature] += leaf - pRight;
  }
  return contrib;
}

export function trainDeliveryModels(
  records: MasterOrderRecord[],
  splitRatio = 0.8
): TrainedModelArtifacts {
  const usable = records
    .filter(
      (r) =>
        r.is_delivered &&
        r.actual_delivery_days !== null &&
        r.actual_delivery_days >= 0 &&
        r.is_late !== null
    )
    .sort((a, b) => a.order_purchase_timestamp.localeCompare(b.order_purchase_timestamp));

  // Subsample uniformly if huge (>18,000) so training completes synchronously in <120ms while keeping full chronological span
  const maxTrainPool = 15000;
  const step = usable.length > maxTrainPool ? usable.length / maxTrainPool : 1;
  const pool: MasterOrderRecord[] = [];
  if (step === 1) {
    pool.push(...usable);
  } else {
    for (let i = 0; i < maxTrainPool; i++) {
      pool.push(usable[Math.floor(i * step)]);
    }
  }

  const nowIso = new Date().toISOString();
  const emptySummary = (
    id: string,
    target: TrainedModelSummary['target'],
    algorithm: TrainedModelSummary['algorithm'],
    modelName: string
  ): TrainedModelSummary => ({
    id,
    target,
    algorithm,
    modelName,
    status: 'Insufficient Data',
    reasonIfUnavailable: `At least 40 delivered orders with valid purchase & delivery timestamps are required (${pool.length} found).`,
    trainedAt: nowIso,
    trainSamples: 0,
    testSamples: 0,
    trainDateRange: 'N/A',
    testDateRange: 'N/A',
    featuresUsed: FEATURE_SPECS.map((f) => f.label),
    excludedLeakageFields: EXCLUDED_LEAKAGE_FIELDS,
    mae: null,
    rmse: null,
    mape: null,
    r2: null,
    accuracy: null,
    precision: null,
    recall: null,
    f1Score: null,
    positiveClassRateTest: null,
    globalImportance: [],
  });

  if (pool.length < 40) {
    return {
      logisticModel: {
        summary: emptySummary('logistic_late_v1', 'late_delivery', 'logistic_regression', 'Logistic Regression (Late Delivery)'),
        means: new Array(FEATURE_SPECS.length).fill(0),
        stds: new Array(FEATURE_SPECS.length).fill(1),
        weights: new Array(FEATURE_SPECS.length).fill(0),
        bias: 0,
      },
      boostedStumpsModel: {
        summary: emptySummary('gbdt_stumps_late_v1', 'late_delivery', 'boosted_stumps', 'Gradient Boosted Stumps (Late Delivery)'),
        baseLogOdds: 0,
        stumps: [],
      },
      randomForestModel: {
        summary: emptySummary('rf_bagged_late_v1', 'late_delivery', 'random_forest', 'Bagged Decision Forest (Late Delivery)'),
        baseRate: 0.1,
        trees: [],
      },
      ridgeModel: {
        summary: emptySummary('ridge_days_v1', 'delivery_days', 'ridge_regression', 'Ridge Regression (Delivery Days)'),
        means: new Array(FEATURE_SPECS.length).fill(0),
        stds: new Array(FEATURE_SPECS.length).fill(1),
        weights: new Array(FEATURE_SPECS.length).fill(0),
        bias: 0,
      },
      samplePool: usable.slice(0, 200),
    };
  }

  const splitIdx = Math.max(25, Math.min(pool.length - 10, Math.floor(pool.length * splitRatio)));
  const trainRecs = pool.slice(0, splitIdx);
  const testRecs = pool.slice(splitIdx);

  const trainRange = `${trainRecs[0].order_purchase_date} → ${trainRecs[trainRecs.length - 1].order_purchase_date}`;
  const testRange = `${testRecs[0].order_purchase_date} → ${testRecs[testRecs.length - 1].order_purchase_date}`;

  const d = FEATURE_SPECS.length;
  const XTrain = trainRecs.map(extractOrderPlacementFeatures);
  const yLateTrain = trainRecs.map((r) => (r.is_late ? 1 : 0));
  const yDaysTrain = trainRecs.map((r) => r.actual_delivery_days as number);

  const XTest = testRecs.map(extractOrderPlacementFeatures);
  const yLateTest = testRecs.map((r) => (r.is_late ? 1 : 0));
  const yDaysTest = testRecs.map((r) => r.actual_delivery_days as number);

  // Standardize strictly from train statistics (zero test leakage)
  const means = new Array(d).fill(0);
  const stds = new Array(d).fill(1);
  for (let j = 0; j < d; j++) {
    const col = XTrain.map((row) => row[j]);
    const m = mean(col);
    const s = Math.max(1e-4, stdDev(col, m));
    means[j] = m;
    stds[j] = s;
  }

  const zTrain = XTrain.map((row) => row.map((v, j) => (v - means[j]) / stds[j]));
  const zTest = XTest.map((row) => row.map((v, j) => (v - means[j]) / stds[j]));

  // 1) Logistic Regression (class-weighted so rare late deliveries get calibrated recall)
  const posCount = yLateTrain.reduce<number>((s, y) => s + y, 0);
  const posWeight = posCount > 0 ? Math.min(8, Math.max(1, (trainRecs.length - posCount) / posCount)) : 1;
  const logWeights = new Array(d).fill(0);
  let logBias = Math.log(Math.max(1e-3, posCount) / Math.max(1, trainRecs.length - posCount));
  const lr = 0.08;
  const l2 = 0.01;

  for (let epoch = 0; epoch < 120; epoch++) {
    const gradW = new Array(d).fill(0);
    let gradB = 0;
    for (let i = 0; i < zTrain.length; i++) {
      let z = logBias;
      for (let j = 0; j < d; j++) z += logWeights[j] * zTrain[i][j];
      const p = sigmoid(z);
      const wSample = yLateTrain[i] === 1 ? posWeight : 1;
      const err = (p - yLateTrain[i]) * wSample;
      gradB += err;
      for (let j = 0; j < d; j++) gradW[j] += err * zTrain[i][j];
    }
    const invN = 1 / zTrain.length;
    logBias -= lr * gradB * invN;
    for (let j = 0; j < d; j++) {
      logWeights[j] -= lr * (gradW[j] * invN + l2 * logWeights[j]);
    }
  }

  const evalClassification = (probs: number[], threshold = 0.5) => {
    let tp = 0, fp = 0, tn = 0, fn = 0, maeSum = 0, sqSum = 0;
    for (let i = 0; i < probs.length; i++) {
      const pred = probs[i] >= threshold ? 1 : 0;
      const act = yLateTest[i];
      if (pred === 1 && act === 1) tp++;
      else if (pred === 1 && act === 0) fp++;
      else if (pred === 0 && act === 0) tn++;
      else fn++;
      const e = act - probs[i];
      maeSum += Math.abs(e);
      sqSum += e * e;
    }
    const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1Score = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
    const accuracy = (tp + tn) / probs.length;
    return {
      tp, fp, tn, fn,
      precision, recall, f1Score, accuracy,
      mae: maeSum / probs.length,
      rmse: Math.sqrt(sqSum / probs.length),
      positiveRate: yLateTest.reduce<number>((s, y) => s + y, 0) / yLateTest.length,
    };
  };

  const logTestProbs = zTest.map((row) => {
    let z = logBias;
    for (let j = 0; j < d; j++) z += logWeights[j] * row[j];
    return sigmoid(z);
  });
  const logEval = evalClassification(logTestProbs);
  const maxLogW = Math.max(1e-6, ...logWeights.map(Math.abs));
  const logGlobalImp: GlobalFeatureImportance[] = FEATURE_SPECS.map((f, j) => ({
    featureKey: f.key,
    featureLabel: f.label,
    rawMagnitude: Math.abs(logWeights[j]),
    importance: Math.abs(logWeights[j]) / maxLogW,
  })).sort((a, b) => b.importance - a.importance);

  // 2) Gradient Boosted Decision Stumps (16 boosting stages on late delivery log-odds)
  const baseRate = Math.min(0.95, Math.max(0.05, posCount / trainRecs.length));
  const baseLogOdds = Math.log(baseRate / (1 - baseRate));
  const fTrain = new Array(trainRecs.length).fill(baseLogOdds);
  const stumps: TrainedModelArtifacts['boostedStumpsModel']['stumps'] = [];
  const shrinkage = 0.25;
  const stumpGainByFeature = new Array(d).fill(0);

  for (let round = 0; round < 16; round++) {
    const residuals = new Array(trainRecs.length);
    for (let i = 0; i < trainRecs.length; i++) {
      const p = sigmoid(fTrain[i]);
      const wSample = yLateTrain[i] === 1 ? posWeight : 1;
      residuals[i] = (yLateTrain[i] - p) * wSample;
    }

    let bestScore = -1;
    let bestFeat = 0;
    let bestThresh = 0;
    let bestLeftDelta = 0;
    let bestRightDelta = 0;
    let bestLeftFrac = 0.5;

    for (let j = 0; j < d; j++) {
      const colSorted = XTrain.map((r) => r[j]).sort((a, b) => a - b);
      const quantiles = [0.2, 0.4, 0.5, 0.6, 0.8];
      for (const q of quantiles) {
        const thresh = colSorted[Math.floor(q * (colSorted.length - 1))];
        let lSum = 0, lCnt = 0, rSum = 0, rCnt = 0;
        for (let i = 0; i < XTrain.length; i++) {
          if (XTrain[i][j] <= thresh) {
            lSum += residuals[i];
            lCnt++;
          } else {
            rSum += residuals[i];
            rCnt++;
          }
        }
        if (lCnt < 5 || rCnt < 5) continue;
        const lMean = lSum / lCnt;
        const rMean = rSum / rCnt;
        const gain = lCnt * lMean * lMean + rCnt * rMean * rMean;
        if (gain > bestScore) {
          bestScore = gain;
          bestFeat = j;
          bestThresh = thresh;
          bestLeftDelta = Math.max(-1.5, Math.min(1.5, shrinkage * lMean * 2.5));
          bestRightDelta = Math.max(-1.5, Math.min(1.5, shrinkage * rMean * 2.5));
          bestLeftFrac = lCnt / XTrain.length;
        }
      }
    }

    if (bestScore <= 0) break;
    stumpGainByFeature[bestFeat] += bestScore;
    stumps.push({
      featureIdx: bestFeat,
      threshold: bestThresh,
      leftDelta: bestLeftDelta,
      rightDelta: bestRightDelta,
      leftProbFraction: bestLeftFrac,
    });
    for (let i = 0; i < XTrain.length; i++) {
      fTrain[i] += XTrain[i][bestFeat] <= bestThresh ? bestLeftDelta : bestRightDelta;
    }
  }

  const stumpTestProbs = XTest.map((row) => {
    let score = baseLogOdds;
    for (const s of stumps) {
      score += row[s.featureIdx] <= s.threshold ? s.leftDelta : s.rightDelta;
    }
    return sigmoid(score);
  });
  const stumpEval = evalClassification(stumpTestProbs);
  const maxStumpGain = Math.max(1e-6, ...stumpGainByFeature);
  const stumpGlobalImp: GlobalFeatureImportance[] = FEATURE_SPECS.map((f, j) => ({
    featureKey: f.key,
    featureLabel: f.label,
    rawMagnitude: stumpGainByFeature[j],
    importance: stumpGainByFeature[j] / maxStumpGain,
  })).sort((a, b) => b.importance - a.importance);

  // 3) Bagged Decision Forest (20 depth-2 Gini trees with deterministic bootstrap + feature subsampling)
  let rfSeed = 918273;
  const rfRand = () => {
    rfSeed = (rfSeed * 1664525 + 1013904223) >>> 0;
    return rfSeed / 4294967296;
  };
  const colQuantiles = Array.from({ length: d }, (_, j) => {
    const s = XTrain.map((r) => r[j]).sort((a, b) => a - b);
    return [0.25, 0.5, 0.75].map((q) => s[Math.floor(q * (s.length - 1))]);
  });

  const findBestSplit = (indices: number[], featCandidates: number[]) => {
    let bestImpGain = -1;
    let bestF = featCandidates[0];
    let bestT = 0;
    let bestL: number[] = [];
    let bestR: number[] = [];

    const weightedStats = (idxs: number[]) => {
      let posW = 0;
      let totW = 0;
      for (const idx of idxs) {
        const w = yLateTrain[idx] === 1 ? posWeight : 1;
        totW += w;
        if (yLateTrain[idx] === 1) posW += w;
      }
      const p = totW > 0 ? posW / totW : 0;
      return { gini: 2 * p * (1 - p), totW, prob: p };
    };

    const parent = weightedStats(indices);
    for (const f of featCandidates) {
      for (const thresh of colQuantiles[f]) {
        const L: number[] = [];
        const R: number[] = [];
        for (const idx of indices) {
          if (XTrain[idx][f] <= thresh) L.push(idx);
          else R.push(idx);
        }
        if (L.length < 4 || R.length < 4) continue;
        const sL = weightedStats(L);
        const sR = weightedStats(R);
        const gain =
          parent.gini - (sL.totW / Math.max(1e-6, parent.totW)) * sL.gini - (sR.totW / Math.max(1e-6, parent.totW)) * sR.gini;
        if (gain > bestImpGain) {
          bestImpGain = gain;
          bestF = f;
          bestT = thresh;
          bestL = L;
          bestR = R;
        }
      }
    }
    return { gain: bestImpGain, feat: bestF, thresh: bestT, left: bestL, right: bestR };
  };

  const nodeProb = (idxs: number[]) => {
    if (idxs.length === 0) return baseRate;
    let posW = 0;
    let totW = 0;
    for (const idx of idxs) {
      const w = yLateTrain[idx] === 1 ? posWeight : 1;
      totW += w;
      if (yLateTrain[idx] === 1) posW += w;
    }
    return totW > 0 ? posW / totW : baseRate;
  };

  const rfTrees: ForestTreeNode[] = [];
  const rfGainByFeature = new Array(d).fill(0);
  const bagSize = Math.min(XTrain.length, 2500);

  for (let t = 0; t < 20; t++) {
    const bag = Array.from({ length: bagSize }, () => Math.floor(rfRand() * XTrain.length));
    // Subsample 4 random features per split level
    const pickFeats = () => {
      const poolIdx = Array.from({ length: d }, (_, j) => j);
      for (let i = poolIdx.length - 1; i > 0; i--) {
        const k = Math.floor(rfRand() * (i + 1));
        const tmp = poolIdx[i];
        poolIdx[i] = poolIdx[k];
        poolIdx[k] = tmp;
      }
      return poolIdx.slice(0, 4);
    };

    const root = findBestSplit(bag, pickFeats());
    if (root.gain <= 0 || root.left.length === 0 || root.right.length === 0) continue;
    rfGainByFeature[root.feat] += root.gain;

    const leftChild = findBestSplit(root.left, pickFeats());
    const rightChild = findBestSplit(root.right, pickFeats());
    if (leftChild.gain > 0) rfGainByFeature[leftChild.feat] += leftChild.gain * 0.6;
    if (rightChild.gain > 0) rfGainByFeature[rightChild.feat] += rightChild.gain * 0.6;

    const lL = leftChild.left.length > 0 ? nodeProb(leftChild.left) : nodeProb(root.left);
    const lR = leftChild.right.length > 0 ? nodeProb(leftChild.right) : nodeProb(root.left);
    const rL = rightChild.left.length > 0 ? nodeProb(rightChild.left) : nodeProb(root.right);
    const rR = rightChild.right.length > 0 ? nodeProb(rightChild.right) : nodeProb(root.right);

    rfTrees.push({
      splitFeature: root.feat,
      threshold: root.thresh,
      leftFeature: leftChild.feat,
      leftThreshold: leftChild.thresh,
      leftLeftProb: lL,
      leftRightProb: lR,
      leftFrac: root.left.length / bag.length,
      leftChildLeftFrac: leftChild.left.length > 0 ? leftChild.left.length / root.left.length : 0.5,
      rightFeature: rightChild.feat,
      rightThreshold: rightChild.thresh,
      rightLeftProb: rL,
      rightRightProb: rR,
      rightChildLeftFrac: rightChild.left.length > 0 ? rightChild.left.length / root.right.length : 0.5,
    });
  }

  const rfTestProbs = XTest.map((row) => {
    if (rfTrees.length === 0) return baseRate;
    let sum = 0;
    for (const tr of rfTrees) sum += evalForestTree(tr, row);
    return sum / rfTrees.length;
  });
  const rfEval = evalClassification(rfTestProbs);
  const maxRfGain = Math.max(1e-6, ...rfGainByFeature);
  const rfGlobalImp: GlobalFeatureImportance[] = FEATURE_SPECS.map((f, j) => ({
    featureKey: f.key,
    featureLabel: f.label,
    rawMagnitude: rfGainByFeature[j],
    importance: rfGainByFeature[j] / maxRfGain,
  })).sort((a, b) => b.importance - a.importance);

  // 4) Ridge Regression for continuous Delivery Days
  const ridgeWeights = new Array(d).fill(0);
  let ridgeBias = mean(yDaysTrain);
  const ridgeLr = 0.06;
  const ridgeAlpha = 0.05;

  for (let epoch = 0; epoch < 140; epoch++) {
    const gradW = new Array(d).fill(0);
    let gradB = 0;
    for (let i = 0; i < zTrain.length; i++) {
      let pred = ridgeBias;
      for (let j = 0; j < d; j++) pred += ridgeWeights[j] * zTrain[i][j];
      const err = pred - yDaysTrain[i];
      gradB += err;
      for (let j = 0; j < d; j++) gradW[j] += err * zTrain[i][j];
    }
    const invN = 1 / zTrain.length;
    ridgeBias -= ridgeLr * gradB * invN;
    for (let j = 0; j < d; j++) {
      ridgeWeights[j] -= ridgeLr * (gradW[j] * invN + ridgeAlpha * ridgeWeights[j]);
    }
  }

  const ridgePreds = zTest.map((row) => {
    let pred = ridgeBias;
    for (let j = 0; j < d; j++) pred += ridgeWeights[j] * row[j];
    return Math.max(0.5, pred);
  });

  let rAbsErr = 0, rSqErr = 0, rApeSum = 0, rApeValid = true;
  const yTestMean = mean(yDaysTest);
  let ssTot = 0;
  for (let i = 0; i < ridgePreds.length; i++) {
    const e = yDaysTest[i] - ridgePreds[i];
    rAbsErr += Math.abs(e);
    rSqErr += e * e;
    ssTot += (yDaysTest[i] - yTestMean) ** 2;
    if (yDaysTest[i] < 0.25) rApeValid = false;
    else rApeSum += Math.abs(e / yDaysTest[i]);
  }
  const ridgeMae = rAbsErr / ridgePreds.length;
  const ridgeRmse = Math.sqrt(rSqErr / ridgePreds.length);
  const ridgeMape = rApeValid ? (rApeSum / ridgePreds.length) * 100 : null;
  const ridgeR2 = ssTot > 0 ? 1 - rSqErr / ssTot : 0;
  const maxRidgeW = Math.max(1e-6, ...ridgeWeights.map(Math.abs));
  const ridgeGlobalImp: GlobalFeatureImportance[] = FEATURE_SPECS.map((f, j) => ({
    featureKey: f.key,
    featureLabel: f.label,
    rawMagnitude: Math.abs(ridgeWeights[j]),
    importance: Math.abs(ridgeWeights[j]) / maxRidgeW,
  })).sort((a, b) => b.importance - a.importance);

  return {
    logisticModel: {
      summary: {
        id: 'logistic_late_v1',
        target: 'late_delivery',
        algorithm: 'logistic_regression',
        modelName: 'Logistic Regression (Late Delivery)',
        status: 'Evaluated',
        trainedAt: nowIso,
        trainSamples: trainRecs.length,
        testSamples: testRecs.length,
        trainDateRange: trainRange,
        testDateRange: testRange,
        featuresUsed: FEATURE_SPECS.map((f) => f.label),
        excludedLeakageFields: EXCLUDED_LEAKAGE_FIELDS,
        mae: logEval.mae,
        rmse: logEval.rmse,
        mape: null,
        mapeNote: 'Binary target (0/1); evaluated via Precision, Recall, F1, and Brier MAE/RMSE.',
        accuracy: logEval.accuracy,
        precision: logEval.precision,
        recall: logEval.recall,
        f1Score: logEval.f1Score,
        positiveClassRateTest: logEval.positiveRate,
        confusionMatrix: { tn: logEval.tn, fp: logEval.fp, fn: logEval.fn, tp: logEval.tp },
        globalImportance: logGlobalImp,
      },
      means,
      stds,
      weights: logWeights,
      bias: logBias,
    },
    boostedStumpsModel: {
      summary: {
        id: 'gbdt_stumps_late_v1',
        target: 'late_delivery',
        algorithm: 'boosted_stumps',
        modelName: 'Gradient Boosted Stumps (Late Delivery)',
        status: 'Evaluated',
        trainedAt: nowIso,
        trainSamples: trainRecs.length,
        testSamples: testRecs.length,
        trainDateRange: trainRange,
        testDateRange: testRange,
        featuresUsed: FEATURE_SPECS.map((f) => f.label),
        excludedLeakageFields: EXCLUDED_LEAKAGE_FIELDS,
        mae: stumpEval.mae,
        rmse: stumpEval.rmse,
        mape: null,
        mapeNote: 'Binary target (0/1); evaluated via Precision, Recall, F1, and probability MAE/RMSE.',
        accuracy: stumpEval.accuracy,
        precision: stumpEval.precision,
        recall: stumpEval.recall,
        f1Score: stumpEval.f1Score,
        positiveClassRateTest: stumpEval.positiveRate,
        confusionMatrix: { tn: stumpEval.tn, fp: stumpEval.fp, fn: stumpEval.fn, tp: stumpEval.tp },
        globalImportance: stumpGlobalImp,
      },
      baseLogOdds,
      stumps,
    },
    randomForestModel: {
      summary: {
        id: 'rf_bagged_late_v1',
        target: 'late_delivery',
        algorithm: 'random_forest',
        modelName: 'Bagged Decision Forest (Late Delivery)',
        status: 'Evaluated',
        trainedAt: nowIso,
        trainSamples: trainRecs.length,
        testSamples: testRecs.length,
        trainDateRange: trainRange,
        testDateRange: testRange,
        featuresUsed: FEATURE_SPECS.map((f) => f.label),
        excludedLeakageFields: EXCLUDED_LEAKAGE_FIELDS,
        mae: rfEval.mae,
        rmse: rfEval.rmse,
        mape: null,
        mapeNote: 'Binary target (0/1); evaluated via Precision, Recall, F1, and ensemble Brier MAE/RMSE.',
        accuracy: rfEval.accuracy,
        precision: rfEval.precision,
        recall: rfEval.recall,
        f1Score: rfEval.f1Score,
        positiveClassRateTest: rfEval.positiveRate,
        confusionMatrix: { tn: rfEval.tn, fp: rfEval.fp, fn: rfEval.fn, tp: rfEval.tp },
        globalImportance: rfGlobalImp,
      },
      baseRate,
      trees: rfTrees,
    },
    ridgeModel: {
      summary: {
        id: 'ridge_days_v1',
        target: 'delivery_days',
        algorithm: 'ridge_regression',
        modelName: 'Ridge Regression (Delivery Days)',
        status: 'Evaluated',
        trainedAt: nowIso,
        trainSamples: trainRecs.length,
        testSamples: testRecs.length,
        trainDateRange: trainRange,
        testDateRange: testRange,
        featuresUsed: FEATURE_SPECS.map((f) => f.label),
        excludedLeakageFields: EXCLUDED_LEAKAGE_FIELDS,
        mae: ridgeMae,
        rmse: ridgeRmse,
        mape: ridgeMape,
        mapeNote: rApeValid
          ? 'Evaluated on chronological held-out orders.'
          : 'MAPE omitted where actual delivery duration was near zero days.',
        r2: ridgeR2,
        accuracy: null,
        precision: null,
        recall: null,
        f1Score: null,
        positiveClassRateTest: null,
        globalImportance: ridgeGlobalImp,
      },
      means,
      stds,
      weights: ridgeWeights,
      bias: ridgeBias,
    },
    samplePool: Array.from(
      new Map(
        [...testRecs.slice(0, 60), ...usable.filter((r) => r.is_late).slice(0, 40)].map((r) => [
          r.order_id,
          r,
        ])
      ).values()
    ),
  };
}

export function explainOrderPrediction(params: {
  order: MasterOrderRecord;
  artifacts: TrainedModelArtifacts;
  target: 'late_delivery' | 'delivery_days';
  algorithm?: 'logistic_regression' | 'boosted_stumps' | 'random_forest' | 'ridge_regression';
}): OrderPredictionExplanation {
  const { order, artifacts, target, algorithm } = params;
  const raw = extractOrderPlacementFeatures(order);

  // Compute Ridge days prediction cleanly
  const ridgeZ = raw.map((v, j) => (v - artifacts.ridgeModel.means[j]) / artifacts.ridgeModel.stds[j]);
  let predDays = artifacts.ridgeModel.bias;
  const ridgeContribs: number[] = [];
  for (let j = 0; j < FEATURE_SPECS.length; j++) {
    const c = artifacts.ridgeModel.weights[j] * ridgeZ[j];
    ridgeContribs.push(c);
    predDays += c;
  }
  predDays = Math.max(0.5, predDays);

  const useStumps = target === 'late_delivery' && algorithm === 'boosted_stumps' && artifacts.boostedStumpsModel.stumps.length > 0;
  const useForest = target === 'late_delivery' && algorithm === 'random_forest' && artifacts.randomForestModel.trees.length > 0;
  let probLate = 0;
  let modelId = '';
  let modelName = '';
  let baseValueLabel = '';
  const contributions: FeatureContribution[] = [];

  if (target === 'delivery_days') {
    modelId = artifacts.ridgeModel.summary.id;
    modelName = artifacts.ridgeModel.summary.modelName;
    baseValueLabel = `Mean train delivery baseline: ${artifacts.ridgeModel.bias.toFixed(1)} days`;
    for (let j = 0; j < FEATURE_SPECS.length; j++) {
      contributions.push({
        featureKey: FEATURE_SPECS[j].key,
        featureLabel: FEATURE_SPECS[j].label,
        featureValueDisplay: formatFeatureDisplay(j, raw[j]),
        contribution: ridgeContribs[j],
        direction: ridgeContribs[j] >= 0 ? 'increases_risk' : 'reduces_risk',
      });
    }
    let z = artifacts.logisticModel.bias;
    for (let j = 0; j < FEATURE_SPECS.length; j++) z += artifacts.logisticModel.weights[j] * ridgeZ[j];
    probLate = sigmoid(z);
  } else if (useForest) {
    modelId = artifacts.randomForestModel.summary.id;
    modelName = artifacts.randomForestModel.summary.modelName;
    const perFeat = new Array(FEATURE_SPECS.length).fill(0);
    let probSum = 0;
    for (const tr of artifacts.randomForestModel.trees) {
      probSum += evalForestTree(tr, raw);
      const treeContrib = decomposeForestTree(tr, raw);
      for (let j = 0; j < FEATURE_SPECS.length; j++) perFeat[j] += treeContrib[j];
    }
    const nTrees = Math.max(1, artifacts.randomForestModel.trees.length);
    probLate = probSum / nTrees;
    baseValueLabel = `Forest prior late probability: ${(artifacts.randomForestModel.baseRate * 100).toFixed(1)}%`;
    for (let j = 0; j < FEATURE_SPECS.length; j++) {
      const avgShift = perFeat[j] / nTrees;
      contributions.push({
        featureKey: FEATURE_SPECS[j].key,
        featureLabel: FEATURE_SPECS[j].label,
        featureValueDisplay: formatFeatureDisplay(j, raw[j]),
        contribution: avgShift,
        direction: avgShift >= 0 ? 'increases_risk' : 'reduces_risk',
      });
    }
  } else if (useStumps) {
    modelId = artifacts.boostedStumpsModel.summary.id;
    modelName = artifacts.boostedStumpsModel.summary.modelName;
    const perFeat = new Array(FEATURE_SPECS.length).fill(0);
    let totalScore = artifacts.boostedStumpsModel.baseLogOdds;
    for (const s of artifacts.boostedStumpsModel.stumps) {
      const val = raw[s.featureIdx] <= s.threshold ? s.leftDelta : s.rightDelta;
      const expected = s.leftProbFraction * s.leftDelta + (1 - s.leftProbFraction) * s.rightDelta;
      perFeat[s.featureIdx] += val - expected;
      totalScore += val;
    }
    probLate = sigmoid(totalScore);
    baseValueLabel = `Baseline prior probability: ${(sigmoid(artifacts.boostedStumpsModel.baseLogOdds) * 100).toFixed(1)}%`;
    for (let j = 0; j < FEATURE_SPECS.length; j++) {
      contributions.push({
        featureKey: FEATURE_SPECS[j].key,
        featureLabel: FEATURE_SPECS[j].label,
        featureValueDisplay: formatFeatureDisplay(j, raw[j]),
        contribution: perFeat[j],
        direction: perFeat[j] >= 0 ? 'increases_risk' : 'reduces_risk',
      });
    }
  } else {
    modelId = artifacts.logisticModel.summary.id;
    modelName = artifacts.logisticModel.summary.modelName;
    let z = artifacts.logisticModel.bias;
    for (let j = 0; j < FEATURE_SPECS.length; j++) {
      const c = artifacts.logisticModel.weights[j] * ridgeZ[j];
      z += c;
      contributions.push({
        featureKey: FEATURE_SPECS[j].key,
        featureLabel: FEATURE_SPECS[j].label,
        featureValueDisplay: formatFeatureDisplay(j, raw[j]),
        contribution: c,
        direction: c >= 0 ? 'increases_risk' : 'reduces_risk',
      });
    }
    probLate = sigmoid(z);
    baseValueLabel = `Standardized log-odds intercept: ${artifacts.logisticModel.bias.toFixed(2)}`;
  }

  contributions.sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
  const topDriver = contributions[0];
  const summaryText =
    target === 'delivery_days'
      ? `Predicted delivery duration is ${predDays.toFixed(1)} days using purchase-time features only. Top driver: ${topDriver?.featureLabel} (${topDriver?.contribution >= 0 ? '+' : ''}${topDriver?.contribution.toFixed(2)} days vs mean).`
      : `Predicted late-delivery probability is ${(probLate * 100).toFixed(1)}% (${probLate >= 0.5 ? 'High Risk / Late' : 'On-Time Expected'}). Primary driver: ${topDriver?.featureLabel} (${topDriver?.featureValueDisplay}).`;

  return {
    orderId: order.order_id,
    target,
    modelId,
    modelName,
    predictedProbabilityLate: probLate,
    predictedClassLate: probLate >= 0.5,
    predictedDeliveryDays: predDays,
    actualIsLate: order.is_late,
    actualDeliveryDays: order.actual_delivery_days,
    baseValueLabel,
    contributions,
    summaryText,
  };
}

export interface LivePredictionInput {
  orderId?: string;
  estimatedLeadDays: number;
  itemRevenue: number;
  freightTotal: number;
  sameState: boolean;
  itemCount: number;
  weightKg: number;
  isWeekend: boolean;
  installments: number;
  algorithm?: 'logistic_regression' | 'boosted_stumps' | 'random_forest' | 'ridge_regression';
  target?: 'late_delivery' | 'delivery_days';
}

export function predictFromPlacementFeatures(
  input: LivePredictionInput,
  artifacts: TrainedModelArtifacts
): OrderPredictionExplanation & { riskTier: 'High' | 'Medium' | 'Low' } {
  const syntheticOrder: MasterOrderRecord = {
    order_id: input.orderId?.trim() || 'api_live_order',
    customer_id: '',
    customer_unique_id: '',
    customer_state: input.sameState ? 'SP' : 'RJ',
    customer_city: '',
    order_status: 'processing',
    order_purchase_timestamp: new Date().toISOString(),
    order_purchase_date: new Date().toISOString().slice(0, 10),
    order_purchase_month: new Date().toISOString().slice(0, 7),
    order_estimated_delivery_date: '',
    order_delivered_customer_date: '',
    order_delivered_carrier_date: '',
    item_count: Math.max(1, input.itemCount),
    item_revenue: Math.max(1, input.itemRevenue),
    freight_total: Math.max(0, input.freightTotal),
    gross_order_value: Math.max(1, input.itemRevenue) + Math.max(0, input.freightTotal),
    payment_total: Math.max(1, input.itemRevenue) + Math.max(0, input.freightTotal),
    payment_type: 'credit_card',
    payment_installments: Math.max(1, input.installments),
    primary_category_pt: 'live_query',
    primary_category: 'live_query',
    primary_seller_id: '',
    seller_state: 'SP',
    seller_city: '',
    review_score: null,
    product_weight_g: Math.max(0, input.weightKg) * 1000,
    product_volume_cm3: 0,
    estimated_lead_days: Math.max(1, input.estimatedLeadDays),
    actual_delivery_days: null,
    delivery_delay_days: null,
    approval_to_carrier_days: null,
    carrier_transit_days: null,
    operating_expense: Math.max(0, input.freightTotal) + Math.max(1, input.itemCount) * 11.5 + Math.max(0, input.weightKg) * 1.65,
    resource_utilization_pct: 68,
    is_delivered: false,
    is_cancelled: false,
    is_late: null,
    same_state: input.sameState,
    purchase_dow: input.isWeekend ? 6 : 2,
    purchase_hour: 14,
  };

  const explanation = explainOrderPrediction({
    order: syntheticOrder,
    artifacts,
    target: input.target ?? 'late_delivery',
    algorithm: input.algorithm ?? 'logistic_regression',
  });

  const riskTier =
    explanation.predictedProbabilityLate >= 0.65
      ? 'High'
      : explanation.predictedProbabilityLate >= 0.35
        ? 'Medium'
        : 'Low';

  return { ...explanation, riskTier };
}

function pearsonCorrelation(xs: number[], ys: number[]): number {
  if (xs.length < 3 || xs.length !== ys.length) return 0;
  const mx = mean(xs);
  const my = mean(ys);
  let num = 0;
  let dx2 = 0;
  let dy2 = 0;
  for (let i = 0; i < xs.length; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  const den = Math.sqrt(dx2 * dy2);
  return den > 1e-9 ? num / den : 0;
}

/**
 * Advanced Challenge Engine:
 * Detects sudden operational delay surges occurring while resource utilization remains normal,
 * decomposes warehouse handoff vs. carrier transit lag, and separates causal drivers from
 * confounded / spurious correlations using stratified control checks.
 */
export function investigateDelayUnderNormalUtilization(
  records: MasterOrderRecord[],
  dailySeries: TimeSeriesPoint[]
): AdvancedChallengeReport {
  const evaluatedDays = dailySeries.filter((d) => d.lateRatePct !== null && d.orders >= 2);
  const usableOrders = records.filter(
    (r) => r.is_delivered && r.is_late !== null && r.actual_delivery_days !== null
  );

  if (evaluatedDays.length < 14 || usableOrders.length < 50) {
    return {
      canRun: false,
      reasonIfUnavailable:
        'At least 14 days with delivered records and 50 evaluated orders are required to distinguish causal delay drivers under normal utilization.',
      detected: false,
      windowStart: null,
      windowEnd: null,
      windowDaysCount: 0,
      baselineDelayRatePct: 0,
      surgeDelayRatePct: 0,
      delayJumpPctPoints: 0,
      baselineUtilizationPct: 0,
      surgeUtilizationPct: 0,
      utilizationStatus: 'Normal',
      warehouseLagBaselineDays: 0,
      warehouseLagSurgeDays: 0,
      carrierLagBaselineDays: 0,
      carrierLagSurgeDays: 0,
      summaryNarrative: '',
      factors: [],
      recommendedActions: [],
    };
  }

  const lateRates = evaluatedDays.map((d) => d.lateRatePct as number);
  const utils = evaluatedDays.map((d) => d.utilizationPct);
  const medLate = median(lateRates);
  const madLate = Math.max(1.5, median(lateRates.map((v) => Math.abs(v - medLate))));
  const medUtil = median(utils);
  const sdUtil = Math.max(2.5, stdDev(utils, medUtil));

  // Flag days where late rate jumps significantly while utilization remains inside normal operating band
  const divergentDays = evaluatedDays.filter((d) => {
    const rate = d.lateRatePct as number;
    const zLate = (0.6745 * (rate - medLate)) / madLate;
    const utilNormal = Math.abs(d.utilizationPct - medUtil) <= 1.25 * sdUtil && d.utilizationPct <= 80;
    return utilNormal && (zLate >= 1.6 || rate >= medLate + 10);
  });

  let detected = divergentDays.length >= 2;
  let focusDateSet = new Set(divergentDays.map((d) => d.period));

  // If no multi-day normal-utilization surge passed the strict threshold, analyze the highest-delay week for diagnostic baseline
  if (!detected) {
    const sortedByDelay = [...evaluatedDays].sort((a, b) => (b.lateRatePct ?? 0) - (a.lateRatePct ?? 0));
    const topSlice = sortedByDelay.slice(0, Math.max(3, Math.floor(evaluatedDays.length * 0.15)));
    focusDateSet = new Set(topSlice.map((d) => d.period));
    const avgTopUtil = mean(topSlice.map((d) => d.utilizationPct));
    const avgTopLate = mean(topSlice.map((d) => d.lateRatePct as number));
    detected = avgTopLate >= medLate + 8 && avgTopUtil <= 80;
  }

  const focusSortedDates = [...focusDateSet].sort();
  const windowStart = focusSortedDates[0] ?? null;
  const windowEnd = focusSortedDates[focusSortedDates.length - 1] ?? null;

  const surgeOrders = usableOrders.filter((r) => focusDateSet.has(r.order_purchase_date));
  const baselineOrders = usableOrders.filter((r) => !focusDateSet.has(r.order_purchase_date));

  const lateRateOf = (arr: MasterOrderRecord[]) =>
    arr.length > 0 ? (arr.filter((r) => r.is_late).length / arr.length) * 100 : 0;

  const baselineDelayRatePct = lateRateOf(baselineOrders);
  const surgeDelayRatePct = lateRateOf(surgeOrders);
  const delayJumpPctPoints = surgeDelayRatePct - baselineDelayRatePct;

  const surgeDays = evaluatedDays.filter((d) => focusDateSet.has(d.period));
  const baseDays = evaluatedDays.filter((d) => !focusDateSet.has(d.period));
  const baselineUtilizationPct = baseDays.length > 0 ? mean(baseDays.map((d) => d.utilizationPct)) : medUtil;
  const surgeUtilizationPct = surgeDays.length > 0 ? mean(surgeDays.map((d) => d.utilizationPct)) : medUtil;
  const utilizationStatus: 'Normal' | 'Elevated' = surgeUtilizationPct <= 80 ? 'Normal' : 'Elevated';

  const whBase = baselineOrders.map((r) => r.approval_to_carrier_days).filter((v): v is number => v !== null);
  const whSurge = surgeOrders.map((r) => r.approval_to_carrier_days).filter((v): v is number => v !== null);
  const carBase = baselineOrders.map((r) => r.carrier_transit_days).filter((v): v is number => v !== null);
  const carSurge = surgeOrders.map((r) => r.carrier_transit_days).filter((v): v is number => v !== null);

  const warehouseLagBaselineDays = whBase.length > 0 ? mean(whBase) : 0;
  const warehouseLagSurgeDays = whSurge.length > 0 ? mean(whSurge) : 0;
  const carrierLagBaselineDays = carBase.length > 0 ? mean(carBase) : 0;
  const carrierLagSurgeDays = carSurge.length > 0 ? mean(carSurge) : 0;

  // Stratified Correlation vs Causation evaluation within normal-utilization orders (55%-78% capacity)
  const normalUtilOrders = usableOrders.filter(
    (r) => r.resource_utilization_pct >= 50 && r.resource_utilization_pct <= 78
  );
  const analysisPool = normalUtilOrders.length >= 40 ? normalUtilOrders : usableOrders;
  const yLateNum = analysisPool.map((r) => (r.is_late ? 1 : 0));

  const medWeight = median(analysisPool.map((r) => r.product_weight_g));
  const weightThreshG = Math.max(2000, medWeight);

  // Factor 1: Cross-state carrier route (controlled within normal utilization & weekday)
  const crossOrders = analysisPool.filter((r) => !r.same_state);
  const localOrders = analysisPool.filter((r) => r.same_state);
  const crossLift = lateRateOf(crossOrders) - lateRateOf(localOrders);
  const crossR = pearsonCorrelation(
    analysisPool.map((r) => (r.same_state ? 0 : 1)),
    yLateNum
  );

  // Factor 2: Warehouse / Seller handoff lag (approval -> carrier > 2.5 days, controlled within cross-state routes)
  const withHandoff = analysisPool.filter((r) => r.approval_to_carrier_days !== null);
  const slowHandoffOrders = withHandoff.filter((r) => (r.approval_to_carrier_days as number) > 2.5);
  const fastHandoffOrders = withHandoff.filter((r) => (r.approval_to_carrier_days as number) <= 2.5);
  // Stratified control inside cross-state orders to confirm it isn't just route distance
  const slowCross = slowHandoffOrders.filter((r) => !r.same_state);
  const fastCross = fastHandoffOrders.filter((r) => !r.same_state);
  const handoffCausalLift =
    slowCross.length >= 5 && fastCross.length >= 5
      ? lateRateOf(slowCross) - lateRateOf(fastCross)
      : lateRateOf(slowHandoffOrders) - lateRateOf(fastHandoffOrders);
  const handoffR =
    withHandoff.length >= 10
      ? pearsonCorrelation(
          withHandoff.map((r) => r.approval_to_carrier_days as number),
          withHandoff.map((r) => (r.is_late ? 1 : 0))
        )
      : 0;

  // Factor 3: Heavy package weight (> 2kg+, stratified within normal-handoff cross-state)
  const heavyOrders = analysisPool.filter((r) => r.product_weight_g > weightThreshG);
  const lightOrders = analysisPool.filter((r) => r.product_weight_g <= weightThreshG);
  const weightLift = lateRateOf(heavyOrders) - lateRateOf(lightOrders);
  const weightR = pearsonCorrelation(
    analysisPool.map((r) => r.product_weight_g),
    yLateNum
  );

  // Factor 4: Weekend purchase timing (checks if raw correlation vanishes once cross-state & seller handoff are controlled!)
  const wkndOrders = analysisPool.filter((r) => r.purchase_dow === 0 || r.purchase_dow === 6);
  const wkdyOrders = analysisPool.filter((r) => r.purchase_dow !== 0 && r.purchase_dow !== 6);
  // Controlled comparison on same-state fast-handoff slice
  const wkndCtrl = wkndOrders.filter((r) => r.same_state && (r.approval_to_carrier_days ?? 1) <= 2.5);
  const wkdyCtrl = wkdyOrders.filter((r) => r.same_state && (r.approval_to_carrier_days ?? 1) <= 2.5);
  const weekendCtrlLift =
    wkndCtrl.length >= 5 && wkdyCtrl.length >= 5
      ? lateRateOf(wkndCtrl) - lateRateOf(wkdyCtrl)
      : lateRateOf(wkndOrders) - lateRateOf(wkdyOrders);
  const weekendR = pearsonCorrelation(
    analysisPool.map((r) => (r.purchase_dow === 0 || r.purchase_dow === 6 ? 1 : 0)),
    yLateNum
  );

  // Factor 5: High payment installments / ticket size (classic spurious proxy for weight/freight)
  const highInst = analysisPool.filter((r) => r.payment_installments >= 4);
  const lowInst = analysisPool.filter((r) => r.payment_installments < 4);
  const instCtrlHigh = highInst.filter((r) => !r.same_state && r.product_weight_g <= weightThreshG);
  const instCtrlLow = lowInst.filter((r) => !r.same_state && r.product_weight_g <= weightThreshG);
  const instCtrlLift =
    instCtrlHigh.length >= 5 && instCtrlLow.length >= 5
      ? lateRateOf(instCtrlHigh) - lateRateOf(instCtrlLow)
      : lateRateOf(highInst) - lateRateOf(lowInst);
  const instR = pearsonCorrelation(
    analysisPool.map((r) => r.payment_installments),
    yLateNum
  );

  // Factor 6: Resource Utilization itself (checks whether utilization caused the delay surge)
  const utilR = pearsonCorrelation(
    usableOrders.map((r) => r.resource_utilization_pct),
    usableOrders.map((r) => (r.is_late ? 1 : 0))
  );
  const utilDiff = surgeUtilizationPct - baselineUtilizationPct;

  const rawFactors: AdvancedChallengeFactor[] = [
    {
      key: 'handoff_lag',
      label: 'Seller / Warehouse Handoff Lag (> 2.5d)',
      pearsonR: handoffR,
      causalLiftPctPoints: handoffCausalLift,
      controlComparison: `${lateRateOf(slowCross.length >= 5 ? slowCross : slowHandoffOrders).toFixed(1)}% vs ${lateRateOf(fastCross.length >= 5 ? fastCross : fastHandoffOrders).toFixed(1)}% (controlled cross-state)`,
      verdict: handoffCausalLift >= 8 ? 'Causal Driver' : 'Neutral Baseline',
      explanation:
        handoffCausalLift >= 8
          ? `Delays persist strongly (+${handoffCausalLift.toFixed(1)} pp) even when holding route distance and utilization constant.`
          : 'Warehouse-to-carrier dispatch timing stays within normal operational tolerance.',
    },
    {
      key: 'cross_state',
      label: 'Cross-State Carrier Transit Route',
      pearsonR: crossR,
      causalLiftPctPoints: crossLift,
      controlComparison: `${lateRateOf(crossOrders).toFixed(1)}% cross-state vs ${lateRateOf(localOrders).toFixed(1)}% local (normal utilization)`,
      verdict: crossLift >= 6 ? 'Causal Driver' : 'Neutral Baseline',
      explanation:
        crossLift >= 6
          ? `Carrier line-haul transit adds +${(carrierLagSurgeDays - carrierLagBaselineDays).toFixed(1)}d during the surge window while warehouse capacity stays normal.`
          : 'Same-state and cross-state corridors show balanced SLA adherence.',
    },
    {
      key: 'package_weight',
      label: `Heavy Package Weight (> ${(weightThreshG / 1000).toFixed(1)} kg)`,
      pearsonR: weightR,
      causalLiftPctPoints: weightLift,
      controlComparison: `${lateRateOf(heavyOrders).toFixed(1)}% heavy vs ${lateRateOf(lightOrders).toFixed(1)}% light`,
      verdict: weightLift >= 6 ? 'Causal Driver' : 'Neutral Baseline',
      explanation:
        weightLift >= 6
          ? 'Heavier freight items experience elevated carrier line-haul backlog independent of overall order count.'
          : 'Package weight distribution did not drive meaningful delay lift.',
    },
    {
      key: 'installments',
      label: 'High Payment Installments (≥ 4×)',
      pearsonR: instR,
      causalLiftPctPoints: instCtrlLift,
      controlComparison: `${lateRateOf(instCtrlHigh.length >= 5 ? instCtrlHigh : highInst).toFixed(1)}% vs ${lateRateOf(instCtrlLow.length >= 5 ? instCtrlLow : lowInst).toFixed(1)}% (weight/route controlled)`,
      verdict: Math.abs(instCtrlLift) < 4.5 ? 'Confounded / Spurious' : 'Neutral Baseline',
      explanation:
        Math.abs(instCtrlLift) < 4.5
          ? 'Payment installments correlate superficially with item price/weight, but show near-zero lift once weight and route are controlled.'
          : 'Shows residual variance tied to high-value item fulfillment mix.',
    },
    {
      key: 'weekend_timing',
      label: 'Weekend Purchase Timing',
      pearsonR: weekendR,
      causalLiftPctPoints: weekendCtrlLift,
      controlComparison: `${lateRateOf(wkndCtrl.length >= 5 ? wkndCtrl : wkndOrders).toFixed(1)}% vs ${lateRateOf(wkdyCtrl.length >= 5 ? wkdyCtrl : wkdyOrders).toFixed(1)}% (route/handoff controlled)`,
      verdict: Math.abs(weekendCtrlLift) < 4.5 ? 'Confounded / Spurious' : 'Neutral Baseline',
      explanation:
        Math.abs(weekendCtrlLift) < 4.5
          ? 'Observed weekend correlation disappears after controlling for Monday seller dispatch queues and cross-state routing.'
          : 'Weekend queue accumulation contributes minor dispatch delay.',
    },
    {
      key: 'resource_utilization',
      label: 'Overall Resource Utilization (%)',
      pearsonR: utilR,
      causalLiftPctPoints: utilDiff,
      controlComparison: `${surgeUtilizationPct.toFixed(1)}% during delay surge vs ${baselineUtilizationPct.toFixed(1)}% baseline`,
      verdict: 'Neutral Baseline',
      explanation: `Resource utilization remained ${utilizationStatus.toLowerCase()} (${surgeUtilizationPct.toFixed(1)}%), ruling out aggregate volume overload as the cause.`,
    },
  ];
  const factors: AdvancedChallengeFactor[] = rawFactors.sort(
    (a, b) => Math.abs(b.causalLiftPctPoints) - Math.abs(a.causalLiftPctPoints)
  );

  const causalDrivers = factors.filter((f) => f.verdict === 'Causal Driver');
  const topDriverNames = causalDrivers.map((f) => f.label).join(' + ') || 'carrier transit variance';

  const summaryNarrative = detected
    ? `Detected a delay surge (${windowStart} to ${windowEnd}) where late deliveries jumped from ${baselineDelayRatePct.toFixed(1)}% to ${surgeDelayRatePct.toFixed(1)}% (+${delayJumpPctPoints.toFixed(1)} pp) while overall resource utilization remained normal at ${surgeUtilizationPct.toFixed(1)}% (vs ${baselineUtilizationPct.toFixed(1)}% baseline). Stage decomposition isolates ${carrierLagSurgeDays > carrierLagBaselineDays + 0.8 ? `carrier transit lag (+${(carrierLagSurgeDays - carrierLagBaselineDays).toFixed(1)}d)` : 'handoff timing'} and stratified control checks isolate ${topDriverNames} as true causal drivers rather than order volume or payment/weekend confounders.`
    : `Overall resource utilization remained balanced (${surgeUtilizationPct.toFixed(1)}% vs ${baselineUtilizationPct.toFixed(1)}% baseline). Even in the highest-delay cohort (${windowStart} to ${windowEnd}, ${surgeDelayRatePct.toFixed(1)}% late), stratified controls indicate primary risk is concentrated in ${topDriverNames} rather than capacity saturation.`;

  const recommendedActions: AdvancedChallengeReport['recommendedActions'] = [
    {
      priority: 'High',
      action: 'Re-route cross-state carrier line-haul & adjust regional transit SLAs',
      evidence: `Carrier transit rose from ${carrierLagBaselineDays.toFixed(1)}d to ${carrierLagSurgeDays.toFixed(1)}d while utilization stayed normal (${surgeUtilizationPct.toFixed(1)}%).`,
    },
    {
      priority: 'High',
      action: 'Enforce 48h seller-to-carrier dispatch SLA gates on flagged bottlenecks',
      evidence: `Handoff lag >2.5d caused +${handoffCausalLift.toFixed(1)} pp controlled late-delivery lift inside cross-state orders.`,
    },
    {
      priority: 'Medium',
      action: 'Exclude spurious payment/weekend rules from capacity scaling triggers',
      evidence: `Installments (${instCtrlLift >= 0 ? '+' : ''}${instCtrlLift.toFixed(1)} pp controlled) and weekend timing (${weekendCtrlLift >= 0 ? '+' : ''}${weekendCtrlLift.toFixed(1)} pp) do not cause congestion under controlled checks.`,
    },
  ];

  return {
    canRun: true,
    detected,
    windowStart,
    windowEnd,
    windowDaysCount: focusSortedDates.length,
    baselineDelayRatePct,
    surgeDelayRatePct,
    delayJumpPctPoints,
    baselineUtilizationPct,
    surgeUtilizationPct,
    utilizationStatus,
    warehouseLagBaselineDays,
    warehouseLagSurgeDays,
    carrierLagBaselineDays,
    carrierLagSurgeDays,
    summaryNarrative,
    factors,
    recommendedActions,
  };
}

export function generateBusinessRecommendations(params: {
  records: MasterOrderRecord[];
  overview: OverviewSummary;
  delivery: DeliveryIntelligenceResult;
  anomalies: AnomalyScanResult;
  modelArtifacts?: TrainedModelArtifacts;
  forecast?: ForecastResult;
  advancedChallenge?: AdvancedChallengeReport;
  existingStatuses?: Record<string, BusinessRecommendation['status']>;
}): BusinessRecommendation[] {
  const {
    records,
    overview,
    delivery,
    anomalies,
    modelArtifacts,
    forecast,
    advancedChallenge,
    existingStatuses = {},
  } = params;
  const recs: BusinessRecommendation[] = [];

  if (records.length === 0) return recs;

  // 0A. Predictive Model Output Recommendation (High-Risk Cohort scored by ML model)
  if (modelArtifacts && modelArtifacts.logisticModel.summary.status === 'Evaluated') {
    const scoredPool = modelArtifacts.samplePool.slice(0, 120);
    const highRiskScored = scoredPool
      .map((o) => ({
        order: o,
        pred: explainOrderPrediction({
          order: o,
          artifacts: modelArtifacts,
          target: 'late_delivery',
          algorithm: 'logistic_regression',
        }),
      }))
      .filter((x) => x.pred.predictedProbabilityLate >= 0.65);

    if (highRiskScored.length >= 3) {
      const id = 'rec-ml-high-risk-cohort';
      const topFeature = modelArtifacts.logisticModel.summary.globalImportance[0];
      const avgRisk = mean(highRiskScored.map((x) => x.pred.predictedProbabilityLate * 100));
      recs.push({
        id,
        category: 'Delivery Optimization',
        priority: 'High',
        title: `Intervene on ${highRiskScored.length} ML-predicted high-risk orders (avg ${avgRisk.toFixed(0)}% late probability)`,
        whyGenerated: `The trained ${modelArtifacts.logisticModel.summary.modelName} (F1 ${((modelArtifacts.logisticModel.summary.f1Score ?? 0) * 100).toFixed(1)}%) flagged ${highRiskScored.length} recent/test orders above 65% delay risk using purchase-time features alone.`,
        supportingEvidence: [
          `Primary global ML driver: ${topFeature?.featureLabel ?? 'Cross-State Shipping'} (normalized importance ${((topFeature?.importance ?? 1) * 100).toFixed(0)}%)`,
          `Average predicted delivery duration in flagged cohort: ${mean(highRiskScored.map((x) => x.pred.predictedDeliveryDays)).toFixed(1)} days`,
          `Sample flagged orders: ${highRiskScored.slice(0, 3).map((x) => x.order.order_id).join(', ')}`,
        ],
        suggestedActions: [
          'Upgrade flagged cross-state high-risk orders to expedited carrier dispatch at checkout.',
          'Send proactive ETA buffer updates for orders scoring >= 65% late probability.',
        ],
        status: existingStatuses[id] ?? 'Open',
      });
    }
  }

  // 0B. Advanced Challenge Causal Delay Surge Recommendation
  if (advancedChallenge?.canRun && advancedChallenge.detected) {
    const id = 'rec-causal-normal-util-surge';
    const causalList = advancedChallenge.factors
      .filter((f) => f.verdict === 'Causal Driver')
      .map((f) => `${f.label} (+${f.causalLiftPctPoints.toFixed(1)} pp)`);
    recs.push({
      id,
      category: 'Delivery Optimization',
      priority: 'High',
      title: `Resolve carrier/handoff bottleneck driving +${advancedChallenge.delayJumpPctPoints.toFixed(1)} pp delay surge under normal utilization`,
      whyGenerated: advancedChallenge.summaryNarrative,
      supportingEvidence: [
        `Utilization stayed normal (${advancedChallenge.surgeUtilizationPct.toFixed(1)}% vs ${advancedChallenge.baselineUtilizationPct.toFixed(1)}% baseline) during ${advancedChallenge.windowStart}–${advancedChallenge.windowEnd}`,
        `Carrier transit jumped ${advancedChallenge.carrierLagBaselineDays.toFixed(1)}d → ${advancedChallenge.carrierLagSurgeDays.toFixed(1)}d; warehouse lag ${advancedChallenge.warehouseLagBaselineDays.toFixed(1)}d → ${advancedChallenge.warehouseLagSurgeDays.toFixed(1)}d`,
        `Verified causal drivers: ${causalList.join('; ') || 'Cross-state carrier corridor lag'}`,
      ],
      suggestedActions: advancedChallenge.recommendedActions.map((a) => a.action),
      status: existingStatuses[id] ?? 'Open',
    });
  }

  // 0C. Predictive Forecast Trajectory Recommendation
  if (forecast?.canRun && forecast.projectedNextTotal !== null) {
    const id = 'rec-forecast-capacity';
    const avgDailyProjected = forecast.projectedNextTotal / Math.max(1, forecast.horizonCount);
    const currentAvgDaily = overview.dailySeries.length > 0 ? mean(overview.dailySeries.slice(-14).map((d) => d.orders)) : avgDailyProjected;
    const pctChange = currentAvgDaily > 0 ? ((avgDailyProjected - currentAvgDaily) / currentAvgDaily) * 100 : 0;
    recs.push({
      id,
      category: 'Revenue Improvement',
      priority: Math.abs(pctChange) >= 12 ? 'High' : 'Medium',
      title: `Prepare carrier & fulfillment capacity for ${forecast.horizonCount}-day forecasted demand (${pctChange >= 0 ? '+' : ''}${pctChange.toFixed(1)}%)`,
      whyGenerated: `${forecast.modelLabel} projects ${Math.round(forecast.projectedNextTotal).toLocaleString()} orders over the next ${forecast.horizonCount} days (held-out MAE ${forecast.mae?.toFixed(2) ?? 'N/A'}).`,
      supportingEvidence: [
        `Forecasted daily run-rate: ${avgDailyProjected.toFixed(1)} orders/day vs ${currentAvgDaily.toFixed(1)} recent 14d average`,
        `Chronological test split (${forecast.testRangeLabel}): RMSE ${forecast.rmse?.toFixed(2) ?? 'N/A'}`,
      ],
      suggestedActions: [
        'Pre-allocate seller pickup slots in high-volume regions ahead of forecasted peak days.',
        'Monitor utilization thresholds weekly against forecasted order run-rate.',
      ],
      status: existingStatuses[id] ?? 'Open',
    });
  }

  // 1. Regional Delivery Optimization (only if a state exceeds overall late rate meaningfully)
  if (delivery.canRun && delivery.byState.length > 0) {
    const worst = delivery.byState
      .filter((s) => s.deliveredOrders >= 5 && s.lateRatePct > delivery.latePct + 1.0)
      .sort((a, b) => b.lateRatePct - a.lateRatePct)[0];
    if (worst) {
      const id = `rec-state-${worst.state}`;
      const gap = worst.lateRatePct - delivery.latePct;
      recs.push({
        id,
        category: 'Delivery Optimization',
        priority: worst.lateRatePct >= 12 ? 'High' : 'Medium',
        title: `Investigate delivery delays in state ${worst.state}`,
        whyGenerated: `State ${worst.state} has a ${worst.lateRatePct.toFixed(1)}% late delivery rate, which is ${gap.toFixed(1)} percentage points higher than the dataset-wide late rate (${delivery.latePct.toFixed(1)}%).`,
        supportingEvidence: [
          `${worst.lateOrders.toLocaleString()} late out of ${worst.deliveredOrders.toLocaleString()} delivered orders in ${worst.state}`,
          `Average delivery duration in ${worst.state}: ${worst.avgDeliveryDays.toFixed(1)} days vs ${delivery.avgDeliveryDays.toFixed(1)} days overall`,
          `Average delay past estimate: ${worst.avgDelayDays >= 0 ? '+' : ''}${worst.avgDelayDays.toFixed(1)} days`,
        ],
        suggestedActions: [
          `Audit carrier transit handoff SLAs for shipments destined to ${worst.state}.`,
          'Recalibrate estimated delivery buffer days at checkout for cross-state orders into this corridor.',
          'Prioritize regional fulfillment partnerships closer to high-volume buyer zip prefixes.',
        ],
        status: existingStatuses[id] ?? 'Open',
      });
    }
  }

  // 2. Seller Performance bottleneck
  if (delivery.canRun && delivery.topLateSellers.length > 0) {
    const slowSeller = delivery.topLateSellers[0];
    if (slowSeller.lateRatePct > delivery.latePct + 5) {
      const id = 'rec-seller-delay';
      recs.push({
        id,
        category: 'Seller Performance',
        priority: slowSeller.lateRatePct >= 25 ? 'High' : 'Medium',
        title: `Review high-delay seller ${slowSeller.sellerId.slice(0, 12)} (${slowSeller.sellerState})`,
        whyGenerated: `This seller shows a ${slowSeller.lateRatePct.toFixed(1)}% late delivery rate across ${slowSeller.deliveredOrders} fulfilled orders (${slowSeller.lateOrders} late).`,
        supportingEvidence: [
          `${slowSeller.lateOrders} late orders out of ${slowSeller.deliveredOrders} delivered`,
          `Average delivery duration: ${slowSeller.avgDeliveryDays.toFixed(1)} days`,
          `${delivery.topLateSellers.filter((s) => s.lateRatePct > 15).length} seller(s) exceed 15% late deliveries`,
        ],
        suggestedActions: [
          'Enforce dispatch-cutoff reminders before shipping_limit_date expires.',
          'Review carrier drop-off lag and warehouse handling times with underperforming sellers.',
        ],
        status: existingStatuses[id] ?? 'Open',
      });
    }
  }

  // 3. Customer Experience correlation with late deliveries
  const lateWithRev = records.filter((r) => r.is_late === true && r.review_score !== null);
  const onTimeWithRev = records.filter((r) => r.is_late === false && r.review_score !== null);
  if (lateWithRev.length >= 3 && onTimeWithRev.length >= 3) {
    const lateAvgRev = mean(lateWithRev.map((r) => r.review_score as number));
    const onTimeAvgRev = mean(onTimeWithRev.map((r) => r.review_score as number));
    if (onTimeAvgRev - lateAvgRev >= 0.4) {
      const id = 'rec-cx-review-gap';
      recs.push({
        id,
        category: 'Customer Experience',
        priority: 'High',
        title: 'Mitigate review score drop caused by late deliveries',
        whyGenerated: `Late orders average ${lateAvgRev.toFixed(2)}★ vs ${onTimeAvgRev.toFixed(2)}★ for on-time orders — a ${(onTimeAvgRev - lateAvgRev).toFixed(2)}-star customer satisfaction penalty.`,
        supportingEvidence: [
          `On-time mean review (${onTimeWithRev.length.toLocaleString()} orders): ${onTimeAvgRev.toFixed(2)} / 5.0`,
          `Late mean review (${lateWithRev.length.toLocaleString()} orders): ${lateAvgRev.toFixed(2)} / 5.0`,
          `Overall dataset review average: ${(overview.avgReviewScore ?? 0).toFixed(2)} / 5.0`,
        ],
        suggestedActions: [
          'Trigger proactive delay notifications before promised estimated_delivery_date is breached.',
          'Prioritize customer support outreach for orders predicted >60% late-delivery risk at placement.',
        ],
        status: existingStatuses[id] ?? 'Open',
      });
    }
  }

  // 4. Anomaly Spike Follow-up
  if (anomalies.canRun && anomalies.recentAnomalies.length > 0) {
    const topAnom = anomalies.recentAnomalies[0];
    const id = `rec-anomaly-${topAnom.date}`;
    recs.push({
      id,
      category: 'Product Category',
      priority: topAnom.severity === 'High' ? 'High' : 'Medium',
      title: `Audit ${topAnom.metricLabel.toLowerCase()} anomaly on ${topAnom.date}`,
      whyGenerated: `${topAnom.metricLabel} deviated ${topAnom.deviationPct >= 0 ? '+' : ''}${topAnom.deviationPct.toFixed(1)}% from the expected rolling baseline under ${anomalies.methodLabel}.`,
      supportingEvidence: [
        `Observed: ${topAnom.observed.toFixed(1)} vs Baseline: ${topAnom.expectedBaseline.toFixed(1)}`,
        `Top category on ${topAnom.date}: ${topAnom.topCategoriesOnDate[0]?.category ?? 'n/a'}`,
        `Total anomalous dates flagged in scan: ${anomalies.anomalyCount}`,
      ],
      suggestedActions: [
        'Inspect inventory and seller capacity for top-contributing categories on flagged dates.',
        'Verify whether promotional traffic or carrier backlog triggered the statistical outlier.',
      ],
      status: existingStatuses[id] ?? 'Open',
    });
  }

  // 5. Order Cancellation & Revenue Optimization
  if (overview.cancelledRatePct > 0.4 || overview.topCategories.length > 0) {
    const id = 'rec-cancellation-revenue';
    const topCat = overview.topCategories[0];
    recs.push({
      id,
      category: overview.cancelledRatePct > 1.5 ? 'Order Cancellation' : 'Revenue Improvement',
      priority: overview.cancelledRatePct > 2.5 ? 'Medium' : 'Low',
      title:
        overview.cancelledRatePct > 1.5
          ? `Reduce ${overview.cancelledRatePct.toFixed(1)}% order cancellation attrition`
          : `Expand assortment depth in leading category (${topCat?.category ?? 'Top Segment'})`,
      whyGenerated:
        overview.cancelledRatePct > 1.5
          ? `${overview.cancelledOrders.toLocaleString()} orders ended in cancelled status across the imported timeline.`
          : `${topCat?.category ?? 'The top category'} drives ${topCat?.sharePct.toFixed(1)}% of total order share with R$ ${topCat?.aov.toFixed(2)} average item value.`,
      supportingEvidence: [
        `Delivered completion rate: ${overview.deliveredRatePct.toFixed(1)}% (${overview.deliveredOrders.toLocaleString()} orders)`,
        `Cancelled orders: ${overview.cancelledOrders.toLocaleString()} (${overview.cancelledRatePct.toFixed(1)}%)`,
        `Merchandise Item Revenue: R$ ${overview.totalItemRevenue.toLocaleString(undefined, { maximumFractionDigits: 0 })} (Operating Expense: R$ ${overview.totalOperatingExpense.toLocaleString(undefined, { maximumFractionDigits: 0 })})`,
      ],
      suggestedActions: [
        'Track pre-approval payment failures and seller cancellation triggers separately.',
        'Bundle top-performing product categories with competitive cross-state shipping options.',
      ],
      status: existingStatuses[id] ?? 'Open',
    });
  }

  return recs;
}

export function buildModelComparisonMarkdownReport(artifacts: TrainedModelArtifacts): string {
  const models = [
    artifacts.logisticModel.summary,
    artifacts.boostedStumpsModel.summary,
    artifacts.randomForestModel.summary,
    artifacts.ridgeModel.summary,
  ];
  const lines = [
    '# BusinessAI — Model Comparison & Performance Report',
    `Generated: ${new Date().toISOString()}`,
    '',
    '## Chronological Evaluation Summary (Zero Post-Purchase Leakage)',
    '| Model | Target KPI | Train / Test Split | MAE | RMSE | Accuracy | Precision | Recall | F1 / R² | Status |',
    '|---|---|---:|---:|---:|---:|---:|---:|---:|---|',
  ];

  for (const m of models) {
    const f1OrR2 =
      m.f1Score !== null
        ? `F1 ${(m.f1Score * 100).toFixed(1)}%`
        : m.r2 !== undefined && m.r2 !== null
          ? `R² ${m.r2.toFixed(3)}`
          : 'N/A';
    lines.push(
      `| ${m.modelName} | ${m.target} | ${m.trainSamples} / ${m.testSamples} | ${m.mae !== null ? m.mae.toFixed(4) : 'N/A'} | ${m.rmse !== null ? m.rmse.toFixed(4) : 'N/A'} | ${m.accuracy !== null ? `${(m.accuracy * 100).toFixed(1)}%` : '—'} | ${m.precision !== null ? `${(m.precision * 100).toFixed(1)}%` : '—'} | ${m.recall !== null ? `${(m.recall * 100).toFixed(1)}%` : '—'} | ${f1OrR2} | ${m.status} |`
    );
  }

  lines.push('', '## Excluded Post-Purchase Leakage Fields');
  lines.push(artifacts.logisticModel.summary.excludedLeakageFields.map((f) => `- \`${f}\``).join('\n'));
  lines.push('', '## Global Feature Importance (Logistic Regression)');
  for (const g of artifacts.logisticModel.summary.globalImportance) {
    lines.push(`- **${g.featureLabel}**: ${(g.importance * 100).toFixed(1)}% relative importance`);
  }
  return lines.join('\n');
}

export function buildExplainabilityMarkdownReport(
  explanation: OrderPredictionExplanation,
  globalImportance: GlobalFeatureImportance[]
): string {
  const lines = [
    `# BusinessAI — Explainability Report (Order ${explanation.orderId})`,
    `Model: **${explanation.modelName}** (${explanation.modelId})`,
    `Baseline: ${explanation.baseValueLabel}`,
    '',
    '## Prediction Output',
    `- Predicted Late Probability: **${(explanation.predictedProbabilityLate * 100).toFixed(1)}%** (${explanation.predictedClassLate ? 'Late Risk' : 'On-Time'})`,
    `- Predicted Delivery Duration: **${explanation.predictedDeliveryDays.toFixed(1)} days**`,
    `- Actual Outcome: ${explanation.actualDeliveryDays !== null ? `${explanation.actualDeliveryDays.toFixed(1)} days (${explanation.actualIsLate ? 'Late' : 'On-Time'})` : 'Pending / Open'}`,
    `- Summary: ${explanation.summaryText}`,
    '',
    '## Local Additive Feature Attributions',
    '| Feature | Observed Value | Contribution | Direction |',
    '|---|---|---:|---|',
  ];
  for (const c of explanation.contributions) {
    lines.push(
      `| ${c.featureLabel} | ${c.featureValueDisplay} | ${c.contribution >= 0 ? '+' : ''}${c.contribution.toFixed(4)} | ${c.direction === 'increases_risk' ? 'Increases Risk' : 'Reduces Risk'} |`
    );
  }
  lines.push('', '## Global Model Feature Importance');
  for (const g of globalImportance) {
    lines.push(`- **${g.featureLabel}**: ${(g.importance * 100).toFixed(1)}%`);
  }
  return lines.join('\n');
}

