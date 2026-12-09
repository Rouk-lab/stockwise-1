import React, { useMemo, useState } from 'react';
import { Check, Plus, Search, Truck } from 'lucide-react';
import { formatMoney, getTodayDateString } from '../lib/validation';
import type { Product, PurchaseRecord } from '../types/stockwise';

interface PurchasesViewProps {
  currency: string;
  products: Product[];
  purchases: PurchaseRecord[];
  onCreatePurchase: (data: {
    product: Product;
    supplierName: string;
    supplierContact: string;
    quantity: number;
    unitCost: number;
    status: 'pending' | 'received';
    receivedDate: string;
    notes: string;
  }) => Promise<void>;
  onConfirmDelivery: (purchase: PurchaseRecord, product: Product | undefined) => Promise<void>;
}

export const PurchasesView: React.FC<PurchasesViewProps> = ({
  currency,
  products,
  purchases,
  onCreatePurchase,
  onConfirmDelivery,
}) => {
  const [composerOpen, setComposerOpen] = useState(false);
  const [productId, setProductId] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [supplierContact, setSupplierContact] = useState('');
  const [quantity, setQuantity] = useState('10');
  const [unitCost, setUnitCost] = useState('');
  const [status, setStatus] = useState<'received' | 'pending'>('received');
  const [receivedDate, setReceivedDate] = useState(getTodayDateString());
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  const activeProducts = useMemo(
    () => products.filter((p) => p.status === 'active'),
    [products]
  );

  const productMap = useMemo(() => {
    const m = new Map<string, Product>();
    products.forEach((p) => m.set(p.id, p));
    return m;
  }, [products]);

  const handleSelectProduct = (pid: string) => {
    setProductId(pid);
    const p = productMap.get(pid);
    if (p) setUnitCost(String(p.buyingPrice));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const prod = productMap.get(productId);
    if (!prod) {
      setError('Please select a product.');
      return;
    }
    if (!supplierName.trim()) {
      setError('Supplier name is required.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onCreatePurchase({
        product: prod,
        supplierName: supplierName.trim(),
        supplierContact: supplierContact.trim(),
        quantity: Number(quantity) || 1,
        unitCost: Number(unitCost) || prod.buyingPrice,
        status,
        receivedDate,
        notes: notes.trim(),
      });
      setComposerOpen(false);
      setSupplierName('');
      setSupplierContact('');
      setNotes('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save purchase.');
    } finally {
      setSaving(false);
    }
  };

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return purchases;
    return purchases.filter(
      (p) =>
        p.productName.toLowerCase().includes(q) ||
        p.supplierName.toLowerCase().includes(q)
    );
  }, [purchases, searchTerm]);

  return (
    <div className="space-y-6">
      {composerOpen && (
        <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-200 pb-4">
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-emerald-800" />
              <h2 className="font-display text-base font-bold text-slate-900">
                Record Stock Purchase / Supplier Delivery
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Close
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Product
                </label>
                <select
                  required
                  value={productId}
                  onChange={(e) => handleSelectProduct(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="">Select product...</option>
                  {activeProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.variation || p.unit}) — Current: {p.currentStock} {p.unit}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Delivery Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'received' | 'pending')}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="received">Delivered Now (Update stock immediately)</option>
                  <option value="pending">Ordered / Pending Delivery</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Supplier Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  placeholder="e.g., Kikuubo Wholesale Depot"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Supplier Contact
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={supplierContact}
                  onChange={(e) => setSupplierContact(e.target.value)}
                  placeholder="Phone number or location"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Quantity
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Unit Buying Cost ({currency})
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  required
                  value={unitCost}
                  onChange={(e) => setUnitCost(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Date Received / Expected
                </label>
                <input
                  type="date"
                  value={receivedDate}
                  onChange={(e) => setReceivedDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Delivery Notes
              </label>
              <input
                type="text"
                maxLength={250}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Batch quality, invoice reference, or transport notes"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>

            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-md hover:bg-emerald-900 disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Purchase Record'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Search & Trigger Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search supplier or product..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-700"
          />
        </div>

        {!composerOpen && (
          <button
            type="button"
            onClick={() => setComposerOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-md hover:bg-emerald-900 transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Record Delivery
          </button>
        )}
      </div>

      {/* Purchase History Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-600">
            No supplier purchase records recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">Supplier</th>
                  <th className="py-3 px-4 text-right">Quantity</th>
                  <th className="py-3 px-4 text-right">Unit Cost</th>
                  <th className="py-3 px-4 text-right">Total Cost</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filtered.map((pur) => (
                  <tr key={pur.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-slate-700 whitespace-nowrap">
                      {pur.receivedDate}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{pur.productName}</div>
                      <div className="text-slate-500 mt-0.5">{pur.variation || 'Standard'}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-800">{pur.supplierName}</div>
                      {pur.supplierContact && (
                        <div className="text-slate-500 mt-0.5">{pur.supplierContact}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                      {pur.quantity} {pur.unit}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {formatMoney(pur.unitCost, currency)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {formatMoney(pur.totalCost, currency)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={
                          pur.status === 'received'
                            ? 'font-medium text-emerald-700'
                            : pur.status === 'pending'
                            ? 'font-semibold text-amber-700'
                            : 'text-slate-500'
                        }
                      >
                        {pur.status === 'received'
                          ? 'Received'
                          : pur.status === 'pending'
                          ? 'Pending'
                          : 'Cancelled'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {pur.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => onConfirmDelivery(pur, productMap.get(pur.productId))}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-emerald-800 rounded hover:bg-emerald-900 cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                          Confirm Delivery
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
