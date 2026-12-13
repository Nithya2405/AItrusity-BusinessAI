# BusinessAI — Predictive AI & Anomaly Detection System for Business Operations

BusinessAI is an enterprise predictive analytics and operational intelligence platform built with **React 19 + TypeScript + Vite + Tailwind CSS v4** and an **Express inference backend (`server.ts`)**.

---

## Core Capabilities

1. **Data Processing Pipeline (`src/olist/csvParser.ts`, `src/olist/analytics.ts`, `src/olist/generator.ts`)**
   - Supports importing official **Olist Brazilian E-Commerce CSV / ZIP datasets** or loading a built-in **10,500-order operational dataset** (8 relational tables across 180 chronological days) with one click.
   - Schema validation catches duplicate headers, missing required columns, malformed rows, and invalid timestamps.
   - Relational feature engineering computes `item_revenue`, `freight_total`, `operating_expense`, `resource_utilization_pct`, `estimated_lead_days`, `approval_to_carrier_days`, `carrier_transit_days`, and `delivery_delay_days`.

2. **Four ML Models (3 Comparable KPI Classifiers + Duration Regressor)**
   - **Target KPI (Classification)**: `late_delivery` (`order_delivered_customer_date > order_estimated_delivery_date`)
     1. Class-weighted **Logistic Regression** (L2-regularized gradient descent)
     2. **Gradient Boosted Decision Stumps** (16 residual-weighted log-odds boosting stages)
     3. **Bagged Decision Forest** (20 deterministic Gini trees with feature subsampling)
   - **Target KPI (Regression)**: `delivery_days` via **Ridge Regression**
   - **Zero Data Leakage**: Chronological train/test split strictly excludes `order_delivered_carrier_date`, `order_delivered_customer_date`, `actual_delivery_days`, `delivery_delay_days`, and `review_score`.

3. **Time-Series Forecasting (`runChronologicalForecast`)**
   - Compares **Holt-Winters Exponential Smoothing**, **Linear Trend + Seasonal Baseline**, and **Seasonal Moving Average** with 95% confidence bands and chronological test MAE/RMSE/MAPE evaluation.

4. **Anomaly Detection & Causal Delay Investigation (`runAnomalyScan`, `investigateDelayUnderNormalUtilization`)**
   - Multi-method anomaly detection (**Modified Z-Score MAD**, **Tukey IQR Fence**, **Isolation Forest**) across volume, revenue, delivery duration, and cancellations.
   - **Advanced Challenge Module**: Detects delay surges occurring while overall resource utilization stays normal (`55–78%`), decomposes warehouse handoff lag (`approval -> carrier`) vs. carrier line-haul transit (`carrier -> customer`), and uses stratified controls to separate **Causal Drivers** from **Confounded / Spurious** correlations.

5. **Explainable AI (`explainOrderPrediction`, Exportable Reports)**
   - Exact additive local feature attributions (linear log-odds, Tree-Path Boosting, and TreeSHAP ensemble decomposition) plus normalized global feature importance.
   - One-click Markdown exports (`BusinessAI_Model_Comparison_Report.md`, `BusinessAI_Explainability_*.md`).

6. **Prescriptive Recommendation Engine (`generateBusinessRecommendations`)**
   - Synthesizes high-risk ML-scored order cohorts (`>= 65%` late probability), forecast capacity shifts, causal bottleneck investigations, state/seller bottlenecks, and customer review drop-off evidence into tracked operational actions.

---

## Prediction & Analytics REST API (`server.ts`)

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/health` | `GET` | Server readiness, dataset count, model readiness status |
| `/api/predict` | `POST` | Live single-order inference returning risk probability, expected days, risk tier, and local feature attributions |
| `/api/forecast` | `POST` | Chronological time-series forecast (`holt_winters`, `seasonal_linear`, `moving_average`) |
| `/api/anomalies/investigate` | `POST` | Returns the Advanced Challenge causal delay investigation report |
| `/api/models/sync` | `POST` | Syncs trained workspace model artifacts and daily series to the Express backend |
| `/api/workspace` | `GET` | Loads persisted workspace metadata, model history, recommendation statuses, and settings |

### Example `POST /api/predict` Request

```bash
curl -s -X POST http://localhost:3000/api/predict \
  -H "Content-Type: application/json" \
  -d '{
    "orderId": "ord_probe_001",
    "estimatedLeadDays": 14,
    "itemRevenue": 185,
    "freightTotal": 32,
    "sameState": false,
    "itemCount": 1,
    "weightKg": 3.4,
    "isWeekend": false,
    "installments": 2,
    "algorithm": "random_forest",
    "target": "late_delivery",
    "useBenchmarkFallback": true
  }'
```

---

## Running Tests & Build Checks

```bash
# Run pure analytical, ML, generator, and causal unit tests
npx tsx --test src/olist/analytics.test.ts

# Typecheck & bundle build
npm run build
npm run lint
```
