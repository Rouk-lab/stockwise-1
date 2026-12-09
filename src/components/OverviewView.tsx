import React, { useMemo, useState } from 'react';
import { AlertCircle, ArrowRight, Database, PackageOpen, TrendingUp } from 'lucide-react';
import { formatMoney } from '../lib/validation';
import { canManageProducts, canRecordSales, canViewFinancials } from '../types/stockwise';
import type {
  Business,
  ExpenseRecord,
  Product,
  PurchaseRecord,
  SaleRecord,
  StaffRole,
  StockAdjustment,
  WorkspaceSection,
} from '../types/stockwise';

interface OverviewViewProps {
  business: Business;
  memberRole: StaffRole;
  products: Product[];
  sales: SaleRecord[];
  purchases: PurchaseRecord[];
  adjustments: StockAdjustment[];
  expenses: ExpenseRecord[];
  loading: boolean;
  onNavigate: (section: WorkspaceSection) => void;
  onLoadStarterData: () => Promise<void>;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  business,
  memberRole,
  products,
  sales,
  purchases,
  adjustments,
  expenses,
  loading,
  onNavigate,
  onLoadStarterData,
}) => {
  const [seeding, setSeeding] = useState(false);
  const [seedError, setSeedError] = useState<string | null>(null);
  const showFinancials = canViewFinancials(memberRole);

  const metrics = useMemo(() => {
    const activeProducts = products.filter((p) => p.status === 'active');
    const lowStock = activeProducts.filter((p) => p.currentStock <= p.reorderLevel);
    const outOfStock = activeProducts.filter((p) => p.currentStock <= 0);
    const stockCostValue = activeProducts.reduce(
      (sum, p) => sum + p.currentStock * p.buyingPrice,
      0
    );

    const completedSales = sales.filter((s) => s.status === 'completed');
    const salesRevenue = completedSales.reduce((sum, s) => sum + s.totalAmount, 0);
    const estimatedCogs = completedSales.reduce(
      (sum, s) => sum + s.buyingPriceAtSale * s.quantity,
      0
    );
    const grossProfit = salesRevenue - estimatedCogs;
    const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
    const approvedWastageLoss = adjustments
      .filter((a) => a.status === 'approved' && a.adjustmentType !== 'count_correction')
      .reduce((sum, a) => sum + a.estimatedValueLoss, 0);
    const netOperatingResult = grossProfit - totalExpenses - approvedWastageLoss;
    const pendingApprovals = adjustments.filter((a) => a.status === 'pending');

    // Aggregate top products by sales revenue
    const byProduct = new Map<
      string,
      { name: string; variation: string; unit: string; qty: number; revenue: number }
    >();
    for (const s of completedSales) {
      const prev = byProduct.get(s.productId) ?? {
        name: s.productName,
        variation: s.variation,
        unit: s.unit,
        qty: 0,
        revenue: 0,
      };
      prev.qty += s.quantity;
      prev.revenue += s.totalAmount;
      byProduct.set(s.productId, prev);
    }
    const topSelling = Array.from(byProduct.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    const pendingDeliveries = purchases.filter((p) => p.status === 'pending').length;

    return {
      activeCount: activeProducts.length,
      lowStock,
      outOfStockCount: outOfStock.length,
      stockCostValue,
      salesRevenue,
      salesCount: completedSales.length,
      grossProfit,
      totalExpenses,
      approvedWastageLoss,
      netOperatingResult,
      pendingApprovals,
      topSelling,
      pendingDeliveries,
    };
  }, [products, sales, purchases, adjustments, expenses]);

  const handleSeed = async () => {
    setSeedError(null);
    setSeeding(true);
    try {
      await onLoadStarterData();
    } catch (err) {
      setSeedError(err instanceof Error ? err.message : 'Unable to load starter dataset.');
    } finally {
      setSeeding(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-lg animate-pulse" />
          ))}
        </div>
        <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />
      </div>
    );
  }

  if (products.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-8 max-w-2xl space-y-5">
        <div className="flex items-center gap-3 text-[#0F2438]">
          <PackageOpen className="w-6 h-6" />
          <h2 className="font-display text-xl font-bold">Your inventory ledger is ready</h2>
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">
          Start by adding your first product with its variation, unit of measurement, buying cost,
          and selling price—or load a sample Ugandan retail & wholesale catalog to explore StockWise
          workflows immediately.
        </p>

        {seedError && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-800">
            {seedError}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          {canManageProducts(memberRole) && (
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-800 rounded-md hover:bg-emerald-900 transition-colors cursor-pointer whitespace-nowrap"
            >
              Add First Product
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
          {memberRole === 'owner' && !business.seeded && (
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeed}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 bg-slate-100 border border-slate-300 rounded-md hover:bg-slate-200 transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <Database className="w-4 h-4" />
              {seeding ? 'Loading Sample Records...' : 'Load Starter Sample Dataset'}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Pending Approval Callout for Owner / Manager */}
      {showFinancials && metrics.pendingApprovals.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-amber-950">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              <strong>{metrics.pendingApprovals.length}</strong> stock adjustment or wastage{' '}
              {metrics.pendingApprovals.length === 1 ? 'request is' : 'requests are'} awaiting
              managerial review.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('quality')}
            className="text-xs font-semibold text-amber-900 underline underline-offset-4 hover:text-amber-700 cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            Review Approvals
          </button>
        </div>
      )}

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Active Products</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900">
            {metrics.activeCount}
          </div>
          <div className="mt-1.5 text-xs text-slate-600">
            {metrics.lowStock.length} low stock · {metrics.outOfStockCount} out of stock
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">
            {canRecordSales(memberRole) ? 'Sales Revenue (Completed)' : 'Pending Supplier Deliveries'}
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900">
            {canRecordSales(memberRole)
              ? formatMoney(metrics.salesRevenue, business.currency)
              : metrics.pendingDeliveries}
          </div>
          <div className="mt-1.5 text-xs text-slate-600">
            {canRecordSales(memberRole)
              ? `${metrics.salesCount} completed line sales recorded`
              : 'Awaiting delivery confirmation'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">
            {showFinancials ? 'Estimated Gross Profit' : 'Stock Items Needing Reorder'}
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900">
            {showFinancials
              ? formatMoney(metrics.grossProfit, business.currency)
              : metrics.lowStock.length}
          </div>
          <div className="mt-1.5 text-xs text-slate-600">
            {showFinancials
              ? 'Sales revenue less buying cost of goods sold'
              : 'At or below reorder threshold'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">
            {showFinancials ? 'Estimated Net Operating Result' : 'Stock Value at Cost'}
          </div>
          <div
            className={`mt-2 font-mono tabular-nums text-2xl font-bold ${
              showFinancials && metrics.netOperatingResult < 0 ? 'text-red-700' : 'text-slate-900'
            }`}
          >
            {showFinancials
              ? formatMoney(metrics.netOperatingResult, business.currency)
              : formatMoney(metrics.stockCostValue, business.currency)}
          </div>
          <div className="mt-1.5 text-xs text-slate-600">
            {showFinancials
              ? `After ${formatMoney(metrics.totalExpenses, business.currency)} expenses & wastage`
              : 'Current inventory valuation'}
          </div>
        </div>
      </div>

      {/* Explicit Profit vs Revenue Clarification (Proposal Section 5.5) */}
      {showFinancials && (
        <div className="bg-white border border-slate-200 rounded-lg px-5 py-3.5 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-3">
          <span>
            <strong className="text-slate-900">Accounting note:</strong> Gross profit and net
            operating result are estimates derived strictly from entered buying costs, sales,
            approved wastage ({formatMoney(metrics.approvedWastageLoss, business.currency)}), and
            recorded expenses. Incomplete entries affect accuracy.
          </span>
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="font-medium text-emerald-800 hover:text-emerald-950 underline underline-offset-4 cursor-pointer whitespace-nowrap"
          >
            View Financial Breakdown
          </button>
        </div>
      )}

      {/* Two-Column Operational Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Low Stock Alert Table */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Low-Stock Attention List</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Items at or below configured reorder levels
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-xs font-medium text-emerald-800 hover:text-emerald-950 cursor-pointer whitespace-nowrap"
            >
              Open Inventory
            </button>
          </div>

          {metrics.lowStock.length === 0 ? (
            <div className="p-6 text-sm text-slate-600">
              All active products are currently above their reorder threshold.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                    <th className="py-2.5 px-4">Product</th>
                    <th className="py-2.5 px-4 text-right">Current</th>
                    <th className="py-2.5 px-4 text-right">Reorder At</th>
                    <th className="py-2.5 px-4">State</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {metrics.lowStock.slice(0, 6).map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{item.name}</div>
                        <div className="text-slate-500 mt-0.5">
                          {item.variation || item.category}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                        {item.currentStock} {item.unit}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500">
                        {item.reorderLevel} {item.unit}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={
                            item.currentStock <= 0
                              ? 'font-semibold text-red-700'
                              : 'font-semibold text-amber-700'
                          }
                        >
                          {item.currentStock <= 0 ? 'Out of Stock' : 'Low Stock'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Top Selling Products */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-800" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Top Selling Products</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ranked by completed sales revenue
                </p>
              </div>
            </div>
            {canRecordSales(memberRole) && (
              <button
                type="button"
                onClick={() => onNavigate('sales')}
                className="text-xs font-medium text-emerald-800 hover:text-emerald-950 cursor-pointer whitespace-nowrap"
              >
                Open Sales
              </button>
            )}
          </div>

          {!canRecordSales(memberRole) ? (
            <div className="p-6 text-sm text-slate-600">
              Sales revenue rankings are restricted to Owner, Manager, and Sales Attendant roles.
            </div>
          ) : metrics.topSelling.length === 0 ? (
            <div className="p-6 text-sm text-slate-600">
              No completed sales have been recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                    <th className="py-2.5 px-4">Product</th>
                    <th className="py-2.5 px-4 text-right">Units Sold</th>
                    <th className="py-2.5 px-4 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {metrics.topSelling.map((row) => (
                    <tr key={`${row.name}-${row.variation}`} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{row.name}</div>
                        <div className="text-slate-500 mt-0.5">{row.variation || 'Standard'}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                        {row.qty} {row.unit}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatMoney(row.revenue, business.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
