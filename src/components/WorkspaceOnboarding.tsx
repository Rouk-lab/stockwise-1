import React, { useState } from 'react';
import { Building2, Check, LogOut, Mail } from 'lucide-react';
import { BUSINESS_TYPE_LABELS, ROLE_LABELS } from '../types/stockwise';
import type { BusinessInvite, BusinessType } from '../types/stockwise';

interface WorkspaceOnboardingProps {
  userEmail: string;
  userName: string;
  pendingInvites: BusinessInvite[];
  onCreateBusiness: (data: {
    name: string;
    businessType: BusinessType;
    currency: string;
    location: string;
  }) => Promise<void>;
  onAcceptInvite: (invite: BusinessInvite) => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const WorkspaceOnboarding: React.FC<WorkspaceOnboardingProps> = ({
  userEmail,
  userName,
  pendingInvites,
  onCreateBusiness,
  onAcceptInvite,
  onSignOut,
}) => {
  const [name, setName] = useState('');
  const [businessType, setBusinessType] = useState<BusinessType>('retail');
  const [currency, setCurrency] = useState('UGX');
  const [location, setLocation] = useState('Kampala, Uganda');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Please enter a business name of at least 2 characters.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onCreateBusiness({
        name: name.trim(),
        businessType,
        currency: currency.trim().toUpperCase() || 'UGX',
        location: location.trim() || 'Kampala, Uganda',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create workspace.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-6">
        <span className="font-display text-lg font-bold text-[#0F2438] whitespace-nowrap">
          StockWise
        </span>
        <div className="flex items-center gap-4 text-sm">
          <span className="text-slate-600 hidden sm:inline">
            Signed in as <strong className="text-slate-900 font-medium">{userName}</strong> ({userEmail})
          </span>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-6 py-12 space-y-8">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F2438]">
            Set up your StockWise workspace
          </h1>
          <p className="text-sm text-slate-600 mt-1.5">
            Create a new business ledger as Owner / Administrator, or accept an invitation sent to
            your email by an existing business owner.
          </p>
        </div>

        {pendingInvites.length > 0 && (
          <section className="bg-white border border-emerald-300 rounded-lg p-6 space-y-4">
            <div className="flex items-center gap-2 text-emerald-800">
              <Mail className="w-4 h-4" />
              <h2 className="text-base font-semibold text-slate-900">
                Pending Team Invitations ({pendingInvites.length})
              </h2>
            </div>
            <div className="divide-y divide-slate-200">
              {pendingInvites.map((inv) => (
                <div
                  key={inv.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-semibold text-slate-900">{inv.businessName}</div>
                    <div className="text-xs text-slate-600 mt-0.5">
                      Assigned role: <strong className="text-slate-900">{ROLE_LABELS[inv.role]}</strong>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => onAcceptInvite(inv)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-md hover:bg-emerald-900 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Accept & Join
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex items-center gap-2.5 pb-4 border-b border-slate-200 mb-6">
            <Building2 className="w-5 h-5 text-[#0F2438]" />
            <h2 className="text-base font-semibold text-slate-900">Create New Business Ledger</h2>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-800">
                {error}
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5" htmlFor="biz-name">
                Business Name
              </label>
              <input
                id="biz-name"
                type="text"
                required
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Nakasero General Traders Ltd"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-700"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5" htmlFor="biz-type">
                  Business Sector
                </label>
                <select
                  id="biz-type"
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value as BusinessType)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
                >
                  {Object.entries(BUSINESS_TYPE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5" htmlFor="biz-currency">
                  Ledger Currency
                </label>
                <select
                  id="biz-currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
                >
                  <option value="UGX">UGX — Ugandan Shilling</option>
                  <option value="KES">KES — Kenyan Shilling</option>
                  <option value="TZS">TZS — Tanzanian Shilling</option>
                  <option value="RWF">RWF — Rwandan Franc</option>
                  <option value="USD">USD — US Dollar</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5" htmlFor="biz-loc">
                Location / Branch
              </label>
              <input
                id="biz-loc"
                type="text"
                maxLength={100}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g., Kampala, Uganda"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-700"
              />
            </div>

            <div className="pt-2 flex items-center justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-800 rounded-md hover:bg-emerald-900 transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                {submitting ? 'Creating Workspace...' : 'Create Business Workspace'}
              </button>
            </div>
          </form>
        </section>
      </main>
    </div>
  );
};
