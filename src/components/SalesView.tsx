import React, { useMemo, useState } from 'react';
import { Plus, RotateCcw, Search, ShoppingCart, Trash2, X } from 'lucide-react';
import { formatMoney, getTodayDateString } from '../lib/validation';
import type { PaymentMethod, Product, SaleRecord } from '../types/stockwise';

interface SalesViewProps {
  currency: string;
  products: Product[];
  sales: SaleRecord[];
  composerOpen: boolean;
  onOpenComposer: () => void;
  onCloseComposer: () => void;
  onRecordSale: (data: {
    paymentMethod: PaymentMethod;
    customerName: string;
    saleDate: string;
    items: Array<{ product: Product; quantity: number; unitPrice: number }>;
  }) => Promise<string>;
  onProcessReturn: (sale: SaleRecord, product: Product | undefined, reason: string) => Promise<void>;
}

interface CartLine {
  productId: string;
  quantity: number;
  unitPrice: number;
}

export const SalesView: React.FC<SalesViewProps> = ({
  currency,
  products,
  sales,
  composerOpen,
  onOpenComposer,
  onCloseComposer,
  onRecordSale,
  onProcessReturn,
}) => {
  const activeProducts = useMemo(
    () => products.filter((p) => p.status === 'active' && p.currentStock > 0),
    [products]
  );

  const [selectedProductId, setSelectedProductId] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [saleDate, setSaleDate] = useState(getTodayDateString());
  const [submitting, setSubmitting] = useState(false);
  const [saleError, setSaleError] = useState<string | null>(null);
  const [lastReceipt, setLastReceipt] = useState<string | null>(null);

  // History filters
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'returned'>('all');

  // Return modal
  const [returnTarget, setReturnTarget] = useState<SaleRecord | null>(null);
  const [returnReason, setReturnReason] = useState('');
  const [returning, setReturning] = useState(false);
  const [returnError, setReturnError] = useState<string | null>(null);

  const productMap = useMemo(() => {
    const m = new Map<string, Product>();
    products.forEach((p) => m.set(p.id, p));
    return m;
  }, [products]);

  const addProductToCart = (pid: string) => {
    if (!pid) return;
    const prod = productMap.get(pid);
    if (!prod) return;
    setCart((prev) => {
      const existing = prev.find((c) => c.productId === pid);
      if (existing) {
        return prev.map((c) =>
          c.productId === pid
            ? { ...c, quantity: Math.min(prod.currentStock, c.quantity + 1) }
            : c
        );
      }
      return [...prev, { productId: pid, quantity: 1, unitPrice: prod.sellingPrice }];
    });
    setSelectedProductId('');
  };

  const cartTotal = useMemo(
    () => cart.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0),
    [cart]
  );

  const handleConfirmSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) {
      setSaleError('Add at least one product to the sale.');
      return;
    }

    const prepared: Array<{ product: Product; quantity: number; unitPrice: number }> = [];
    for (const line of cart) {
      const prod = productMap.get(line.productId);
      if (!prod) continue;
      if (line.quantity <= 0 || line.quantity > prod.currentStock) {
        setSaleError(
          `Quantity for ${prod.name} must be between 0 and ${prod.currentStock} ${prod.unit}.`
        );
        return;
      }
      prepared.push({ product: prod, quantity: line.quantity, unitPrice: line.unitPrice });
    }

    setSaleError(null);
    setSubmitting(true);
    try {
      const receipt = await onRecordSale({
        paymentMethod,
        customerName: customerName.trim() || 'Walk-in Customer',
        saleDate,
        items: prepared,
      });
      setLastReceipt(receipt);
      setCart([]);
      setCustomerName('Walk-in Customer');
      onCloseComposer();
    } catch (err) {
      setSaleError(err instanceof Error ? err.message : 'Could not record sale.');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredSales = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sales.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (dateFilter && s.saleDate !== dateFilter) return false;
      if (!q) return true;
      return (
        s.receiptNumber.toLowerCase().includes(q) ||
        s.productName.toLowerCase().includes(q) ||
        s.customerName.toLowerCase().includes(q)
      );
    });
  }, [sales, searchQuery, dateFilter, statusFilter]);

  const handleReturnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnTarget) return;
    if (returnReason.trim().length < 3) {
      setReturnError('Enter a clear reason (at least 3 characters).');
      return;
    }
    setReturnError(null);
    setReturning(true);
    try {
      await onProcessReturn(
        returnTarget,
        productMap.get(returnTarget.productId),
        returnReason.trim()
      );
      setReturnTarget(null);
      setReturnReason('');
    } catch (err) {
      setReturnError(err instanceof Error ? err.message : 'Unable to process return.');
    } finally {
      setReturning(false);
    }
  };

  return (
    <div className="space-y-6">
      {lastReceipt && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3 flex items-center justify-between text-sm text-emerald-900">
          <span>
            Sale recorded under receipt <strong className="font-mono">{lastReceipt}</strong> and
            stock balances updated atomically.
          </span>
          <button
            type="button"
            onClick={() => setLastReceipt(null)}
            className="text-xs font-medium underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Sale Recorder Panel */}
      {composerOpen && (
        <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-200 pb-4">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 text-emerald-800" />
              <h2 className="font-display text-base font-bold text-slate-900">
                Record Confirmed Sale
              </h2>
            </div>
            <button
              type="button"
              onClick={onCloseComposer}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Close
            </button>
          </div>

          {saleError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
              {saleError}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            <select
              value={selectedProductId}
              onChange={(e) => addProductToCart(e.target.value)}
              aria-label="Select product to add to sale"
              className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
            >
              <option value="">Select an available product to add...</option>
              {activeProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.variation || 'Standard'}) — {p.currentStock} {p.unit} left ·{' '}
                  {formatMoney(p.sellingPrice, currency)}
                </option>
              ))}
            </select>
          </div>

          {cart.length > 0 && (
            <form onSubmit={handleConfirmSale} className="space-y-5">
              <div className="overflow-x-auto border border-slate-200 rounded-md">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                      <th className="py-2.5 px-3">Item</th>
                      <th className="py-2.5 px-3 text-right">Available</th>
                      <th className="py-2.5 px-3 text-right">Qty</th>
                      <th className="py-2.5 px-3 text-right">Unit Price ({currency})</th>
                      <th className="py-2.5 px-3 text-right">Line Total</th>
                      <th className="py-2.5 px-3"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {cart.map((line) => {
                      const prod = productMap.get(line.productId);
                      if (!prod) return null;
                      return (
                        <tr key={line.productId}>
                          <td className="py-2.5 px-3">
                            <div className="font-medium text-slate-900">{prod.name}</div>
                            <div className="text-slate-500">{prod.variation || prod.unit}</div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                            {prod.currentStock} {prod.unit}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <input
                              type="number"
                              min="0.01"
                              max={prod.currentStock}
                              step="any"
                              value={line.quantity}
                              onChange={(e) => {
                                const val = Number(e.target.value) || 0;
                                setCart((prev) =>
                                  prev.map((c) =>
                                    c.productId === line.productId ? { ...c, quantity: val } : c
                                  )
                                );
                              }}
                              className="w-20 px-2 py-1 text-right font-mono border border-slate-300 rounded"
                            />
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={line.unitPrice}
                              onChange={(e) => {
                                const val = Number(e.target.value) || 0;
                                setCart((prev) =>
                                  prev.map((c) =>
                                    c.productId === line.productId ? { ...c, unitPrice: val } : c
                                  )
                                );
                              }}
                              className="w-28 px-2 py-1 text-right font-mono border border-slate-300 rounded"
                            />
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                            {formatMoney(line.quantity * line.unitPrice, currency)}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              aria-label="Remove line"
                              onClick={() =>
                                setCart((prev) =>
                                  prev.filter((c) => c.productId !== line.productId)
                                )
                              }
                              className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Payment Method
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    <option value="Cash">Cash</option>
                    <option value="Mobile Money">Mobile Money</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Credit">Credit</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Customer Name
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Sale Date
                  </label>
                  <input
                    type="date"
                    value={saleDate}
                    onChange={(e) => setSaleDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="text-sm text-slate-700">
                  Total Receipt Amount:{' '}
                  <strong className="font-mono tabular-nums text-lg text-slate-900">
                    {formatMoney(cartTotal, currency)}
                  </strong>
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-800 rounded-md hover:bg-emerald-900 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  {submitting ? 'Confirming Sale...' : 'Confirm Sale & Deduct Stock'}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Search & History Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search receipt, product, or customer..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-700"
            />
          </div>

          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label="Filter by sale date"
            className="px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
          />

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
            {(['all', 'completed', 'returned'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded capitalize transition-colors cursor-pointer ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {!composerOpen && (
          <button
            type="button"
            onClick={onOpenComposer}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-md hover:bg-emerald-900 transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start lg:self-auto"
          >
            <Plus className="w-4 h-4" />
            Record New Sale
          </button>
        )}
      </div>

      {/* Sales Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {filteredSales.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-600">
            No sales records match your current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-3 px-4">Date & Receipt</th>
                  <th className="py-3 px-4">Product Sold</th>
                  <th className="py-3 px-4">Customer & Payment</th>
                  <th className="py-3 px-4 text-right">Qty</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4">Recorded By</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Return</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredSales.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-mono font-medium text-slate-900">{s.receiptNumber}</div>
                      <div className="font-mono text-slate-500 mt-0.5">{s.saleDate}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{s.productName}</div>
                      <div className="text-slate-500 mt-0.5">{s.variation || 'Standard'}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-800">{s.customerName}</div>
                      <div className="text-slate-500 mt-0.5">{s.paymentMethod}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                      {s.quantity} {s.unit}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {formatMoney(s.totalAmount, currency)}
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                      {s.recordedByName}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {s.status === 'returned' ? (
                        <div>
                          <span className="font-semibold text-red-700">Returned</span>
                          {s.returnReason && (
                            <div className="text-slate-500 max-w-[160px] truncate" title={s.returnReason}>
                              {s.returnReason}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="font-medium text-emerald-700">Completed</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {s.status === 'completed' && (
                        <button
                          type="button"
                          onClick={() => {
                            setReturnTarget(s);
                            setReturnReason('');
                            setReturnError(null);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-100 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Return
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

      {/* Return Modal */}
      {returnTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900">
                Process Sale Return ({returnTarget.receiptNumber})
              </h3>
              <button
                type="button"
                onClick={() => setReturnTarget(null)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Returning <strong>{returnTarget.quantity} {returnTarget.unit}</strong> of{' '}
              <strong>{returnTarget.productName}</strong> will restore the balance to inventory and
              log an audit entry.
            </p>
            <form onSubmit={handleReturnSubmit} className="space-y-4">
              {returnError && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded text-xs text-red-800">
                  {returnError}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Reason for Return
                </label>
                <textarea
                  rows={3}
                  required
                  maxLength={250}
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  placeholder="e.g., Customer exchanged for Size 43"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-700"
                />
              </div>
              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setReturnTarget(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={returning}
                  className="px-4 py-2 text-xs font-semibold text-white bg-red-700 rounded-md hover:bg-red-800 disabled:opacity-60 cursor-pointer"
                >
                  {returning ? 'Processing...' : 'Confirm Return'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
