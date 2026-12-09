import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  clampNonNegative,
  clampPositive,
  clampString,
  generateDocId,
  getTodayDateString,
  SCHEMA_LIMITS,
} from './validation';
import type {
  AdjustmentType,
  AuditLog,
  Business,
  BusinessInvite,
  BusinessMember,
  BusinessType,
  ExpenseCategory,
  ExpenseRecord,
  MeasurementUnit,
  PaymentMethod,
  Product,
  PurchaseRecord,
  QualityGrade,
  SaleRecord,
  StaffRole,
  StockAdjustment,
  StockMovement,
  UserProfile,
} from '../types/stockwise';

export interface ActorContext {
  uid: string;
  name: string;
  role: StaffRole;
}

export async function ensureUserProfile(user: {
  uid: string;
  displayName: string | null;
  email: string | null;
}): Promise<UserProfile> {
  const userRef = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const displayName = clampString(
      user.displayName || user.email?.split('@')[0] || 'Staff Member',
      SCHEMA_LIMITS.DISPLAY_NAME_MAX
    );
    const email = clampString(user.email || '', SCHEMA_LIMITS.EMAIL_MAX);
    const payload = {
      uid: user.uid,
      displayName,
      email,
      activeBusinessId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(userRef, payload);
    return {
      uid: user.uid,
      displayName,
      email,
      activeBusinessId: '',
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function listMyOwnedBusinesses(uid: string): Promise<Business[]> {
  try {
    const q = query(
      collection(db, 'businesses'),
      where('ownerId', '==', uid),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Business, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'businesses');
  }
}

export async function listPendingInvitesForEmail(email: string): Promise<BusinessInvite[]> {
  if (!email) return [];
  try {
    const q = query(
      collection(db, 'invites'),
      where('invitedEmail', '==', email),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<BusinessInvite, 'id'>) }))
      .filter((inv) => inv.status === 'pending');
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'invites');
  }
}

