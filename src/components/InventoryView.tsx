import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, X } from 'lucide-react';
import { formatMoney } from '../lib/validation';
import {
  canManageProducts,
  MEASUREMENT_UNITS,
  QUALITY_GRADES,
} from '../types/stockwise';
import type {
  MeasurementUnit,
  Product,
  QualityGrade,
  StaffRole,
} from '../types/stockwise';

interface InventoryViewProps {
  currency: string;
  memberRole: StaffRole;
  products: Product[];
  modalOpen: boolean;
  onOpenModal: () => void;
  onCloseModal: () => void;
  onCreateProduct: (data: {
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
  }) => Promise<void>;
  onUpdateProduct: (
    product: Product,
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
      status: 'active' | 'archived';
    }
  ) => Promise<void>;
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  currency,
  memberRole,
  products,
  modalOpen,
  onOpenModal,
  onCloseModal,
  onCreateProduct,
  onUpdateProduct,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'out' | 'archived'>('all');
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState('');
  const [variation, setVariation] = useState('');
  const [unit, setUnit] = useState<MeasurementUnit>('pcs');
  const [qualityGrade, setQualityGrade] = useState<QualityGrade>('Standard');
  const [openingStock, setOpeningStock] = useState('0');
  const [reorderLevel, setReorderLevel] = useState('5');
  const [buyingPrice, setBuyingPrice] = useState('0');
  const [sellingPrice, setSellingPrice] = useState('0');
  const [status, setStatus] = useState<'active' | 'archived'>('active');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const canEdit = canManageProducts(memberRole);
  const isOwnerOrManager = memberRole === 'owner' || memberRole === 'manager';

  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set).sort();
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return products.filter((p) => {
      if (stockFilter === 'archived' && p.status !== 'archived') return false;
      if (stockFilter !== 'archived' && p.status === 'archived') return false;
      if (stockFilter === 'low' && p.currentStock > p.reorderLevel) return false;
      if (stockFilter === 'out' && p.currentStock > 0) return false;
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.variation.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, searchTerm, categoryFilter, stockFilter]);

  const openCreate = () => {
    setEditingProduct(null);
    setName('');
    setSku(`SW-${Math.floor(100 + Math.random() * 900)}`);
    setCategory('');
    setVariation('');
    setUnit('pcs');
    setQualityGrade('Standard');
    setOpeningStock('0');
    setReorderLevel('5');
    setBuyingPrice('0');
    setSellingPrice('0');
    setStatus('active');
    setFormError(null);
    onOpenModal();
  };

  const openEdit = (p: Product) => {
    setEditingProduct(p);
    setName(p.name);
    setSku(p.sku);
    setCategory(p.category);
    setVariation(p.variation);
    setUnit(p.unit);
    setQualityGrade(p.qualityGrade);
    setOpeningStock(String(p.openingStock));
    setReorderLevel(String(p.reorderLevel));
    setBuyingPrice(String(p.buyingPrice));
    setSellingPrice(String(p.sellingPrice));
    setStatus(p.status);
    setFormError(null);
    onOpenModal();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !sku.trim() || !category.trim()) {
      setFormError('Product name, SKU, and category are required.');
      return;
    }
    setFormError(null);
    setSaving(true);
    try {
      if (editingProduct) {
        await onUpdateProduct(editingProduct, {
          name: name.trim(),
          sku: sku.trim(),
          category: category.trim(),
          variation: variation.trim(),
          unit,
          qualityGrade,
          reorderLevel: Number(reorderLevel) || 0,
          buyingPrice: Number(buyingPrice) || 0,
          sellingPrice: Number(sellingPrice) || 0,
          status,
        });
      } else {
        await onCreateProduct({
          name: name.trim(),
          sku: sku.trim(),
          category: category.trim(),
          variation: variation.trim(),
          unit,
          qualityGrade,
          openingStock: Number(openingStock) || 0,
          reorderLevel: Number(reorderLevel) || 0,
          buyingPrice: Number(buyingPrice) || 0,
          sellingPrice: Number(sellingPrice) || 0,
        });
      }
      onCloseModal();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save product.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Filter & Action Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search name, SKU, variation, category..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-700"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
            {(
              [
                ['all', 'Active'],
                ['low', 'Low Stock'],
                ['out', 'Out'],
                ['archived', 'Archived'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStockFilter(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  stockFilter === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-md hover:bg-emerald-900 transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start lg:self-auto"
          >
            <Plus className="w-4 h-4" />
            Add Product
          </button>
        )}
      </div>

      {/* Inventory Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {filteredProducts.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-sm font-medium text-slate-900">No matching products found</p>
            <p className="text-xs text-slate-500">
              Adjust your search filters or add a new product with its variation and unit.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-3 px-4">Product & Variation</th>
                  <th className="py-3 px-4">SKU / Category</th>
                  <th className="py-3 px-4">Grade</th>
                  <th className="py-3 px-4 text-right">Current Balance</th>
                  <th className="py-3 px-4 text-right">Reorder</th>
                  {memberRole !== 'sales_attendant' && (
                    <th className="py-3 px-4 text-right">Buying Price</th>
                  )}
                  <th className="py-3 px-4 text-right">Selling Price</th>
                  <th className="py-3 px-4">Stock State</th>
                  {canEdit && <th className="py-3 px-4 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredProducts.map((p) => {
                  const isOut = p.currentStock <= 0;
                  const isLow = !isOut && p.currentStock <= p.reorderLevel;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{p.name}</div>
                        <div className="text-slate-500 mt-0.5">
                          {p.variation || 'Standard variation'}
                          {p.damagedStock > 0 ? ` · ${p.damagedStock} ${p.unit} damaged` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-mono text-slate-800">{p.sku}</div>
                        <div className="text-slate-500 mt-0.5">{p.category}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                        {p.qualityGrade}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {p.currentStock} {p.unit}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {p.reorderLevel} {p.unit}
                      </td>
                      {memberRole !== 'sales_attendant' && (
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {formatMoney(p.buyingPrice, currency)}
                        </td>
                      )}
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                        {formatMoney(p.sellingPrice, currency)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={
                            isOut
                              ? 'font-semibold text-red-700'
                              : isLow
                              ? 'font-semibold text-amber-700'
                              : 'font-medium text-emerald-700'
                          }
                        >
                          {p.status === 'archived'
                            ? 'Archived'
                            : isOut
                            ? 'Out of Stock'
                            : isLow
                            ? 'Low Stock'
                            : 'In Stock'}
                        </span>
                      </td>
                      {canEdit && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-100 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            Edit
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Product Modal */}
      {modalOpen && canEdit && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-xl w-full max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-slate-900">
                {editingProduct ? `Edit Product: ${editingProduct.name}` : 'Add New Product'}
              </h2>
              <button
                type="button"
                onClick={onCloseModal}
                aria-label="Close modal"
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Product Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Leather Loafers"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    SKU / Item Code
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-700"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Category
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="e.g., Footwear, Grains, Beverages"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Variation (Size, Colour, Brand, Weight)
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={variation}
                    onChange={(e) => setVariation(e.target.value)}
                    placeholder="e.g., Size 42 · Black"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-700"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Unit of Measurement
                  </label>
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value as MeasurementUnit)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
                  >
                    {MEASUREMENT_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Quality / Condition Grade
                  </label>
                  <select
                    value={qualityGrade}
                    onChange={(e) => setQualityGrade(e.target.value as QualityGrade)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
                  >
                    {QUALITY_GRADES.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {!editingProduct && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Opening Stock
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={openingStock}
                      onChange={(e) => setOpeningStock(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-700"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Reorder Level
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={reorderLevel}
                    onChange={(e) => setReorderLevel(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Buying ({currency})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={buyingPrice}
                    onChange={(e) => setBuyingPrice(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Selling ({currency})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={sellingPrice}
                    onChange={(e) => setSellingPrice(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-700"
                  />
                </div>
              </div>

              {editingProduct && isOwnerOrManager && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Catalog Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as 'active' | 'archived')}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
                  >
                    <option value="active">Active</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={onCloseModal}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold text-white bg-emerald-800 rounded-md hover:bg-emerald-900 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : editingProduct ? 'Save Changes' : 'Create Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
