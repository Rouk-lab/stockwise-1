import React, { useEffect, useMemo, useState } from 'react';
import { Download, FileSpreadsheet, RefreshCw, Upload } from 'lucide-react';
import { fetchStockMovementsOnce } from '../lib/stockwiseService';
import { formatMoney, getTodayDateString } from '../lib/validation';
import { canViewFinancials } from '../types/stockwise';
import type {
  Business,
  ExpenseRecord,
  Product,
  PurchaseRecord,
  SaleRecord,
  StaffRole,
  StockAdjustment,
  StockMovement,
} from '../types/stockwise';

interface ReportsBackupViewProps {
  business: Business;
  memberRole: StaffRole;
  products: Product[];
  sales: SaleRecord[];
  purchases: PurchaseRecord[];
  adjustments: StockAdjustment[];
  expenses: ExpenseRecord[];
  onLogExport: (format: 'JSON' | 'CSV') => Promise<void>;
}

export const ReportsBackupView: React.FC<ReportsBackupViewProps> = ({
  business,
  memberRole,
  products,
  sales,
  purchases,
  adjustments,
  expenses,
  onLogExport,
}) => {
  const [activeTab, setActiveTab] = useState<'summary' | 'movements' | 'backup'>('summary');
  const [period, setPeriod] = useState<'today' | '7d' | '30d' | 'all'>('30d');
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loadingMovements, setLoadingMovements] = useState(false);
  const [movementSearch, setMovementSearch] = useState('');
  const [inspectedBackup, setInspectedBackup] = useState<{
    exportedAt?: string;
    businessName?: string;
    counts?: Record<string, number>;
  } | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);

  const showFinancials = canViewFinancials(memberRole);

  useEffect(() => {
    if (activeTab !== 'movements') return;
    let active = true;
    setLoadingMovements(true);
    fetchStockMovementsOnce(business.id)
      .then((list) => {
        if (active) setMovements(list);
      })
      .finally(() => {
        if (active) setLoadingMovements(false);
      });
    return () => {
      active = false;
    };
  }, [activeTab, business.id]);

  const cutoffDate = useMemo(() => {
    if (period === 'all') return '';
    const d = new Date();
    if (period === '7d') d.setDate(d.getDate() - 7);
    if (period === '30d') d.setDate(d.getDate() - 30);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }, [period]);

  const periodMetrics = useMemo(() => {
    const inPeriod = (dateStr: string) => {
      if (!cutoffDate) return true;
      if (period === 'today') return dateStr === getTodayDateString();
      return dateStr >= cutoffDate;
    };

    const completedSales = sales.filter(
      (s) => s.status === 'completed' && inPeriod(s.saleDate)
    );
    const returnedSales = sales.filter(
      (s) => s.status === 'returned' && inPeriod(s.saleDate)
    );
    const periodPurchases = purchases.filter(
      (p) => p.status === 'received' && inPeriod(p.receivedDate)
    );
    const periodExpenses = expenses.filter((e) => inPeriod(e.expenseDate));

    const salesRevenue = completedSales.reduce((sum, s) => sum + s.totalAmount, 0);
    const estimatedCogs = completedSales.reduce(
      (sum, s) => sum + s.buyingPriceAtSale * s.quantity,
      0
    );
    const grossProfit = salesRevenue - estimatedCogs;
    const purchaseTotal = periodPurchases.reduce((sum, p) => sum + p.totalCost, 0);
    const expenseTotal = periodExpenses.reduce((sum, e) => sum + e.amount, 0);
    const approvedLoss = adjustments
      .filter((a) => a.status === 'approved' && a.adjustmentType !== 'count_correction')
      .reduce((sum, a) => sum + a.estimatedValueLoss, 0);
    const netResult = grossProfit - expenseTotal - approvedLoss;

    const productSales = new Map<string, { name: string; unit: string; qty: number; rev: number }>();
    for (const p of products.filter((pr) => pr.status === 'active')) {
      productSales.set(p.id, { name: p.name, unit: p.unit, qty: 0, rev: 0 });
    }
    for (const s of completedSales) {
      const entry = productSales.get(s.productId) ?? {
        name: s.productName,
        unit: s.unit,
        qty: 0,
        rev: 0,
      };
      entry.qty += s.quantity;
      entry.rev += s.totalAmount;
      productSales.set(s.productId, entry);
    }
    const ranked = Array.from(productSales.values()).sort((a, b) => b.rev - a.rev);

    return {
      salesRevenue,
      estimatedCogs,
      grossProfit,
      purchaseTotal,
      expenseTotal,
      approvedLoss,
      netResult,
      completedCount: completedSales.length,
      returnedCount: returnedSales.length,
      highestSelling: ranked.slice(0, 5),
      lowestSelling: [...ranked].reverse().slice(0, 5),
    };
  }, [sales, purchases, expenses, adjustments, products, cutoffDate, period]);

  const filteredMovements = useMemo(() => {
    const q = movementSearch.trim().toLowerCase();
    if (!q) return movements;
    return movements.filter(
      (m) =>
        m.productName.toLowerCase().includes(q) ||
        m.referenceId.toLowerCase().includes(q) ||
        m.reason.toLowerCase().includes(q) ||
        m.performedByName.toLowerCase().includes(q)
    );
  }, [movements, movementSearch]);

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJsonBackup = async () => {
    const snapshot = {
      exportedAt: new Date().toISOString(),
      business: {
        id: business.id,
        name: business.name,
        businessType: business.businessType,
        currency: business.currency,
        location: business.location,
      },
      products,
      sales,
      purchases,
      adjustments,
      expenses,
    };
    downloadFile(
      JSON.stringify(snapshot, null, 2),
      `stockwise-backup-${getTodayDateString()}.json`,
      'application/json'
    );
    await onLogExport('JSON');
  };

  const handleExportInventoryCsv = async () => {
    const headers = [
      'SKU',
      'Name',
      'Category',
      'Variation',
      'Unit',
      'QualityGrade',
      'CurrentStock',
      'ReorderLevel',
      'BuyingPrice',
      'SellingPrice',
      'DamagedStock',
    ];
    const rows = products.map((p) =>
      [
        p.sku,
        `"${p.name.replace(/"/g, '""')}"`,
        `"${p.category.replace(/"/g, '""')}"`,
        `"${p.variation.replace(/"/g, '""')}"`,
        p.unit,
        `"${p.qualityGrade}"`,
        p.currentStock,
        p.reorderLevel,
        p.buyingPrice,
        p.sellingPrice,
        p.damagedStock,
      ].join(',')
    );
    downloadFile(
      [headers.join(','), ...rows].join('\n'),
      `stockwise-inventory-${getTodayDateString()}.csv`,
      'text/csv'
    );
    await onLogExport('CSV');
  };

  const handleInspectBackupFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupError(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || !parsed.business || !Array.isArray(parsed.products)) {
          setBackupError('Selected file does not match a valid StockWise JSON backup schema.');
          setInspectedBackup(null);
          return;
        }
        setInspectedBackup({
          exportedAt: parsed.exportedAt,
          businessName: parsed.business.name,
          counts: {
            products: Array.isArray(parsed.products) ? parsed.products.length : 0,
            sales: Array.isArray(parsed.sales) ? parsed.sales.length : 0,
            purchases: Array.isArray(parsed.purchases) ? parsed.purchases.length : 0,
            adjustments: Array.isArray(parsed.adjustments) ? parsed.adjustments.length : 0,
            expenses: Array.isArray(parsed.expenses) ? parsed.expenses.length : 0,
          },
        });
      } catch {
        setBackupError('Could not parse JSON backup file.');
        setInspectedBackup(null);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation Tabs */}
      <div className="bg-white border border-slate-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
          {(
            [
              ['summary', 'Performance & Profit'],
              ['movements', 'Stock Movement Ledger'],
              ['backup', 'Backup & Recovery'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {activeTab === 'summary' && (
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
            {(
              [
                ['today', 'Today'],
                ['7d', '7 Days'],
                ['30d', '30 Days'],
                ['all', 'All Time'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setPeriod(k)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  period === k
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {activeTab === 'summary' && (
        <div className="space-y-6">
          {showFinancials ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-lg p-5">
                  <div className="text-xs text-slate-500">Sales Revenue</div>
                  <div className="mt-2 font-mono tabular-nums text-xl font-bold text-slate-900">
                    {formatMoney(periodMetrics.salesRevenue, business.currency)}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    {periodMetrics.completedCount} completed · {periodMetrics.returnedCount} returned
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-5">
                  <div className="text-xs text-slate-500">Estimated Gross Profit</div>
                  <div className="mt-2 font-mono tabular-nums text-xl font-bold text-emerald-800">
                    {formatMoney(periodMetrics.grossProfit, business.currency)}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    Est. COGS: {formatMoney(periodMetrics.estimatedCogs, business.currency)}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-5">
                  <div className="text-xs text-slate-500">Purchases & Operating Expenses</div>
                  <div className="mt-2 font-mono tabular-nums text-xl font-bold text-slate-900">
                    {formatMoney(periodMetrics.expenseTotal, business.currency)}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    Stock deliveries: {formatMoney(periodMetrics.purchaseTotal, business.currency)}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-5">
                  <div className="text-xs text-slate-500">Estimated Net Operating Result</div>
                  <div
                    className={`mt-2 font-mono tabular-nums text-xl font-bold ${
                      periodMetrics.netResult < 0 ? 'text-red-700' : 'text-slate-900'
                    }`}
                  >
                    {formatMoney(periodMetrics.netResult, business.currency)}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    Less approved wastage ({formatMoney(periodMetrics.approvedLoss, business.currency)})
                  </div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-4 text-xs text-slate-600">
                <strong className="text-slate-900">Financial accuracy disclaimer:</strong> Sales
                revenue represents gross customer receipts for completed transactions. Estimated
                gross and net operating results depend strictly on recorded buying prices,
                deliveries, wastage approvals, and expenses, and should not be treated as audited
                financial statements when entries are incomplete.
              </div>
            </>
          ) : (
            <div className="bg-white border border-slate-200 rounded-lg p-5 text-sm text-slate-600">
              Detailed profit, purchase cost, and operating expense summaries are restricted to
              Owner and Manager roles. You can still inspect stock movement history and export
              permitted inventory records.
            </div>
          )}

          {/* Highest & Lowest Selling Products */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 font-semibold text-sm text-slate-900">
                Highest Selling Products
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="py-2.5 px-4">Product</th>
                    <th className="py-2.5 px-4 text-right">Qty</th>
                    <th className="py-2.5 px-4 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {periodMetrics.highestSelling.map((r) => (
                    <tr key={`hi-${r.name}`}>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{r.name}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {r.qty} {r.unit}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium">
                        {formatMoney(r.rev, business.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 font-semibold text-sm text-slate-900">
                Slowest Moving Products
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="py-2.5 px-4">Product</th>
                    <th className="py-2.5 px-4 text-right">Qty</th>
                    <th className="py-2.5 px-4 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {periodMetrics.lowestSelling.map((r) => (
                    <tr key={`lo-${r.name}`}>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{r.name}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {r.qty} {r.unit}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {formatMoney(r.rev, business.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'movements' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <input
              type="text"
              value={movementSearch}
              onChange={(e) => setMovementSearch(e.target.value)}
              placeholder="Search movement by product, reference, reason, or staff..."
              className="flex-1 max-w-md px-3.5 py-2 text-sm border border-slate-300 rounded-md"
            />
            <button
              type="button"
              onClick={() => {
                setLoadingMovements(true);
                fetchStockMovementsOnce(business.id)
                  .then(setMovements)
                  .finally(() => setLoadingMovements(false));
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer self-start sm:self-auto"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh Ledger
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            {loadingMovements ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Loading stock movement ledger...
              </div>
            ) : filteredMovements.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-600">
                No stock movement records found.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                      <th className="py-3 px-4">Product</th>
                      <th className="py-3 px-4">Movement Type</th>
                      <th className="py-3 px-4 text-right">Prev</th>
                      <th className="py-3 px-4 text-right">Change</th>
                      <th className="py-3 px-4 text-right">New Balance</th>
                      <th className="py-3 px-4">Reason / Reference</th>
                      <th className="py-3 px-4">Staff</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {filteredMovements.map((m) => (
                      <tr key={m.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">{m.productName}</div>
                          <div className="text-slate-500">{m.variation || m.unit}</div>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-700 whitespace-nowrap">
                          {m.movementType}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500">
                          {m.previousBalance}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${
                            m.quantityDelta < 0 ? 'text-red-700' : 'text-emerald-700'
                          }`}
                        >
                          {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta} {m.unit}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {m.newBalance} {m.unit}
                        </td>
                        <td className="py-3 px-4 text-slate-700 max-w-xs">{m.reason}</td>
                        <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                          {m.performedByName}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'backup' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900">
              Export Business Records Backup
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Download an offline snapshot of your products, sales, supplier purchases, quality
              adjustments, and expenses so your records stay protected and portable.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleExportJsonBackup}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F2438] rounded-md hover:bg-[#16334F] cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                Download Full JSON Backup
              </button>
              <button
                type="button"
                onClick={handleExportInventoryCsv}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-slate-800 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4" />
                Export Inventory CSV
              </button>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900">
              Verify Backup Integrity
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Select a previously exported StockWise JSON backup file to validate its structure and
              inspect record counts before recovery.
            </p>
            <label className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-slate-800 bg-slate-100 border border-slate-300 rounded-md hover:bg-slate-200 cursor-pointer">
              <Upload className="w-4 h-4" />
              Select Backup File (.json)
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleInspectBackupFile}
                className="sr-only"
              />
            </label>

            {backupError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded text-xs text-red-800">
                {backupError}
              </div>
            )}

            {inspectedBackup && (
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-md text-xs space-y-1.5 text-emerald-950">
                <div className="font-semibold">
                  Verified Backup: {inspectedBackup.businessName}
                </div>
                <div>Exported: {inspectedBackup.exportedAt}</div>
                <div className="font-mono pt-1">
                  Products: {inspectedBackup.counts?.products} · Sales:{' '}
                  {inspectedBackup.counts?.sales} · Purchases:{' '}
                  {inspectedBackup.counts?.purchases} · Adjustments:{' '}
                  {inspectedBackup.counts?.adjustments} · Expenses:{' '}
                  {inspectedBackup.counts?.expenses}
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