export async function createBusinessWorkspace(params: {
  uid: string;
  ownerName: string;
  name: string;
  businessType: BusinessType;
  currency: string;
  location: string;
}): Promise<string> {
  const businessId = generateDocId('biz');
  const batch = writeBatch(db);
  const bizRef = doc(db, 'businesses', businessId);
  const memberRef = doc(db, 'businesses', businessId, 'members', params.uid);
  const userRef = doc(db, 'users', params.uid);

  const cleanName = clampString(params.name, SCHEMA_LIMITS.BUSINESS_NAME_MAX) || 'My Business';
  const cleanCurrency = clampString(params.currency.toUpperCase(), SCHEMA_LIMITS.CURRENCY_MAX) || 'UGX';
  const cleanLocation = clampString(params.location, SCHEMA_LIMITS.LOCATION_MAX) || 'Kampala, Uganda';
  const cleanOwnerName = clampString(params.ownerName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'Owner';

  batch.set(bizRef, {
    name: cleanName,
    businessType: params.businessType,
    currency: cleanCurrency,
    location: cleanLocation,
    ownerId: params.uid,
    seeded: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(memberRef, {
    uid: params.uid,
    businessId,
    displayName: cleanOwnerName,
    role: 'owner',
    status: 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(userRef, {
    activeBusinessId: businessId,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    // Write initial audit log after membership exists
    const logId = generateDocId('log');
    await setDoc(doc(db, 'businesses', businessId, 'auditLogs', logId), {
      businessId,
      actorUid: params.uid,
      actorName: cleanOwnerName,
      actorRole: 'owner',
      action: 'WORKSPACE_CREATED',
      entityType: 'business',
      entityId: businessId,
      summary: clampString(`Created business workspace "${cleanName}" (${cleanCurrency})`, SCHEMA_LIMITS.SUMMARY_MAX),
      createdAt: serverTimestamp(),
    });
    return businessId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `businesses/${businessId}`);
  }
}

export async function switchActiveBusiness(uid: string, businessId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      activeBusinessId: businessId,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function acceptWorkspaceInvite(params: {
  invite: BusinessInvite;
  uid: string;
  displayName: string;
}): Promise<void> {
  const { invite, uid, displayName } = params;
  const batch = writeBatch(db);
  const inviteRef = doc(db, 'invites', invite.id);
  const memberRef = doc(db, 'businesses', invite.businessId, 'members', uid);
  const userRef = doc(db, 'users', uid);

  batch.update(inviteRef, {
    status: 'accepted',
    updatedAt: serverTimestamp(),
  });

  batch.set(memberRef, {
    uid,
    businessId: invite.businessId,
    displayName: clampString(displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'Staff Member',
    role: invite.role,
    status: 'active',
    inviteId: invite.id,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(userRef, {
    activeBusinessId: invite.businessId,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    const logId = generateDocId('log');
    await setDoc(doc(db, 'businesses', invite.businessId, 'auditLogs', logId), {
      businessId: invite.businessId,
      actorUid: uid,
      actorName: clampString(displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
      actorRole: invite.role,
      action: 'INVITE_ACCEPTED',
      entityType: 'member',
      entityId: uid,
      summary: clampString(`${displayName} joined workspace as ${invite.role}`, SCHEMA_LIMITS.SUMMARY_MAX),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `invites/${invite.id}`);
  }
}

export async function updateBusinessSettings(params: {
  businessId: string;
  actor: ActorContext;
  name: string;
  businessType: BusinessType;
  currency: string;
  location: string;
}): Promise<void> {
  const batch = writeBatch(db);
  const bizRef = doc(db, 'businesses', params.businessId);
  const logRef = doc(db, 'businesses', params.businessId, 'auditLogs', generateDocId('log'));

  const cleanName = clampString(params.name, SCHEMA_LIMITS.BUSINESS_NAME_MAX);
  batch.update(bizRef, {
    name: cleanName,
    businessType: params.businessType,
    currency: clampString(params.currency.toUpperCase(), SCHEMA_LIMITS.CURRENCY_MAX),
    location: clampString(params.location, SCHEMA_LIMITS.LOCATION_MAX),
    updatedAt: serverTimestamp(),
  });

  batch.set(logRef, {
    businessId: params.businessId,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    action: 'BUSINESS_UPDATED',
    entityType: 'business',
    entityId: params.businessId,
    summary: clampString(`Updated business profile for "${cleanName}"`, SCHEMA_LIMITS.SUMMARY_MAX),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `businesses/${params.businessId}`);
  }
}

export async function loadStarterUgandanDataset(params: {
  businessId: string;
  actor: ActorContext;
}): Promise<void> {
  const { businessId, actor } = params;
  const bizRef = doc(db, 'businesses', businessId);
  const today = getTodayDateString();

  const starterProducts: Array<{
    id: string;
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
  }> = [
    {
      id: generateDocId('prd'),
      name: 'Leather Loafers',
      sku: 'FW-402',
      category: 'Footwear',
      variation: 'Size 42 · Black',
      unit: 'pairs',
      qualityGrade: 'Prime / Grade A',
      openingStock: 20,
      currentStock: 16,
      reorderLevel: 5,
      buyingPrice: 65000,
      sellingPrice: 95000,
      damagedStock: 1,
    },
    {
      id: generateDocId('prd'),
      name: 'Super Grade Maize Flour',
      sku: 'GR-101',
      category: 'Grains & Staples',
      variation: 'Sifted · 2kg Pack',
      unit: 'packets',
      qualityGrade: 'Prime / Grade A',
      openingStock: 80,
      currentStock: 62,
      reorderLevel: 20,
      buyingPrice: 4400,
      sellingPrice: 6000,
      damagedStock: 0,
    },
    {
      id: generateDocId('prd'),
      name: 'Refined Cooking Oil',
      sku: 'OIL-05L',
      category: 'Cooking Essentials',
      variation: '5 Litre Jerrycan',
      unit: 'L',
      qualityGrade: 'Standard',
      openingStock: 100,
      currentStock: 35,
      reorderLevel: 40,
      buyingPrice: 8200,
      sellingPrice: 10500,
      damagedStock: 0,
    },
    {
      id: generateDocId('prd'),
      name: 'Kakira Brown Sugar',
      sku: 'SUG-050',
      category: 'Grains & Staples',
      variation: 'Loose Bulk · Per kg',
      unit: 'kg',
      qualityGrade: 'Standard',
      openingStock: 150,
      currentStock: 118,
      reorderLevel: 30,
      buyingPrice: 3600,
      sellingPrice: 4800,
      damagedStock: 2,
    },
    {
      id: generateDocId('prd'),
      name: 'Fresh Arabica Roast Beans',
      sku: 'COF-250',
      category: 'Beverages',
      variation: 'Bugisu Medium Roast · 250g',
      unit: 'packets',
      qualityGrade: 'Prime / Grade A',
      openingStock: 45,
      currentStock: 38,
      reorderLevel: 10,
      buyingPrice: 11000,
      sellingPrice: 16500,
      damagedStock: 0,
    },
    {
      id: generateDocId('prd'),
      name: 'Tororo Portland Cement',
      sku: 'HW-325',
      category: 'Hardware',
      variation: '32.5N · 50kg Bag',
      unit: 'bags',
      qualityGrade: 'Standard',
      openingStock: 40,
      currentStock: 8,
      reorderLevel: 12,
      buyingPrice: 31500,
      sellingPrice: 36000,
      damagedStock: 0,
    },
  ];

  const batch = writeBatch(db);

  for (const item of starterProducts) {
    const pRef = doc(db, 'businesses', businessId, 'products', item.id);
    batch.set(pRef, {
      businessId,
      ...item,
      status: 'active',
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const movRef = doc(db, 'businesses', businessId, 'stockMovements', generateDocId('mov'));
    batch.set(movRef, {
      businessId,
      productId: item.id,
      productName: item.name,
      variation: item.variation,
      unit: item.unit,
      movementType: 'opening',
      quantityDelta: item.openingStock,
      previousBalance: 0,
      newBalance: item.openingStock,
      referenceId: item.id,
      reason: 'Opening stock recorded on workspace setup',
      performedBy: actor.uid,
      performedByName: actor.name,
      createdAt: serverTimestamp(),
    });
  }

  // Sample sales matching starter products
  const shoe = starterProducts[0];
  const flour = starterProducts[1];
  const oil = starterProducts[2];

  const sampleSales = [
    {
      id: generateDocId('sal'),
      receiptNumber: 'SW-1001',
      product: shoe,
      quantity: 3,
      paymentMethod: 'Mobile Money' as PaymentMethod,
      customerName: 'Kato Brian',
    },
    {
      id: generateDocId('sal'),
      receiptNumber: 'SW-1002',
      product: flour,
      quantity: 18,
      paymentMethod: 'Cash' as PaymentMethod,
      customerName: 'Namukasa Sarah',
    },
    {
      id: generateDocId('sal'),
      receiptNumber: 'SW-1003',
      product: oil,
      quantity: 15,
      paymentMethod: 'Cash' as PaymentMethod,
      customerName: 'Walk-in Customer',
    },
  ];

  for (const s of sampleSales) {
    const sRef = doc(db, 'businesses', businessId, 'sales', s.id);
    batch.set(sRef, {
      businessId,
      receiptNumber: s.receiptNumber,
      productId: s.product.id,
      productName: s.product.name,
      variation: s.product.variation,
      unit: s.product.unit,
      quantity: s.quantity,
      unitPrice: s.product.sellingPrice,
      buyingPriceAtSale: s.product.buyingPrice,
      totalAmount: s.quantity * s.product.sellingPrice,
      paymentMethod: s.paymentMethod,
      customerName: s.customerName,
      saleDate: today,
      status: 'completed',
      returnReason: '',
      recordedBy: actor.uid,
      recordedByName: actor.name,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // Sample supplier purchase
  const purRef = doc(db, 'businesses', businessId, 'purchases', generateDocId('pur'));
  batch.set(purRef, {
    businessId,
    productId: shoe.id,
    productName: shoe.name,
    variation: shoe.variation,
    unit: shoe.unit,
    supplierName: 'Kikuubo Footwear Distributors',
    supplierContact: '+256 772 410920',
    quantity: 20,
    unitCost: shoe.buyingPrice,
    totalCost: 20 * shoe.buyingPrice,
    status: 'received',
    receivedDate: today,
    notes: 'Initial batch delivery verified at store',
    recordedBy: actor.uid,
    recordedByName: actor.name,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Sample pending adjustment
  const adjRef = doc(db, 'businesses', businessId, 'adjustments', generateDocId('adj'));
  batch.set(adjRef, {
    businessId,
    productId: shoe.id,
    productName: shoe.name,
    variation: shoe.variation,
    unit: shoe.unit,
    adjustmentType: 'damaged',
    quantityDelta: -1,
    estimatedValueLoss: shoe.buyingPrice,
    qualityCondition: 'Scuffed sole / Unsellable',
    reason: 'Sole detached during unloading; awaiting owner sign-off for write-off',
    status: 'pending',
    requestedBy: actor.uid,
    requestedByName: actor.name,
    reviewedBy: '',
    reviewedByName: '',
    reviewNotes: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Sample operating expenses
  const exp1 = doc(db, 'businesses', businessId, 'expenses', generateDocId('exp'));
  batch.set(exp1, {
    businessId,
    category: 'Transport & Delivery',
    description: 'Boda & van delivery from Kikuubo wholesale depot',
    amount: 45000,
    expenseDate: today,
    paymentMethod: 'Mobile Money',
    recordedBy: actor.uid,
    recordedByName: actor.name,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const exp2 = doc(db, 'businesses', businessId, 'expenses', generateDocId('exp'));
  batch.set(exp2, {
    businessId,
    category: 'Rent & Utilities',
    description: 'Yaka prepaid electricity & shop water bill',
    amount: 120000,
    expenseDate: today,
    paymentMethod: 'Cash',
    recordedBy: actor.uid,
    recordedByName: actor.name,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(bizRef, {
    seeded: true,
    updatedAt: serverTimestamp(),
  });

  const logRef = doc(db, 'businesses', businessId, 'auditLogs', generateDocId('log'));
  batch.set(logRef, {
    businessId,
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    action: 'STARTER_DATASET_LOADED',
    entityType: 'business',
    entityId: businessId,
    summary: 'Loaded starter retail & wholesale catalog, sample sales, supplier delivery, and expenses',
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `businesses/${businessId}/starterDataset`);
  }
}

export async function createProductRecord(params: {
  businessId: string;
  actor: ActorContext;
  name: string;
  sku: string;
  category: string;
  variation: string;
  unit: MeasurementUnit;
  qualityGrade: QualityGrade;
  openingStock: number;
  reorderLevel: number;
  buyingPrice: number;
  sellingPrice: number;
}): Promise<string> {
  const productId = generateDocId('prd');
  const batch = writeBatch(db);
  const pRef = doc(db, 'businesses', params.businessId, 'products', productId);
  const opening = clampNonNegative(params.openingStock);
  const cleanName = clampString(params.name, SCHEMA_LIMITS.PRODUCT_NAME_MAX);
  const cleanVariation = clampString(params.variation, SCHEMA_LIMITS.VARIATION_MAX);

  batch.set(pRef, {
    businessId: params.businessId,
    name: cleanName,
    sku: clampString(params.sku, SCHEMA_LIMITS.SKU_MAX),
    category: clampString(params.category, SCHEMA_LIMITS.CATEGORY_MAX),
    variation: cleanVariation,
    unit: params.unit,
    qualityGrade: params.qualityGrade,
    openingStock: opening,
    currentStock: opening,
    reorderLevel: clampNonNegative(params.reorderLevel),
    buyingPrice: clampNonNegative(params.buyingPrice),
    sellingPrice: clampNonNegative(params.sellingPrice),
    damagedStock: 0,
    status: 'active',
    createdBy: params.actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (opening > 0) {
    const movRef = doc(db, 'businesses', params.businessId, 'stockMovements', generateDocId('mov'));
    batch.set(movRef, {
      businessId: params.businessId,
      productId,
      productName: cleanName,
      variation: cleanVariation,
      unit: params.unit,
      movementType: 'opening',
      quantityDelta: opening,
      previousBalance: 0,
      newBalance: opening,
      referenceId: productId,
      reason: 'Initial opening stock balance',
      performedBy: params.actor.uid,
      performedByName: params.actor.name,
      createdAt: serverTimestamp(),
    });
  }

  const logRef = doc(db, 'businesses', params.businessId, 'auditLogs', generateDocId('log'));
  batch.set(logRef, {
    businessId: params.businessId,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    action: 'PRODUCT_CREATED',
    entityType: 'product',
    entityId: productId,
    summary: clampString(
      `Added product "${cleanName}" (${cleanVariation || 'Standard'}) with ${opening} ${params.unit}`,
      SCHEMA_LIMITS.SUMMARY_MAX
    ),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return productId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `businesses/${params.businessId}/products/${productId}`);
  }
}

export async function updateProductRecord(params: {
  businessId: string;
  actor: ActorContext;
  product: Product;
  updates: {
    name: string;
    sku: string;
    category: string;
    variation: string;
    unit: MeasurementUnit;
    qualityGrade: QualityGrade;
    reorderLevel: number;
    buyingPrice: number;
    sellingPrice: number;
    status?: 'active' | 'archived';
  };
}): Promise<void> {
  const { businessId, actor, product, updates } = params;
  const batch = writeBatch(db);
  const pRef = doc(db, 'businesses', businessId, 'products', product.id);
  const cleanName = clampString(updates.name, SCHEMA_LIMITS.PRODUCT_NAME_MAX);

  const payload: Record<string, unknown> = {
    name: cleanName,
    sku: clampString(updates.sku, SCHEMA_LIMITS.SKU_MAX),
    category: clampString(updates.category, SCHEMA_LIMITS.CATEGORY_MAX),
    variation: clampString(updates.variation, SCHEMA_LIMITS.VARIATION_MAX),
    unit: updates.unit,
    qualityGrade: updates.qualityGrade,
    reorderLevel: clampNonNegative(updates.reorderLevel),
    buyingPrice: clampNonNegative(updates.buyingPrice),
    sellingPrice: clampNonNegative(updates.sellingPrice),
    updatedAt: serverTimestamp(),
  };

  if ((actor.role === 'owner' || actor.role === 'manager') && updates.status) {
    payload.status = updates.status;
  }

  batch.update(pRef, payload);

  const logRef = doc(db, 'businesses', businessId, 'auditLogs', generateDocId('log'));
  batch.set(logRef, {
    businessId,
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    action: 'PRODUCT_UPDATED',
    entityType: 'product',
    entityId: product.id,
    summary: clampString(`Updated catalog details for "${cleanName}"`, SCHEMA_LIMITS.SUMMARY_MAX),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `businesses/${businessId}/products/${product.id}`);
  }
}

export async function recordSalesBatch(params: {
  businessId: string;
  actor: ActorContext;
  paymentMethod: PaymentMethod;
  customerName: string;
  saleDate: string;
  items: Array<{
    product: Product;
    quantity: number;
    unitPrice: number;
  }>;
}): Promise<string> {
  const { businessId, actor, paymentMethod, customerName, saleDate, items } = params;
  const receiptNumber = `SW-${Math.floor(1000 + Math.random() * 9000)}`;
  const batch = writeBatch(db);
  const cleanCustomer = clampString(customerName || 'Walk-in Customer', SCHEMA_LIMITS.CUSTOMER_NAME_MAX);
  const safeDate = SCHEMA_LIMITS.DATE_PATTERN.test(saleDate) ? saleDate : getTodayDateString();

  let grandTotal = 0;

  for (const line of items) {
    const qty = clampPositive(line.quantity, 1);
    const price = clampNonNegative(line.unitPrice);
    const lineTotal = Math.round(qty * price * 100) / 100;
    grandTotal += lineTotal;

    const prevStock = line.product.currentStock;
    const nextStock = Math.max(0, Math.round((prevStock - qty) * 100) / 100);
    const saleId = generateDocId('sal');

    const saleRef = doc(db, 'businesses', businessId, 'sales', saleId);
    batch.set(saleRef, {
      businessId,
      receiptNumber,
      productId: line.product.id,
      productName: line.product.name,
      variation: line.product.variation,
      unit: line.product.unit,
      quantity: qty,
      unitPrice: price,
      buyingPriceAtSale: line.product.buyingPrice,
      totalAmount: lineTotal,
      paymentMethod,
      customerName: cleanCustomer,
      saleDate: safeDate,
      status: 'completed',
      returnReason: '',
      recordedBy: actor.uid,
      recordedByName: actor.name,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const prodRef = doc(db, 'businesses', businessId, 'products', line.product.id);
    batch.update(prodRef, {
      currentStock: nextStock,
      updatedAt: serverTimestamp(),
    });

    const movRef = doc(db, 'businesses', businessId, 'stockMovements', generateDocId('mov'));
    batch.set(movRef, {
      businessId,
      productId: line.product.id,
      productName: line.product.name,
      variation: line.product.variation,
      unit: line.product.unit,
      movementType: 'sale_out',
      quantityDelta: -qty,
      previousBalance: prevStock,
      newBalance: nextStock,
      referenceId: receiptNumber,
      reason: `Sale ${receiptNumber} (${paymentMethod})`,
      performedBy: actor.uid,
      performedByName: actor.name,
      createdAt: serverTimestamp(),
    });
  }

  const logRef = doc(db, 'businesses', businessId, 'auditLogs', generateDocId('log'));
  batch.set(logRef, {
    businessId,
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    action: 'SALE_RECORDED',
    entityType: 'sale',
    entityId: receiptNumber,
    summary: clampString(
      `Recorded receipt ${receiptNumber} (${items.length} line item${items.length > 1 ? 's' : ''}, total ${grandTotal.toLocaleString()})`,
      SCHEMA_LIMITS.SUMMARY_MAX
    ),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return receiptNumber;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `businesses/${businessId}/sales`);
  }
}

export async function processSaleReturn(params: {
  businessId: string;
  actor: ActorContext;
  sale: SaleRecord;
  product: Product | undefined;
  returnReason: string;
}): Promise<void> {
  const { businessId, actor, sale, product, returnReason } = params;
  const cleanReason = clampString(returnReason, SCHEMA_LIMITS.NOTES_MAX);
  if (cleanReason.length < 3) {
    throw new Error('Please enter a return reason of at least 3 characters.');
  }

  const batch = writeBatch(db);
  const saleRef = doc(db, 'businesses', businessId, 'sales', sale.id);
  batch.update(saleRef, {
    status: 'returned',
    returnReason: cleanReason,
    updatedAt: serverTimestamp(),
  });

  if (product) {
    const prevStock = product.currentStock;
    const nextStock = Math.round((prevStock + sale.quantity) * 100) / 100;
    const prodRef = doc(db, 'businesses', businessId, 'products', product.id);
    batch.update(prodRef, {
      currentStock: nextStock,
      updatedAt: serverTimestamp(),
    });

    const movRef = doc(db, 'businesses', businessId, 'stockMovements', generateDocId('mov'));
    batch.set(movRef, {
      businessId,
      productId: product.id,
      productName: product.name,
      variation: product.variation,
      unit: product.unit,
      movementType: 'return_in',
      quantityDelta: sale.quantity,
      previousBalance: prevStock,
      newBalance: nextStock,
      referenceId: sale.receiptNumber,
      reason: `Customer return: ${cleanReason}`,
      performedBy: actor.uid,
      performedByName: actor.name,
      createdAt: serverTimestamp(),
    });
  }

  const logRef = doc(db, 'businesses', businessId, 'auditLogs', generateDocId('log'));
  batch.set(logRef, {
    businessId,
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    action: 'SALE_RETURNED',
    entityType: 'sale',
    entityId: sale.id,
    summary: clampString(
      `Processed return for ${sale.receiptNumber} (${sale.productName} x ${sale.quantity}): ${cleanReason}`,
      SCHEMA_LIMITS.SUMMARY_MAX
    ),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `businesses/${businessId}/sales/${sale.id}`);
  }
}

export async function recordPurchaseOrder(params: {
  businessId: string;
  actor: ActorContext;
  product: Product;
  supplierName: string;
  supplierContact: string;
  quantity: number;
  unitCost: number;
  status: 'pending' | 'received';
  receivedDate: string;
  notes: string;
}): Promise<void> {
  const { businessId, actor, product, supplierName, supplierContact, quantity, unitCost, status, receivedDate, notes } =
    params;
  const purchaseId = generateDocId('pur');
  const qty = clampPositive(quantity, 1);
  const cost = clampNonNegative(unitCost);
  const totalCost = Math.round(qty * cost * 100) / 100;
  const safeDate = SCHEMA_LIMITS.DATE_PATTERN.test(receivedDate) ? receivedDate : getTodayDateString();
  const cleanSupplier = clampString(supplierName, SCHEMA_LIMITS.SUPPLIER_NAME_MAX);
  const cleanNotes = clampString(notes, SCHEMA_LIMITS.NOTES_MAX);

  const batch = writeBatch(db);
  const purRef = doc(db, 'businesses', businessId, 'purchases', purchaseId);

  batch.set(purRef, {
    businessId,
    productId: product.id,
    productName: product.name,
    variation: product.variation,
    unit: product.unit,
    supplierName: cleanSupplier,
    supplierContact: clampString(supplierContact, SCHEMA_LIMITS.SUPPLIER_CONTACT_MAX),
    quantity: qty,
    unitCost: cost,
    totalCost,
    status,
    receivedDate: safeDate,
    notes: cleanNotes,
    recordedBy: actor.uid,
    recordedByName: actor.name,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (status === 'received') {
    const prevStock = product.currentStock;
    const nextStock = Math.round((prevStock + qty) * 100) / 100;
    const prodRef = doc(db, 'businesses', businessId, 'products', product.id);
    batch.update(prodRef, {
      currentStock: nextStock,
      buyingPrice: cost,
      updatedAt: serverTimestamp(),
    });

    const movRef = doc(db, 'businesses', businessId, 'stockMovements', generateDocId('mov'));
    batch.set(movRef, {
      businessId,
      productId: product.id,
      productName: product.name,
      variation: product.variation,
      unit: product.unit,
      movementType: 'purchase_in',
      quantityDelta: qty,
      previousBalance: prevStock,
      newBalance: nextStock,
      referenceId: purchaseId,
      reason: `Delivery from ${cleanSupplier}`,
      performedBy: actor.uid,
      performedByName: actor.name,
      createdAt: serverTimestamp(),
    });
  }

  const logRef = doc(db, 'businesses', businessId, 'auditLogs', generateDocId('log'));
  batch.set(logRef, {
    businessId,
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    action: status === 'received' ? 'PURCHASE_RECEIVED' : 'PURCHASE_ORDERED',
    entityType: 'purchase',
    entityId: purchaseId,
    summary: clampString(
      `${status === 'received' ? 'Received' : 'Ordered'} ${qty} ${product.unit} of ${product.name} from ${cleanSupplier}`,
      SCHEMA_LIMITS.SUMMARY_MAX
    ),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `businesses/${businessId}/purchases/${purchaseId}`);
  }
}

export async function confirmPurchaseDelivery(params: {
  businessId: string;
  actor: ActorContext;
  purchase: PurchaseRecord;
  product: Product | undefined;
}): Promise<void> {
  const { businessId, actor, purchase, product } = params;
  const batch = writeBatch(db);
  const purRef = doc(db, 'businesses', businessId, 'purchases', purchase.id);

  batch.update(purRef, {
    status: 'received',
    receivedDate: getTodayDateString(),
    updatedAt: serverTimestamp(),
  });

  if (product) {
    const prevStock = product.currentStock;
    const nextStock = Math.round((prevStock + purchase.quantity) * 100) / 100;
    const prodRef = doc(db, 'businesses', businessId, 'products', product.id);
    batch.update(prodRef, {
      currentStock: nextStock,
      buyingPrice: purchase.unitCost,
      updatedAt: serverTimestamp(),
    });

    const movRef = doc(db, 'businesses', businessId, 'stockMovements', generateDocId('mov'));
    batch.set(movRef, {
      businessId,
      productId: product.id,
      productName: product.name,
      variation: product.variation,
      unit: product.unit,
      movementType: 'purchase_in',
      quantityDelta: purchase.quantity,
      previousBalance: prevStock,
      newBalance: nextStock,
      referenceId: purchase.id,
      reason: `Confirmed delivery from ${purchase.supplierName}`,
      performedBy: actor.uid,
      performedByName: actor.name,
      createdAt: serverTimestamp(),
    });
  }

  const logRef = doc(db, 'businesses', businessId, 'auditLogs', generateDocId('log'));
  batch.set(logRef, {
    businessId,
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    action: 'PURCHASE_CONFIRMED',
    entityType: 'purchase',
    entityId: purchase.id,
    summary: clampString(
      `Confirmed delivery of ${purchase.quantity} ${purchase.unit} of ${purchase.productName} from ${purchase.supplierName}`,
      SCHEMA_LIMITS.SUMMARY_MAX
    ),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `businesses/${businessId}/purchases/${purchase.id}`);
  }
}

export async function submitStockAdjustment(params: {
  businessId: string;
  actor: ActorContext;
  product: Product;
  adjustmentType: AdjustmentType;
  quantityDelta: number;
  qualityCondition: string;
  reason: string;
  autoApproveIfAuthorized?: boolean;
}): Promise<void> {
  const {
    businessId,
    actor,
    product,
    adjustmentType,
    quantityDelta,
    qualityCondition,
    reason,
    autoApproveIfAuthorized,
  } = params;

  const adjId = generateDocId('adj');
  const cleanReason = clampString(reason, SCHEMA_LIMITS.REASON_MAX);
  if (cleanReason.length < 3) {
    throw new Error('Adjustment reason must be at least 3 characters.');
  }

  const isPrivileged = actor.role === 'owner' || actor.role === 'manager';
  const shouldApprove = Boolean(isPrivileged && autoApproveIfAuthorized);
  const absQty = Math.abs(quantityDelta);
  const valueLoss =
    quantityDelta < 0 ? Math.round(absQty * product.buyingPrice * 100) / 100 : 0;

  const batch = writeBatch(db);
  const adjRef = doc(db, 'businesses', businessId, 'adjustments', adjId);

  batch.set(adjRef, {
    businessId,
    productId: product.id,
    productName: product.name,
    variation: product.variation,
    unit: product.unit,
    adjustmentType,
    quantityDelta,
    estimatedValueLoss: valueLoss,
    qualityCondition: clampString(qualityCondition || adjustmentType, 100),
    reason: cleanReason,
    status: shouldApprove ? 'approved' : 'pending',
    requestedBy: actor.uid,
    requestedByName: actor.name,
    reviewedBy: shouldApprove ? actor.uid : '',
    reviewedByName: shouldApprove ? actor.name : '',
    reviewNotes: shouldApprove ? 'Approved directly upon submission' : '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (shouldApprove) {
    const prevStock = product.currentStock;
    const nextStock = Math.max(0, Math.round((prevStock + quantityDelta) * 100) / 100);
    const isWastage = adjustmentType !== 'count_correction' && quantityDelta < 0;
    const nextDamaged = isWastage
      ? Math.round((product.damagedStock + absQty) * 100) / 100
      : product.damagedStock;

    batch.update(doc(db, 'businesses', businessId, 'products', product.id), {
      currentStock: nextStock,
      damagedStock: nextDamaged,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'businesses', businessId, 'stockMovements', generateDocId('mov')), {
      businessId,
      productId: product.id,
      productName: product.name,
      variation: product.variation,
      unit: product.unit,
      movementType: isWastage ? 'wastage_out' : 'adjustment',
      quantityDelta,
      previousBalance: prevStock,
      newBalance: nextStock,
      referenceId: adjId,
      reason: `${adjustmentType}: ${cleanReason}`,
      performedBy: actor.uid,
      performedByName: actor.name,
      createdAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'businesses', businessId, 'auditLogs', generateDocId('log')), {
    businessId,
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    action: shouldApprove ? 'ADJUSTMENT_APPROVED' : 'ADJUSTMENT_REQUESTED',
    entityType: 'adjustment',
    entityId: adjId,
    summary: clampString(
      `${shouldApprove ? 'Recorded & approved' : 'Submitted'} ${adjustmentType} (${quantityDelta} ${product.unit}) on ${product.name}: ${cleanReason}`,
      SCHEMA_LIMITS.SUMMARY_MAX
    ),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `businesses/${businessId}/adjustments/${adjId}`);
  }
}

export async function reviewStockAdjustment(params: {
  businessId: string;
  actor: ActorContext;
  adjustment: StockAdjustment;
  product: Product | undefined;
  decision: 'approved' | 'rejected';
  reviewNotes: string;
}): Promise<void> {
  const { businessId, actor, adjustment, product, decision, reviewNotes } = params;
  const batch = writeBatch(db);
  const adjRef = doc(db, 'businesses', businessId, 'adjustments', adjustment.id);
  const cleanReview = clampString(reviewNotes, SCHEMA_LIMITS.NOTES_MAX);

  batch.update(adjRef, {
    status: decision,
    reviewedBy: actor.uid,
    reviewedByName: actor.name,
    reviewNotes: cleanReview,
    updatedAt: serverTimestamp(),
  });

  if (decision === 'approved' && product) {
    const prevStock = product.currentStock;
    const nextStock = Math.max(0, Math.round((prevStock + adjustment.quantityDelta) * 100) / 100);
    const isWastage = adjustment.adjustmentType !== 'count_correction' && adjustment.quantityDelta < 0;
    const absQty = Math.abs(adjustment.quantityDelta);
    const nextDamaged = isWastage
      ? Math.round((product.damagedStock + absQty) * 100) / 100
      : product.damagedStock;

    batch.update(doc(db, 'businesses', businessId, 'products', product.id), {
      currentStock: nextStock,
      damagedStock: nextDamaged,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'businesses', businessId, 'stockMovements', generateDocId('mov')), {
      businessId,
      productId: product.id,
      productName: product.name,
      variation: product.variation,
      unit: product.unit,
      movementType: isWastage ? 'wastage_out' : 'adjustment',
      quantityDelta: adjustment.quantityDelta,
      previousBalance: prevStock,
      newBalance: nextStock,
      referenceId: adjustment.id,
      reason: `Approved ${adjustment.adjustmentType}: ${adjustment.reason}`,
      performedBy: actor.uid,
      performedByName: actor.name,
      createdAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'businesses', businessId, 'auditLogs', generateDocId('log')), {
    businessId,
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    action: decision === 'approved' ? 'ADJUSTMENT_APPROVED' : 'ADJUSTMENT_REJECTED',
    entityType: 'adjustment',
    entityId: adjustment.id,
    summary: clampString(
      `${decision === 'approved' ? 'Approved' : 'Rejected'} ${adjustment.adjustmentType} (${adjustment.quantityDelta} ${adjustment.unit}) for ${adjustment.productName}`,
      SCHEMA_LIMITS.SUMMARY_MAX
    ),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `businesses/${businessId}/adjustments/${adjustment.id}`);
  }
}

export async function recordExpenseEntry(params: {
  businessId: string;
  actor: ActorContext;
  category: ExpenseCategory;
  description: string;
  amount: number;
  expenseDate: string;
  paymentMethod: Exclude<PaymentMethod, 'Credit'>;
}): Promise<void> {
  const expId = generateDocId('exp');
  const cleanDesc = clampString(params.description, SCHEMA_LIMITS.EXPENSE_DESC_MAX);
  const amt = clampPositive(params.amount, 1);
  const safeDate = SCHEMA_LIMITS.DATE_PATTERN.test(params.expenseDate)
    ? params.expenseDate
    : getTodayDateString();

  const batch = writeBatch(db);
  batch.set(doc(db, 'businesses', params.businessId, 'expenses', expId), {
    businessId: params.businessId,
    category: params.category,
    description: cleanDesc,
    amount: amt,
    expenseDate: safeDate,
    paymentMethod: params.paymentMethod,
    recordedBy: params.actor.uid,
    recordedByName: params.actor.name,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'businesses', params.businessId, 'auditLogs', generateDocId('log')), {
    businessId: params.businessId,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    action: 'EXPENSE_RECORDED',
    entityType: 'expense',
    entityId: expId,
    summary: clampString(
      `Recorded ${params.category} expense (${amt.toLocaleString()}): ${cleanDesc}`,
      SCHEMA_LIMITS.SUMMARY_MAX
    ),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `businesses/${params.businessId}/expenses/${expId}`);
  }
}

export async function deleteExpenseEntry(params: {
  businessId: string;
  actor: ActorContext;
  expense: ExpenseRecord;
}): Promise<void> {
  try {
    await deleteDoc(doc(db, 'businesses', params.businessId, 'expenses', params.expense.id));
    await setDoc(doc(db, 'businesses', params.businessId, 'auditLogs', generateDocId('log')), {
      businessId: params.businessId,
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      action: 'EXPENSE_DELETED',
      entityType: 'expense',
      entityId: params.expense.id,
      summary: clampString(
        `Removed expense "${params.expense.description}" (${params.expense.amount.toLocaleString()})`,
        SCHEMA_LIMITS.SUMMARY_MAX
      ),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `businesses/${params.businessId}/expenses/${params.expense.id}`);
  }
}

export async function createTeamInvite(params: {
  businessId: string;
  businessName: string;
  actor: ActorContext;
  invitedEmail: string;
  role: Exclude<StaffRole, 'owner'>;
}): Promise<void> {
  const inviteId = generateDocId('inv');
  const cleanEmail = clampString(params.invitedEmail.toLowerCase(), SCHEMA_LIMITS.EMAIL_MAX);
  const batch = writeBatch(db);

  batch.set(doc(db, 'invites', inviteId), {
    businessId: params.businessId,
    businessName: clampString(params.businessName, SCHEMA_LIMITS.BUSINESS_NAME_MAX),
    invitedEmail: cleanEmail,
    role: params.role,
    invitedBy: params.actor.uid,
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'businesses', params.businessId, 'auditLogs', generateDocId('log')), {
    businessId: params.businessId,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    action: 'INVITE_SENT',
    entityType: 'member',
    entityId: inviteId,
    summary: clampString(`Invited staff account (${params.role}) to workspace`, SCHEMA_LIMITS.SUMMARY_MAX),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `invites/${inviteId}`);
  }
}

export async function revokeTeamInvite(params: {
  businessId: string;
  actor: ActorContext;
  inviteId: string;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'invites', params.inviteId), {
    status: 'revoked',
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'businesses', params.businessId, 'auditLogs', generateDocId('log')), {
    businessId: params.businessId,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    action: 'INVITE_REVOKED',
    entityType: 'member',
    entityId: params.inviteId,
    summary: `Revoked pending staff invitation ${params.inviteId}`,
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `invites/${params.inviteId}`);
  }
}

export async function updateMemberRoleOrStatus(params: {
  businessId: string;
  actor: ActorContext;
  member: BusinessMember;
  newRole: StaffRole;
  newStatus: 'active' | 'suspended';
}): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'businesses', params.businessId, 'members', params.member.uid), {
    role: params.newRole,
    status: params.newStatus,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'businesses', params.businessId, 'auditLogs', generateDocId('log')), {
    businessId: params.businessId,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    action: 'MEMBER_ROLE_UPDATED',
    entityType: 'member',
    entityId: params.member.uid,
    summary: clampString(
      `Updated ${params.member.displayName} to ${params.newRole} (${params.newStatus})`,
      SCHEMA_LIMITS.SUMMARY_MAX
    ),
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `businesses/${params.businessId}/members/${params.member.uid}`);
  }
}

export async function listBusinessInvitesSentBy(uid: string, businessId: string): Promise<BusinessInvite[]> {
  try {
    const q = query(
      collection(db, 'invites'),
      where('invitedBy', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<BusinessInvite, 'id'>) }))
      .filter((inv) => inv.businessId === businessId);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'invites');
  }
}

export async function logBackupExport(params: {
  businessId: string;
  actor: ActorContext;
  format: 'JSON' | 'CSV';
}): Promise<void> {
  try {
    await setDoc(doc(db, 'businesses', params.businessId, 'auditLogs', generateDocId('log')), {
      businessId: params.businessId,
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      action: 'BACKUP_EXPORTED',
      entityType: 'business',
      entityId: params.businessId,
      summary: `Exported ${params.format} backup snapshot of workspace records`,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `businesses/${params.businessId}/auditLogs`);
  }
}

export async function fetchStockMovementsOnce(businessId: string): Promise<StockMovement[]> {
  try {
    const q = query(
      collection(db, 'businesses', businessId, 'stockMovements'),
      orderBy('createdAt', 'desc'),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StockMovement, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `businesses/${businessId}/stockMovements`);
  }
}

export async function fetchAuditLogsOnce(businessId: string): Promise<AuditLog[]> {
  try {
    const q = query(
      collection(db, 'businesses', businessId, 'auditLogs'),
      orderBy('createdAt', 'desc'),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `businesses/${businessId}/auditLogs`);
  }
}
