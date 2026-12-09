import React, { useMemo, useState } from 'react';
import { Check, Plus, ShieldAlert, X } from 'lucide-react';
import { formatMoney } from '../lib/validation';
import { canApproveAdjustments } from '../types/stockwise';
import type {
  AdjustmentType,
  Product,
  StaffRole,
  StockAdjustment,
} from '../types/stockwise';

interface QualityLossesViewProps {
  currency: string;
  memberRole: StaffRole;
  products: Product[];
  adjustments: StockAdjustment[];
  onSubmitAdjustment: (data: {
    product: Product;
    adjustmentType: AdjustmentType;
    quantityDelta: number;
    qualityCondition: string;
    reason: string;
    autoApproveIfAuthorized: boolean;
  }) => Promise<void>;
  onReviewAdjustment: (
    adjustment: StockAdjustment,
    product: Product | undefined,
    decision: 'approved' | 'rejected',
    reviewNotes: string
  ) => Promise<void>;
}

const ADJUSTMENT_LABELS: Record<AdjustmentType, string> = {
  damaged: 'Damaged Stock',
  expired: 'Expired Stock',
  spoiled: 'Spoiled / Perished',
  write_off: 'Write-Off / Unusable',
  count_correction: 'Stock Count Correction',
};

export const QualityLossesView: React.FC<QualityLossesViewProps> = ({
  currency,
  memberRole,
  products,
  adjustments,
  onSubmitAdjustment,
  onReviewAdjustment,
}) => {
  const canApprove = canApproveAdjustments(memberRole);
  const activeProducts = useMemo(
    () => products.filter((p) => p.status === 'active'),
    [products]
  );
  const productMap = useMemo(() => {
    const m = new Map<string, Product>();
    products.forEach((p) => m.set(p.id, p));
    return m;
  }, [products]);

  const [composerOpen, setComposerOpen] = useState(false);
  const [productId, setProductId] = useState('');
  const [adjustmentType, setAdjustmentType] = useState<AdjustmentType>('damaged');
  const [quantity, setQuantity] = useState('1');
  const [correctionSign, setCorrectionSign] = useState<'decrease' | 'increase'>('decrease');
  const [qualityCondition, setQualityCondition] = useState('');
  const [reason, setReason] = useState('');
  const [autoApprove, setAutoApprove] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');

  const [reviewTarget, setReviewTarget] = useState<{
    adj: StockAdjustment;
    decision: 'approved' | 'rejected';
  } | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');
  const [reviewing, setReviewing] = useState(false);

  const summary = useMemo(() => {
    const approved = adjustments.filter((a) => a.status === 'approved');
    const pending = adjustments.filter((a) => a.status === 'pending');
    const totalLossValue = approved
      .filter((a) => a.adjustmentType !== 'count_correction')
      .reduce((sum, a) => sum + a.estimatedValueLoss, 0);
    const totalWastedUnits = approved
      .filter((a) => a.adjustmentType !== 'count_correction')
      .reduce((sum, a) => sum + Math.abs(a.quantityDelta), 0);
    return {
      pendingCount: pending.length,
      approvedCount: approved.length,
      totalLossValue,
      totalWastedUnits,
    };
  }, [adjustments]);

  const filtered = useMemo(() => {
    if (statusFilter === 'all') return adjustments;
    return adjustments.filter((a) => a.status === statusFilter);
  }, [adjustments, statusFilter]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const prod = productMap.get(productId);
    if (!prod) {
      setError('Select a product.');
      return;
    }
    const qtyVal = Math.abs(Number(quantity) || 0);
    if (qtyVal <= 0) {
      setError('Quantity must be greater than zero.');
      return;
    }
    if (reason.trim().length < 3) {
      setError('Enter a clear quality or adjustment explanation (at least 3 characters).');
      return;
    }

    const signedDelta =
      adjustmentType === 'count_correction' && correctionSign === 'increase'
        ? qtyVal
        : -qtyVal;

    setError(null);
    setSaving(true);
    try {
      await onSubmitAdjustment({
        product: prod,
        adjustmentType,
        quantityDelta: signedDelta,
        qualityCondition: qualityCondition.trim() || ADJUSTMENT_LABELS[adjustmentType],
        reason: reason.trim(),
        autoApproveIfAuthorized: canApprove && autoApprove,
      });
      setComposerOpen(false);
      setQuantity('1');
      setQualityCondition('');
      setReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit adjustment.');
    } finally {
      setSaving(false);
    }
  };

  const handleReviewConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setReviewing(true);
    try {
      await onReviewAdjustment(
        reviewTarget.adj,
        productMap.get(reviewTarget.adj.productId),
        reviewTarget.decision,
        reviewNotes.trim()
      );
      setReviewTarget(null);
      setReviewNotes('');
    } finally {
      setReviewing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Pending Approvals</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900">
            {summary.pendingCount}
          </div>
          <div className="mt-1 text-xs text-slate-600">
            Require Owner or Manager sign-off
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Approved Wastage Units</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900">
            {summary.totalWastedUnits}
          </div>
          <div className="mt-1 text-xs text-slate-600">
            Tracked separately from sales
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Estimated Wastage Cost</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-red-700">
            {formatMoney(summary.totalLossValue, currency)}
          </div>
          <div className="mt-1 text-xs text-slate-600">
            Based on product buying price
          </div>
        </div>
      </div>

      {composerOpen && (
        <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-200 pb-4">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-700" />
              <h2 className="font-display text-base font-bold text-slate-900">
                Record Quality Issue or Stock Adjustment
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
                  onChange={(e) => setProductId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="">Select product...</option>
                  {activeProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.variation || p.unit}) — {p.currentStock} {p.unit} in stock
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Adjustment Type
                </label>
                <select
                  value={adjustmentType}
                  onChange={(e) => setAdjustmentType(e.target.value as AdjustmentType)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  {(Object.keys(ADJUSTMENT_LABELS) as AdjustmentType[]).map((t) => (
                    <option key={t} value={t}>
                      {ADJUSTMENT_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Quantity Affected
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

              {adjustmentType === 'count_correction' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Direction
                  </label>
                  <select
                    value={correctionSign}
                    onChange={(e) => setCorrectionSign(e.target.value as 'decrease' | 'increase')}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    <option value="decrease">Reduce stock (-)</option>
                    <option value="increase">Increase stock (+)</option>
                  </select>
                </div>
              )}

              <div className={adjustmentType === 'count_correction' ? '' : 'sm:col-span-2'}>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Condition / Quality Observed
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={qualityCondition}
                  onChange={(e) => setQualityCondition(e.target.value)}
                  placeholder="e.g., Torn packaging, water damage, past expiry"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Detailed Explanation (Required for Audit Trail)
              </label>
              <textarea
                rows={2}
                required
                maxLength={300}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Explain what happened and who inspected the stock..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>

            {canApprove && (
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoApprove}
                  onChange={(e) => setAutoApprove(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Approve and apply stock adjustment immediately</span>
              </label>
            )}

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
                {saving
                  ? 'Submitting...'
                  : canApprove && autoApprove
                  ? 'Record & Approve Adjustment'
                  : 'Submit for Approval'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Filter & Action Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md self-start">
          {(['all', 'pending', 'approved', 'rejected'] as const).map((st) => (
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

        {!composerOpen && (
          <button
            type="button"
            onClick={() => setComposerOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-md hover:bg-emerald-900 transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Report Quality Issue / Adjustment
          </button>
        )}
      </div>

      {/* Adjustments Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-600">
            No quality or adjustment records in this filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-3 px-4">Product & Condition</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4 text-right">Qty Change</th>
                  <th className="py-3 px-4 text-right">Est. Loss</th>
                  <th className="py-3 px-4">Reason & Requested By</th>
                  <th className="py-3 px-4">Status</th>
                  {canApprove && <th className="py-3 px-4 text-right">Approval</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filtered.map((adj) => (
                  <tr key={adj.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{adj.productName}</div>
                      <div className="text-slate-500 mt-0.5">{adj.qualityCondition}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                      {ADJUSTMENT_LABELS[adj.adjustmentType]}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {adj.quantityDelta > 0 ? `+${adj.quantityDelta}` : adj.quantityDelta} {adj.unit}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {formatMoney(adj.estimatedValueLoss, currency)}
                    </td>
                    <td className="py-3 px-4 max-w-xs">
                      <div className="text-slate-800">{adj.reason}</div>
                      <div className="text-slate-500 mt-0.5">
                        Requested by {adj.requestedByName}
                        {adj.reviewedByName ? ` · Reviewed by ${adj.reviewedByName}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={
                          adj.status === 'approved'
                            ? 'font-medium text-emerald-700'
                            : adj.status === 'rejected'
                            ? 'font-medium text-red-700'
                            : 'font-semibold text-amber-700'
                        }
                      >
                        {adj.status === 'approved'
                          ? 'Approved'
                          : adj.status === 'rejected'
                          ? 'Rejected'
                          : 'Pending Approval'}
                      </span>
                    </td>
                    {canApprove && (
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {adj.status === 'pending' && (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setReviewTarget({ adj, decision: 'approved' });
                                setReviewNotes('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-emerald-800 rounded hover:bg-emerald-900 cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setReviewTarget({ adj, decision: 'rejected' });
                                setReviewNotes('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-700 border border-red-200 rounded hover:bg-red-50 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                              Reject
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Review Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-slate-900">
              {reviewTarget.decision === 'approved' ? 'Approve Adjustment' : 'Reject Adjustment'}
            </h3>
            <p className="text-xs text-slate-600">
              {reviewTarget.decision === 'approved'
                ? `Approving will adjust ${reviewTarget.adj.productName} stock by ${reviewTarget.adj.quantityDelta} ${reviewTarget.adj.unit} and log an immutable movement.`
                : `Rejecting leaves ${reviewTarget.adj.productName} stock unchanged.`}
            </p>
            <form onSubmit={handleReviewConfirm} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Manager Review Note (Optional)
                </label>
                <input
                  type="text"
                  maxLength={250}
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="Inspection confirmation or rejection note"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setReviewTarget(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reviewing}
                  className={`px-4 py-2 text-xs font-semibold text-white rounded-md cursor-pointer ${
                    reviewTarget.decision === 'approved'
                      ? 'bg-emerald-800 hover:bg-emerald-900'
                      : 'bg-red-700 hover:bg-red-800'
                  }`}
                >
                  {reviewing
                    ? 'Saving...'
                    : reviewTarget.decision === 'approved'
                    ? 'Confirm Approval'
                    : 'Confirm Rejection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
