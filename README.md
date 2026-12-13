# BusinessAI — Predictive Intelligence Suite

**Predict · Analyze · Grow**

An end-to-end e-commerce analytics and predictive intelligence platform built for analyzing Olist Brazilian E-Commerce datasets, tracking KPIs, detecting operational anomalies, evaluating SLA delivery performance, and benchmarking machine learning classifiers.

---

## Screenshots & Core Modules

### 1. Workspace Overview
Executive summary dashboard displaying active dataset tables, order volume, delivery completion rate, item revenue, average delivery duration, sales & order trends, order status distribution, and automated key insights[cite: 8].

![Workspace Overview](public/assets/aistudio/v1-desktop-overview-r2.png)

### 2. Dataset Management
Upload, validate, and manage Olist Brazilian E-Commerce CSV or ZIP files (`CC BY-NC-SA 4.0`) with automated header/row verification across all 9 relational tables (`orders`, `order_items`, `customers`, `products`, `sellers`, `order_payments`, etc.) or load a sample 10,500-record dataset[cite: 2].

![Dataset Management](public/assets/aistudio/datasets.png)

### 3. Data Explorer
Inspect joined analytics views and raw tables with multi-criteria filtering (date range, order status, product category, seller), keyword search, visual exploration, and data quality profiling[cite: 3].

![Data Explorer](.jpg)

### 4. KPI Analytics
Monitor financial and operational performance metrics—including Total Orders, Item Revenue (`R$`), Average Order Value (`AOV`), Delivery Rate, Merchandise Revenue, Freight Charges, Operating Expenses, Resource Utilization, and Product Category breakdowns[cite: 4].

![KPI Analytics](public/assets/aistudio/KPIAnalytics.png)

### 5. Anomaly Detection
Detect statistically unusual daily operational behavior across order volume and revenue using Modified Z-Score (`Robust MAD`) thresholds, complete with interactive spike charts and severity-ranked anomaly logs[cite: 5].

![Anomaly Detection](Screenshot%202026-12-13%20162749.jpg)

### 6. Delivery Intelligence
Evaluate historical delivery SLA performance (`actual_delivery_date - estimated_delivery_date`), track on-time vs. late delivery rates, inspect average and median delivery times, and analyze delay distributions across states and sellers with strict data-leakage prevention[cite: 6].

![Delivery Intelligence](public/assets/aistudio/Delivery Intelligence.png)

### 7. Model Evaluation
Compare head-to-head classifiers (**Logistic Regression**, **Gradient Boosted Stumps**, and **Bagged Decision Forest**) on chronological test splits for predicting late-delivery SLA breaches, complete with MAE, RMSE, Accuracy/Precision, Recall/F1-Score, Confusion Matrix inspection, and Markdown report exports[cite: 7].

![Model Evaluation](public/assets/aistudio/shot_models.png)

---

## Navigation & Feature Suite

| Module | Description |
| :--- | :--- |
| **[01] Overview** | High-level KPI cards, sales/orders trends, order status ring, and automated key insights |
| **[02] Datasets** | CSV/ZIP drag-and-drop ingestion, schema validation, and Olist table summary |
| **[03] Data Explorer** | Interactive joined table viewer, multi-filter querying, visual explorer, and data profiler |
| **[04] KPI Analytics** | Revenue, AOV, freight, operating expense, utilization, and category-level analytics |
| **[05] Forecasting** | Time-series demand and revenue forecasting |
| **[06] Anomaly Detection** | Modified Z-Score (`MAD`) outlier scanning and daily deviation inspection |
| **[07] Delivery Intelligence** | SLA compliance tracking, late delivery rates, and regional/seller delay breakdowns |
| **[08] Explainable AI** | Feature attribution and driver explanations for predictive outcomes |
| **[09] Recommendations** | Actionable operational recommendations derived from model and KPI signals |
| **[10] Model Evaluation** | Chronological train/test benchmarking, confusion matrices, and `.md` evaluation exports |
| **[11] Settings** | Workspace and model configuration[cite: 2, 3, 4, 5, 6, 7, 8] |

---

## Getting Started

1. **Clone the repository**
   ```bash
   git clone [https://github.com/Nithya2405/AItrusity-BusinessAI.git](https://github.com/Nithya2405/AItrusity-BusinessAI.git)
   cd AItrusity-BusinessAI
