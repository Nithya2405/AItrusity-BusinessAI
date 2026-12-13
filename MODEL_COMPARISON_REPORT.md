# BusinessAI — Model Comparison & Performance Documentation

## 1. Prediction Task & Zero-Leakage Protocol

BusinessAI predicts two clearly defined operational KPIs at **order placement time**:
1. **Binary SLA Breach (`late_delivery`)**: Whether `order_delivered_customer_date > order_estimated_delivery_date`.
2. **Continuous Fulfillment Lead Time (`delivery_days`)**: Total days between purchase and customer delivery.

### Chronological Split & Feature Set
- All evaluated orders are sorted chronologically by `order_purchase_timestamp` and split strictly on time (default **80% train / 20% future test**), preventing future data leakage.
- Standardization (`mean`, `std`) and tree quantiles are fitted **exclusively on the training partition**.
- **8 Purchase-Time Features**:
  1. `estimated_lead_days` — Promised delivery window (`estimated - purchase`)
  2. `item_revenue_log` — `log1p(item_revenue)`
  3. `freight_ratio` — `freight_total / max(1, item_revenue)`
  4. `cross_state` — Binary indicator (`seller_state !== customer_state`)
  5. `item_count` — Line-item quantity
  6. `weight_kg` — Package weight in kilograms
  7. `is_weekend` — Purchase placed on Saturday/Sunday
  8. `installments` — Payment installments
- **Strictly Excluded Post-Purchase Leakage Fields**: `order_delivered_carrier_date`, `order_delivered_customer_date`, `actual_delivery_days`, `delivery_delay_days`, `review_score`.

---

## 2. Trained & Evaluated Models Comparison

| Model ID | Algorithm | Target KPI | Class Imbalance / Regularization | Interpretability / Attribution Method |
|---|---|---|---|---|
| `logistic_late_v1` | **Logistic Regression** | `late_delivery` | Inverse class frequency weighting + `L2 = 0.01` | Exact standardized linear log-odds (`w_j * z_j`) |
| `gbdt_stumps_late_v1` | **Gradient Boosted Decision Stumps** | `late_delivery` | 16 additive log-odds stages, shrinkage `0.25`, quantile splits | Exact path-residual attribution relative to node priors |
| `rf_bagged_late_v1` | **Bagged Decision Forest** | `late_delivery` | 20 bootstrapped depth-2 Gini trees, 4 random features/split | Exact TreeSHAP conditional expectation decomposition |
| `ridge_days_v1` | **Ridge Regression** | `delivery_days` | L2 penalty `alpha = 0.05` on standardized features | Exact additive day shifts relative to training mean |

### Evaluation Metrics Tracked
- **Classification (`late_delivery`)**: Confusion Matrix (`TP`, `FP`, `TN`, `FN`), `Accuracy`, `Precision`, `Recall`, `F1-Score`, and probability calibration error (`Brier MAE`, `Brier RMSE`).
- **Regression (`delivery_days`)**: `MAE`, `RMSE`, `MAPE` (when actuals > 0.25d), and out-of-sample `R²`.
- Full run-specific metrics can be exported directly from **Model Evaluation → Export Report (.md)** or **Explainable AI → Export Explainability Report (.md)**.

---

## 3. Time-Series Forecasting & Anomaly Detection

### Forecasting (`runChronologicalForecast`)
Evaluates **Holt-Winters Additive Exponential Smoothing** (`α=0.32, β=0.06, γ=0.20, period=7`), **Linear Trend + 7-Day Seasonal Residuals**, and **7-Day Moving Average** strictly on the held-out chronological tail (`MAE`, `RMSE`, `MAPE`) before projecting forward with widening `1.96 × RMSE × sqrt(1 + 0.08h)` 95% confidence bands.

### Anomaly Detection (`runAnomalyScan`)
Supports three configurable detectors on daily Order Volume, Item Revenue, Avg Delivery Duration, and Cancellation Rate:
- **Modified Z-Score (Robust MAD)**: `0.6745 * |x - median| / MAD`
- **Tukey IQR Fence**: `[Q1 - 1.5*IQR, Q3 + 1.5*IQR]` (`3.0*IQR` for High severity)
- **Isolation Forest Ensemble**: 48 randomized trees over `[value, delta_1d]` with `c(n)` normalized anomaly scores (`>= 0.62`)

---

## 4. Advanced Challenge: Correlation vs. Causation Under Normal Utilization

When daily late-delivery rate surges while aggregate `resource_utilization_pct` remains inside normal capacity bounds (`50–78%`):
1. **Stage Decomposition**: Splits total transit into **Warehouse / Seller Handoff Lag** (`order_approved_at -> order_delivered_carrier_date`) vs. **Carrier Line-Haul Transit** (`order_delivered_carrier_date -> order_delivered_customer_date`).
2. **Stratified Control Checks**:
   - **Cross-State Carrier Route**: Measured within normal-utilization orders (`cross-state` vs. `same-state`).
   - **Warehouse Handoff Lag (> 2.5d)**: Measured inside `cross-state` orders so distance does not confound seller latency.
   - **Spurious / Confounded Proxies** (`payment_installments >= 4`, `weekend_timing`): Evaluated after conditioning on weight, route corridor, and handoff latency — demonstrating raw Pearson `r` collapses under stratified control, preventing misguided capacity or payment policy changes.
