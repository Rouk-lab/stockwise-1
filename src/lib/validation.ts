export const SCHEMA_LIMITS = {
  ID_MAX: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  DISPLAY_NAME_MIN: 1,
  DISPLAY_NAME_MAX: 100,
  EMAIL_MIN: 3,
  EMAIL_MAX: 150,
  BUSINESS_NAME_MIN: 2,
  BUSINESS_NAME_MAX: 100,
  CURRENCY_MIN: 3,
  CURRENCY_MAX: 6,
  LOCATION_MAX: 100,
  PRODUCT_NAME_MIN: 1,
  PRODUCT_NAME_MAX: 100,
  SKU_MIN: 1,
  SKU_MAX: 40,
  CATEGORY_MIN: 1,
  CATEGORY_MAX: 60,
  VARIATION_MAX: 100,
  SUPPLIER_NAME_MIN: 1,
  SUPPLIER_NAME_MAX: 100,
  SUPPLIER_CONTACT_MAX: 80,
  CUSTOMER_NAME_MAX: 100,
  NOTES_MAX: 250,
  REASON_MIN: 3,
  REASON_MAX: 300,
  EXPENSE_DESC_MIN: 2,
  EXPENSE_DESC_MAX: 200,
  SUMMARY_MAX: 300,
  DATE_PATTERN: /^\d{4}-\d{2}-\d{2}$/,
} as const;

export function clampString(input: string, maxLength: number): string {
  return input.trim().slice(0, maxLength);
}

export function clampNonNegative(input: number | string): number {
  const num = typeof input === 'string' ? Number(input) : input;
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 100) / 100;
}

export function clampPositive(input: number | string, fallback = 1): number {
  const num = typeof input === 'string' ? Number(input) : input;
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return Math.round(num * 100) / 100;
}

export function formatMoney(amount: number, currency = 'UGX'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-UG', {
    maximumFractionDigits: currency === 'UGX' || currency === 'KES' ? 0 : 2,
  }).format(safe);
  return `${currency} ${formatted}`;
}

export function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function generateDocId(prefix: string): string {
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'rec';
  const suffix =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 14);
  return `${safePrefix}_${Date.now().toString(36)}_${suffix}`;
}
