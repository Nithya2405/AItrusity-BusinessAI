import type { OlistSchemaSpec, OlistTableKey } from './types';

export const OLIST_DATASET_SOURCE = {
  identifier: 'olistbr/brazilian-ecommerce',
  name: 'Olist Brazilian E-Commerce Public Dataset',
  url: 'https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce',
  license: 'CC BY-NC-SA 4.0',
  historicalSpan: '2016–2018 (Historical anonymized Brazilian e-commerce records)',
};

export const OLIST_SCHEMAS: OlistSchemaSpec[] = [
  {
    key: 'orders',
    expectedFilename: 'olist_orders_dataset.csv',
    label: 'Orders',
    description: 'Core order lifecycle timestamps, customer keys, and status.',
    requiredHeaders: [
      'order_id',
      'customer_id',
      'order_status',
      'order_purchase_timestamp',
      'order_estimated_delivery_date',
    ],
    allKnownHeaders: [
      'order_id',
      'customer_id',
      'order_status',
      'order_purchase_timestamp',
      'order_approved_at',
      'order_delivered_carrier_date',
      'order_delivered_customer_date',
      'order_estimated_delivery_date',
    ],
    primaryKey: 'order_id',
  },
  {
    key: 'order_items',
    expectedFilename: 'olist_order_items_dataset.csv',
    label: 'Order Items',
    description: 'Line-item prices, freight values, product IDs, and seller IDs.',
    requiredHeaders: ['order_id', 'order_item_id', 'product_id', 'seller_id', 'price', 'freight_value'],
    allKnownHeaders: [
      'order_id',
      'order_item_id',
      'product_id',
      'seller_id',
      'shipping_limit_date',
      'price',
      'freight_value',
    ],
  },
  {
    key: 'customers',
    expectedFilename: 'olist_customers_dataset.csv',
    label: 'Customers',
    description: 'Customer unique IDs, city, and state codes.',
    requiredHeaders: ['customer_id', 'customer_unique_id', 'customer_city', 'customer_state'],
    allKnownHeaders: [
      'customer_id',
      'customer_unique_id',
      'customer_zip_code_prefix',
      'customer_city',
      'customer_state',
    ],
    primaryKey: 'customer_id',
  },
  {
    key: 'products',
    expectedFilename: 'olist_products_dataset.csv',
    label: 'Products',
    description: 'Product categories, weights, and package dimensions.',
    requiredHeaders: ['product_id', 'product_category_name'],
    allKnownHeaders: [
      'product_id',
      'product_category_name',
      'product_name_lenght',
      'product_description_lenght',
      'product_photos_qty',
      'product_weight_g',
      'product_length_cm',
      'product_height_cm',
      'product_width_cm',
    ],
    primaryKey: 'product_id',
  },
  {
    key: 'sellers',
    expectedFilename: 'olist_sellers_dataset.csv',
    label: 'Sellers',
    description: 'Marketplace seller cities and states.',
    requiredHeaders: ['seller_id', 'seller_city', 'seller_state'],
    allKnownHeaders: ['seller_id', 'seller_zip_code_prefix', 'seller_city', 'seller_state'],
    primaryKey: 'seller_id',
  },
  {
    key: 'order_payments',
    expectedFilename: 'olist_order_payments_dataset.csv',
    label: 'Order Payments',
    description: 'Payment methods, installments, and payment values.',
    requiredHeaders: ['order_id', 'payment_type', 'payment_installments', 'payment_value'],
    allKnownHeaders: [
      'order_id',
      'payment_sequential',
      'payment_type',
      'payment_installments',
      'payment_value',
    ],
  },
  {
    key: 'order_reviews',
    expectedFilename: 'olist_order_reviews_dataset.csv',
    label: 'Order Reviews',
    description: 'Customer review scores (1–5) and survey timestamps.',
    requiredHeaders: ['review_id', 'order_id', 'review_score'],
    allKnownHeaders: [
      'review_id',
      'order_id',
      'review_score',
      'review_comment_title',
      'review_comment_message',
      'review_creation_date',
      'review_answer_timestamp',
    ],
    primaryKey: 'review_id',
  },
  {
    key: 'geolocation',
    expectedFilename: 'olist_geolocation_dataset.csv',
    label: 'Geolocation',
    description: 'Brazilian zip code prefix coordinates, city, and state.',
    requiredHeaders: [
      'geolocation_zip_code_prefix',
      'geolocation_lat',
      'geolocation_lng',
      'geolocation_city',
      'geolocation_state',
    ],
    allKnownHeaders: [
      'geolocation_zip_code_prefix',
      'geolocation_lat',
      'geolocation_lng',
      'geolocation_city',
      'geolocation_state',
    ],
  },
  {
    key: 'category_translation',
    expectedFilename: 'product_category_name_translation.csv',
    label: 'Category Translation',
    description: 'Portuguese-to-English product category mapping.',
    requiredHeaders: ['product_category_name', 'product_category_name_english'],
    allKnownHeaders: ['product_category_name', 'product_category_name_english'],
  },
];

export const OLIST_SCHEMA_MAP: Record<OlistTableKey, OlistSchemaSpec> = OLIST_SCHEMAS.reduce(
  (acc, spec) => {
    acc[spec.key] = spec;
    return acc;
  },
  {} as Record<OlistTableKey, OlistSchemaSpec>
);

export const KPI_DEFINITIONS = [
  {
    name: 'Total Orders',
    formula: 'COUNT(DISTINCT olist_orders.order_id)',
    notes: 'Counts every unique order record present in olist_orders_dataset.csv across all statuses.',
  },
  {
    name: 'Item Revenue (R$)',
    formula: 'SUM(olist_order_items.price)',
    notes:
      'Pure merchandise value from order items ONLY. Excludes freight charges and payment installment adjustments.',
  },
  {
    name: 'Freight Charges (R$)',
    formula: 'SUM(olist_order_items.freight_value)',
    notes: 'Tracked separately from merchandise item revenue to prevent double-counting.',
  },
  {
    name: 'Payment Totals (R$)',
    formula: 'SUM(olist_order_payments.payment_value)',
    notes:
      'Total settled across payment methods (credit card, boleto, voucher, debit). Typically approximates Item Revenue + Freight Charges.',
  },
  {
    name: 'Average Order Value (AOV)',
    formula: 'SUM(olist_order_items.price) / COUNT(DISTINCT orders with items)',
    notes: 'Average merchandise item revenue per order (excluding freight).',
  },
  {
    name: 'Delivery Rate (%)',
    formula: "(COUNT(order_status = 'delivered') / COUNT(all orders)) * 100",
    notes: 'Share of all imported orders that reached delivered status.',
  },
  {
    name: 'Delivery Delay (days)',
    formula: 'order_delivered_customer_date - order_estimated_delivery_date',
    notes:
      'Positive values indicate late delivery past the promised estimate; negative or zero values indicate on-time or early delivery.',
  },
];
