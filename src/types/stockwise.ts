import type { Timestamp } from 'firebase/firestore';

export type StaffRole = 'owner' | 'manager' | 'sales_attendant' | 'storekeeper';

export type BusinessType =
  | 'retail'
  | 'restaurant_cafe'
  | 'supermarket_wholesale'
  | 'clothing_fashion'
  | 'agricultural_produce'
  | 'hardware'
  | 'general';

export type MeasurementUnit =
  | 'pcs'
  | 'kg'
  | 'g'
  | 'L'
  | 'cartons'
  | 'packets'
  | 'pairs'
  | 'bags'
  | 'boxes';

export type QualityGrade =
  | 'Prime / Grade A'
  | 'Standard'
  | 'Perishable'
  | 'Clearance / Seconds';

export type PaymentMethod = 'Cash' | 'Mobile Money' | 'Bank Transfer' | 'Credit';

export type AdjustmentType =
  | 'damaged'
  | 'expired'
  | 'spoiled'
  | 'count_correction'
  | 'write_off';

export type ExpenseCategory =
  | 'Transport & Delivery'
  | 'Rent & Utilities'
  | 'Staff & Wages'
  | 'Packaging & Supplies'
  | 'Maintenance'
  | 'Other Operating';

export type WorkspaceSection =
  | 'overview'
  | 'inventory'
  | 'sales'
  | 'purchases'
  | 'quality'
  | 'expenses'
  | 'reports'
  | 'team';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  activeBusinessId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Business {
  id: string;
  name: string;
  businessType: BusinessType;
  currency: string;
  location: string;
  ownerId: string;
  seeded: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface BusinessMember {
  id: string;
  uid: string;
  businessId: string;
  displayName: string;
  role: StaffRole;
  status: 'active' | 'suspended';
  inviteId?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface BusinessInvite {
  id: string;
  businessId: string;
  businessName: string;
  invitedEmail: string;
  role: Exclude<StaffRole, 'owner'>;
  invitedBy: string;
  status: 'pending' | 'accepted' | 'revoked';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Product {
  id: string;
  businessId: string;
  name: string;
  sku: string;
  category: string;
  variation: string;
  unit: MeasurementUnit;
  qualityGrade: QualityGrade;
  openingStock: number;
  currentStock: number;
  reorderLevel: number;
  buyingPrice: number;
  sellingPrice: number;
  damagedStock: number;
  status: 'active' | 'archived';
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SaleRecord {
  id: string;
  businessId: string;
  receiptNumber: string;
  productId: string;
  productName: string;
  variation: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  buyingPriceAtSale: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  customerName: string;
  saleDate: string;
  status: 'completed' | 'returned';
  returnReason: string;
  recordedBy: string;
  recordedByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PurchaseRecord {
  id: string;
  businessId: string;
  productId: string;
  productName: string;
  variation: string;
  unit: string;
  supplierName: string;
  supplierContact: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
  status: 'pending' | 'received' | 'cancelled';
  receivedDate: string;
  notes: string;
  recordedBy: string;
  recordedByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StockMovement {
  id: string;
  businessId: string;
  productId: string;
  productName: string;
  variation: string;
  unit: string;
  movementType: 'opening' | 'purchase_in' | 'sale_out' | 'return_in' | 'wastage_out' | 'adjustment';
  quantityDelta: number;
  previousBalance: number;
  newBalance: number;
  referenceId: string;
  reason: string;
  performedBy: string;
  performedByName: string;
  createdAt?: Timestamp;
}

export interface StockAdjustment {
  id: string;
  businessId: string;
  productId: string;
  productName: string;
  variation: string;
  unit: string;
  adjustmentType: AdjustmentType;
  quantityDelta: number;
  estimatedValueLoss: number;
  qualityCondition: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  requestedBy: string;
  requestedByName: string;
  reviewedBy: string;
  reviewedByName: string;
  reviewNotes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ExpenseRecord {
  id: string;
  businessId: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  expenseDate: string;
  paymentMethod: Exclude<PaymentMethod, 'Credit'>;
  recordedBy: string;
  recordedByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AuditLog {
  id: string;
  businessId: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  action: string;
  entityType: 'product' | 'sale' | 'purchase' | 'adjustment' | 'expense' | 'member' | 'business';
  entityId: string;
  summary: string;
  createdAt?: Timestamp;
}

export const ROLE_LABELS: Record<StaffRole, string> = {
  owner: 'Owner / Administrator',
  manager: 'Manager',
  sales_attendant: 'Sales Attendant',
  storekeeper: 'Storekeeper',
};

export const ROLE_PERMISSIONS_SUMMARY: Record<StaffRole, string> = {
  owner: 'Full access, user management, reports, approvals, backups, and business settings.',
  manager: 'Manage daily operations, record expenses, review reports, and approve adjustments.',
  sales_attendant: 'Record sales, process returns, and view product prices and stock availability.',
  storekeeper: 'Manage catalog, record supplier deliveries, and submit quality or wastage requests.',
};

export const BUSINESS_TYPE_LABELS: Record<BusinessType, string> = {
  retail: 'Shop & Retail Store',
  restaurant_cafe: 'Restaurant, Café & Food',
  supermarket_wholesale: 'Supermarket & Wholesale',
  clothing_fashion: 'Clothing & Footwear',
  agricultural_produce: 'Agricultural Produce',
  hardware: 'Hardware & Building Supplies',
  general: 'General Enterprise',
};

export const MEASUREMENT_UNITS: MeasurementUnit[] = [
  'pcs',
  'kg',
  'g',
  'L',
  'cartons',
  'packets',
  'pairs',
  'bags',
  'boxes',
];

export const QUALITY_GRADES: QualityGrade[] = [
  'Prime / Grade A',
  'Standard',
  'Perishable',
  'Clearance / Seconds',
];

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Transport & Delivery',
  'Rent & Utilities',
  'Staff & Wages',
  'Packaging & Supplies',
  'Maintenance',
  'Other Operating',
];

export function canManageProducts(role: StaffRole): boolean {
  return role === 'owner' || role === 'manager' || role === 'storekeeper';
}

export function canRecordSales(role: StaffRole): boolean {
  return role === 'owner' || role === 'manager' || role === 'sales_attendant';
}

export function canManagePurchases(role: StaffRole): boolean {
  return role === 'owner' || role === 'manager' || role === 'storekeeper';
}

export function canApproveAdjustments(role: StaffRole): boolean {
  return role === 'owner' || role === 'manager';
}

export function canViewFinancials(role: StaffRole): boolean {
  return role === 'owner' || role === 'manager';
}

export function canManageTeam(role: StaffRole): boolean {
  return role === 'owner';
}
