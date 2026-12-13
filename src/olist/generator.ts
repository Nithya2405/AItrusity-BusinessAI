import { validateAndBuildOlistTable } from './csvParser';
import type { StoredOlistTable } from './types';

function makePrng(seed = 20260401) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

function fmtTimestamp(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())}`;
}

/**
 * Generates a realistic 10,500-order Olist-schema operational dataset spanning 180 days.
 * Includes seasonality, regional freight/weight patterns, fulfillment expenses,
 * resource utilization baselines, and a targeted delay surge under normal utilization
 * (days 125-145) driven by cross-state carrier/seller handoff bottlenecks.
 */
export function generateRealisticOperationalDataset(totalOrders = 10500): StoredOlistTable[] {
  const rand = makePrng(20260401);

  const states = [
    { code: 'SP', city: 'sao paulo', weight: 0.41, baseTransit: 4.2, crossPenalty: 2.1 },
    { code: 'RJ', city: 'rio de janeiro', weight: 0.14, baseTransit: 6.4, crossPenalty: 3.4 },
    { code: 'MG', city: 'belo horizonte', weight: 0.12, baseTransit: 5.9, crossPenalty: 2.8 },
    { code: 'RS', city: 'porto alegre', weight: 0.08, baseTransit: 7.5, crossPenalty: 3.6 },
    { code: 'PR', city: 'curitiba', weight: 0.08, baseTransit: 6.1, crossPenalty: 2.5 },
    { code: 'BA', city: 'salvador', weight: 0.07, baseTransit: 9.2, crossPenalty: 4.8 },
    { code: 'SC', city: 'florianopolis', weight: 0.05, baseTransit: 6.8, crossPenalty: 2.9 },
    { code: 'PE', city: 'recife', weight: 0.05, baseTransit: 10.1, crossPenalty: 5.1 },
  ];

  const categories = [
    { pt: 'cama_mesa_banho', en: 'bed_bath_table', priceAvg: 108, weightG: 1450 },
    { pt: 'beleza_saude', en: 'health_beauty', priceAvg: 126, weightG: 720 },
    { pt: 'esporte_lazer', en: 'sports_leisure', priceAvg: 138, weightG: 1850 },
    { pt: 'informatica_acessorios', en: 'computers_accessories', priceAvg: 152, weightG: 980 },
    { pt: 'moveis_decoracao', en: 'furniture_decor', priceAvg: 168, weightG: 4600 },
    { pt: 'utilidades_domesticas', en: 'housewares', priceAvg: 94, weightG: 2100 },
    { pt: 'relogios_presentes', en: 'watches_gifts', priceAvg: 196, weightG: 420 },
    { pt: 'eletronicos', en: 'electronics', priceAvg: 142, weightG: 1200 },
  ];

  const sellers = [
    { id: 'seller_sp_hub_01', city: 'sao paulo', state: 'SP', slowHandoff: false },
    { id: 'seller_sp_hub_02', city: 'campinas', state: 'SP', slowHandoff: false },
    { id: 'seller_mg_hub_03', city: 'belo horizonte', state: 'MG', slowHandoff: false },
    { id: 'seller_pr_hub_04', city: 'curitiba', state: 'PR', slowHandoff: false },
    { id: 'seller_rj_slow_05', city: 'rio de janeiro', state: 'RJ', slowHandoff: true },
    { id: 'seller_sp_slow_06', city: 'guarulhos', state: 'SP', slowHandoff: true },
  ];

  const productsLines = [
    'product_id,product_category_name,product_name_lenght,product_description_lenght,product_photos_qty,product_weight_g,product_length_cm,product_height_cm,product_width_cm',
  ];
  const productSpecs: { id: string; catIdx: number; weightG: number; basePrice: number }[] = [];
  for (let p = 0; p < 64; p++) {
    const catIdx = p % categories.length;
    const cat = categories[catIdx];
    const weightG = Math.round(cat.weightG * (0.65 + rand() * 0.9));
    const basePrice = Math.round(cat.priceAvg * (0.6 + rand() * 0.95) * 100) / 100;
    const pid = `olist_prod_${pad2(p + 1)}`;
    productSpecs.push({ id: pid, catIdx, weightG, basePrice });
    productsLines.push(
      `${pid},${cat.pt},${38 + (p % 20)},${320 + p * 12},${1 + (p % 4)},${weightG},${22 + (p % 25)},${12 + (p % 18)},${16 + (p % 20)}`
    );
  }

  const sellersLines = ['seller_id,seller_zip_code_prefix,seller_city,seller_state'];
  for (let s = 0; s < sellers.length; s++) {
    sellersLines.push(`${sellers[s].id},${1000 + s * 4000},${sellers[s].city},${sellers[s].state}`);
  }

  const transLines = ['product_category_name,product_category_name_english'];
  for (const c of categories) {
    transLines.push(`${c.pt},${c.en}`);
  }

  const orderLines = [
    'order_id,customer_id,order_status,order_purchase_timestamp,order_approved_at,order_delivered_carrier_date,order_delivered_customer_date,order_estimated_delivery_date',
  ];
  const itemLines = [
    'order_id,order_item_id,product_id,seller_id,shipping_limit_date,price,freight_value',
  ];
  const custLines = [
    'customer_id,customer_unique_id,customer_zip_code_prefix,customer_city,customer_state',
  ];
  const payLines = [
    'order_id,payment_sequential,payment_type,payment_installments,payment_value',
  ];
  const revLines = [
    'review_id,order_id,review_score,review_creation_date,review_answer_timestamp',
  ];

  const totalDays = 180;
  const startMs = Date.parse('2018-01-01T08:00:00Z');
  const dayCounts = new Array<number>(totalDays).fill(0);
  let assigned = 0;

  // Allocate realistic daily volumes (~54-62 baseline, subtle weekly rhythm, 2 volume spikes days 52 & 96,
  // and deliberately NORMAL volume/utilization during the Advanced Challenge delay regime days 125-145)
  for (let d = 0; d < totalDays; d++) {
    const dow = new Date(startMs + d * 86_400_000).getUTCDay();
    const weekendFactor = dow === 0 || dow === 6 ? 0.86 : 1.06;
    const trendFactor = 1 + (d / totalDays) * 0.08;
    let vol = Math.round(57 * weekendFactor * trendFactor + (rand() - 0.5) * 6);
    if (d === 52 || d === 53) vol = Math.round(vol * 1.72); // True demand spike
    if (d === 96) vol = Math.round(vol * 1.65); // True demand spike
    if (d >= 125 && d <= 145) {
      // Explicitly hold daily order volume right inside normal baseline (~54-60 orders/day)
      vol = Math.round(56 + (rand() - 0.5) * 4);
    }
    dayCounts[d] = Math.max(20, vol);
    assigned += dayCounts[d];
  }

  // Adjust evenly so exact record count matches totalOrders (10,500)
  let delta = totalOrders - assigned;
  let ptr = 0;
  while (delta !== 0) {
    if (ptr < 125 || ptr > 145) {
      if (delta > 0) {
        dayCounts[ptr]++;
        delta--;
      } else if (dayCounts[ptr] > 25) {
        dayCounts[ptr]--;
        delta++;
      }
    }
    ptr = (ptr + 1) % totalDays;
  }

  const pickState = () => {
    const r = rand();
    let acc = 0;
    for (const st of states) {
      acc += st.weight;
      if (r <= acc) return st;
    }
    return states[0];
  };

  let idx = 0;
  for (let d = 0; d < totalDays; d++) {
    const dayStartMs = startMs + d * 86_400_000;
    const inDelayRegime = d >= 125 && d <= 145;
    const countToday = dayCounts[d];

    for (let k = 0; k < countToday; k++) {
      idx++;
      const oid = `ord_${String(idx).padStart(6, '0')}`;
      const cid = `cust_${String(idx).padStart(6, '0')}`;
      const uniqId = `uniq_${String(((idx * 7919) % Math.max(8200, Math.floor(totalOrders * 0.92))) + 1).padStart(6, '0')}`;

      const custState = pickState();
      const prod = productSpecs[Math.floor(rand() * productSpecs.length)];
      const seller = sellers[Math.floor(rand() * sellers.length)];

      const hourOffset = Math.floor(rand() * 14) + 7;
      const purchaseMs = dayStartMs + hourOffset * 3_600_000 + Math.floor(rand() * 3500) * 1000;
      const approvalLagHours = 0.5 + rand() * 8;
      const approvedMs = purchaseMs + approvalLagHours * 3_600_000;

      const crossState = custState.code !== seller.state;
      const itemCount = rand() < 0.14 ? 2 : 1;
      const weightKg = (prod.weightG * itemCount) / 1000;

      // Estimate promised lead days (10 - 20 days based on state distance)
      const estLeadDays = Math.round(custState.baseTransit + (crossState ? 5.5 : 3.2) + (rand() - 0.3) * 3);
      const estMs = purchaseMs + Math.max(7, estLeadDays) * 86_400_000;

      // Processing lag (approval -> carrier pickup)
      let handlingDays = 1.1 + (seller.slowHandoff ? 1.8 : 0.2) + rand() * 1.4;
      // Carrier transit lag (carrier -> customer)
      let transitDays =
        custState.baseTransit * 0.72 +
        (crossState ? custState.crossPenalty : 0.8) +
        (weightKg > 3 ? 1.6 : 0.2) +
        (rand() - 0.35) * 3.0;

      // Advanced Challenge Causal Injection (days 125..145):
      // Overall daily orders/utilization remain normal, yet cross-state shipments via slow-handoff sellers
      // or heavy regional routes suffer a sharp carrier/handoff bottleneck (+6.5d to +9.5d)!
      if (inDelayRegime) {
        if (crossState) {
          transitDays += 5.4 + rand() * 4.2;
        }
        if (seller.slowHandoff) {
          handlingDays += 3.2 + rand() * 2.5;
        }
        if (weightKg >= 2.5) {
          transitDays += 2.4 + rand() * 1.8;
        }
      }

      // True volume spike slight congestion on days 52-53 & 96
      if (d === 52 || d === 53 || d === 96) {
        handlingDays += 1.4;
      }

      const carrierMs = approvedMs + handlingDays * 86_400_000;
      const deliveredMs = carrierMs + Math.max(1.2, transitDays) * 86_400_000;

      const isCancelled = rand() < (inDelayRegime && crossState ? 0.022 : 0.012);
      const status = isCancelled ? 'canceled' : 'delivered';
      const isLate = !isCancelled && deliveredMs > estMs;

      const unitPrice = Math.round(prod.basePrice * (0.9 + rand() * 0.25) * 100) / 100;
      const freight = Math.round((11.5 + weightKg * 4.2 + (crossState ? 9.8 : 2.1) + rand() * 5) * 100) / 100;
      const totalItemsVal = unitPrice * itemCount;
      const totalFreightVal = freight * (itemCount === 2 ? 1.45 : 1);
      const paymentVal = Math.round((totalItemsVal + totalFreightVal) * 100) / 100;
      const payType = rand() < 0.73 ? 'credit_card' : rand() < 0.85 ? 'boleto' : 'voucher';
      const installments = payType === 'credit_card' ? Math.min(10, Math.max(1, Math.round((paymentVal / 45) + rand() * 2))) : 1;

      const reviewScore = isCancelled
        ? 1
        : isLate
          ? rand() < 0.65 ? (rand() < 0.5 ? 1 : 2) : 3
          : rand() < 0.72 ? 5 : 4;

      orderLines.push(
        `${oid},${cid},${status},${fmtTimestamp(purchaseMs)},${fmtTimestamp(approvedMs)},${
          isCancelled ? '' : fmtTimestamp(carrierMs)
        },${isCancelled ? '' : fmtTimestamp(deliveredMs)},${fmtTimestamp(estMs)}`
      );

      for (let it = 1; it <= itemCount; it++) {
        const fPart = it === 1 ? freight : Math.round(freight * 0.45 * 100) / 100;
        itemLines.push(
          `${oid},${it},${prod.id},${seller.id},${fmtTimestamp(purchaseMs + 3 * 86_400_000)},${unitPrice.toFixed(2)},${fPart.toFixed(2)}`
        );
      }

      custLines.push(`${cid},${uniqId},${10000 + (idx % 85000)},${custState.city},${custState.code}`);
      payLines.push(`${oid},1,${payType},${installments},${paymentVal.toFixed(2)}`);
      const revCreateMs = (isCancelled ? estMs : deliveredMs) + 86_400_000;
      revLines.push(`rev_${oid},${oid},${reviewScore},${fmtTimestamp(revCreateMs)},${fmtTimestamp(revCreateMs + 14_400_000)}`);
    }
  }

  const rawFiles: { name: string; text: string }[] = [
    { name: 'olist_orders_dataset.csv', text: orderLines.join('\n') },
    { name: 'olist_order_items_dataset.csv', text: itemLines.join('\n') },
    { name: 'olist_customers_dataset.csv', text: custLines.join('\n') },
    { name: 'olist_products_dataset.csv', text: productsLines.join('\n') },
    { name: 'olist_sellers_dataset.csv', text: sellersLines.join('\n') },
    { name: 'olist_order_payments_dataset.csv', text: payLines.join('\n') },
    { name: 'olist_order_reviews_dataset.csv', text: revLines.join('\n') },
    { name: 'product_category_name_translation.csv', text: transLines.join('\n') },
  ];

  return rawFiles.map((f) =>
    validateAndBuildOlistTable({
      fileName: f.name,
      fileSizeBytes: f.text.length,
      csvText: f.text,
    })
  );
}
