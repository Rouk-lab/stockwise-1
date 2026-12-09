import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Lock, ShieldCheck, Layers, TrendingUp } from 'lucide-react';
import { BUSINESS_TYPE_LABELS, ROLE_LABELS, ROLE_PERMISSIONS_SUMMARY } from '../types/stockwise';
import type { StaffRole } from '../types/stockwise';

interface LandingSignInProps {
  onSignIn: () => Promise<void>;
  signingIn: boolean;
  authError: string | null;
}

const PREVIEW_PROFILES = {
  footwear: {
    label: 'Footwear & Retail',
    rows: [
      { item: 'Leather Loafers', variation: 'Size 42 · Black', balance: '16 pairs', buying: 'UGX 65,000', selling: 'UGX 95,000', state: 'Healthy' },
      { item: 'Canvas Sneakers', variation: 'Size 40 · Navy', balance: '4 pairs', buying: 'UGX 42,000', selling: 'UGX 68,000', state: 'Low Stock' },
      { item: 'School Leather Shoes', variation: 'Size 36 · Brown', balance: '22 pairs', buying: 'UGX 48,000', selling: 'UGX 72,000', state: 'Healthy' },
    ],
  },
  provisions: {
    label: 'Food & Provisions',
    rows: [
      { item: 'Super Maize Flour', variation: 'Sifted · 2kg Pack', balance: '62 packets', buying: 'UGX 4,400', selling: 'UGX 6,000', state: 'Healthy' },
      { item: 'Refined Cooking Oil', variation: '5L Jerrycan', balance: '35 L', buying: 'UGX 8,200', selling: 'UGX 10,500', state: 'Low Stock' },
      { item: 'Kakira Brown Sugar', variation: 'Bulk Sack · Grade A', balance: '118 kg', buying: 'UGX 3,600', selling: 'UGX 4,800', state: 'Healthy' },
    ],
  },
  hardware: {
    label: 'Hardware & Produce',
    rows: [
      { item: 'Portland Cement 32.5N', variation: '50kg Bag', balance: '8 bags', buying: 'UGX 31,500', selling: 'UGX 36,000', state: 'Low Stock' },
      { item: 'Arabica Roast Beans', variation: 'Bugisu · Grade A', balance: '38 packets', buying: 'UGX 11,000', selling: 'UGX 16,500', state: 'Healthy' },
      { item: 'Iron Roofing Sheets', variation: 'Gauge 30 · 3m', balance: '44 pcs', buying: 'UGX 28,000', selling: 'UGX 34,500', state: 'Healthy' },
    ],
  },
} as const;

export const LandingSignIn: React.FC<LandingSignInProps> = ({
  onSignIn,
  signingIn,
  authError,
}) => {
  const [previewKey, setPreviewKey] = useState<keyof typeof PREVIEW_PROFILES>('footwear');
  const activePreview = PREVIEW_PROFILES[previewKey];

  const roles: StaffRole[] = ['owner', 'manager', 'sales_attendant', 'storekeeper'];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: 3 zones */}
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-xl font-bold tracking-tight text-[#0F2438] whitespace-nowrap shrink-0"
          >
            StockWise
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#capabilities" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <a href="#roles" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Accountability
            </a>
            <a href="#sectors" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Business Sectors
            </a>
            <a href="#workflow" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Workflow
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onSignIn}
              disabled={signingIn}
              className="px-4 py-2 text-sm font-medium text-white bg-[#0F2438] rounded-md hover:bg-[#16334F] transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
            >
              {signingIn ? 'Connecting...' : 'Sign in with Google'}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split */}
        <section className="border-b border-slate-200 bg-white">
          <div className="max-w-7xl mx-auto px-6 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <p className="text-sm font-medium text-emerald-800">
                Inventory, Sales & Business Records Management
              </p>
              <h1
                className="font-display text-4xl lg:text-5xl font-bold tracking-tight text-[#0F2438] leading-[1.12]"
                style={{ textWrap: 'balance' }}
              >
                Reliable stock, sales, and profit records in one organised ledger.
              </h1>
              <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                Built for growing shops, restaurants, wholesalers, and produce traders moving
                beyond handwritten notebooks. Track product variations, measurement units,
                deliveries, wastage approvals, operating expenses, and staff accountability in real time.
              </p>

              {authError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-800">
                  {authError}
                </div>
              )}

              <div className="pt-2 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={signingIn}
                  className="inline-flex items-center gap-2.5 px-6 py-3 text-sm font-semibold text-white bg-emerald-800 rounded-md hover:bg-emerald-900 transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  {signingIn ? 'Signing in...' : 'Open Workspace with Google'}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href="#roles"
                  className="px-4 py-3 text-sm font-medium text-slate-700 hover:text-slate-900 transition-colors whitespace-nowrap"
                >
                  Review Role Controls
                </a>
              </div>

              <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500">
                <span>UGX & Multi-Currency Ready</span>
                <span aria-hidden="true">·</span>
                <span>Pieces, kg, Litres, Pairs & Bags</span>
                <span aria-hidden="true">·</span>
                <span>Immutable Audit Trail</span>
              </div>
            </div>

            {/* Interactive Ledger Preview */}
            <div className="lg:col-span-6 flex flex-col justify-between bg-slate-50 border border-slate-200 rounded-lg p-6">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Live Ledger Structure Preview
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Configurable units, variations, and low-stock thresholds
                    </p>
                  </div>
                  <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md">
                    {(Object.keys(PREVIEW_PROFILES) as Array<keyof typeof PREVIEW_PROFILES>).map(
                      (key) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setPreviewKey(key)}
                          className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                            previewKey === key
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {PREVIEW_PROFILES[key].label}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div className="overflow-x-auto bg-white border border-slate-200 rounded-md">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-600">
                        <th className="py-2.5 px-3">Product & Variation</th>
                        <th className="py-2.5 px-3 text-right">Balance</th>
                        <th className="py-2.5 px-3 text-right">Buying</th>
                        <th className="py-2.5 px-3 text-right">Selling</th>
                        <th className="py-2.5 px-3">State</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {activePreview.rows.map((row) => (
                        <tr key={row.item} className="hover:bg-slate-50/60">
                          <td className="py-3 px-3">
                            <div className="font-medium text-slate-900">{row.item}</div>
                            <div className="text-slate-500 mt-0.5">{row.variation}</div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900">
                            {row.balance}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                            {row.buying}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-slate-900">
                            {row.selling}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span
                              className={
                                row.state === 'Low Stock'
                                  ? 'font-medium text-amber-700'
                                  : 'font-medium text-emerald-700'
                              }
                            >
                              {row.state}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-200 grid grid-cols-3 gap-4 text-xs">
                <div>
                  <div className="text-slate-500">Stock Deduction</div>
                  <div className="font-semibold text-slate-900 mt-0.5">Atomic on Sale</div>
                </div>
                <div>
                  <div className="text-slate-500">Write-Off Control</div>
                  <div className="font-semibold text-slate-900 mt-0.5">Manager Approval</div>
                </div>
                <div>
                  <div className="text-slate-500">Record History</div>
                  <div className="font-semibold text-slate-900 mt-0.5">Exportable Backups</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Core Capabilities */}
        <section id="capabilities" className="max-w-7xl mx-auto px-6 py-16">
          <div className="max-w-2xl mb-10">
            <h2 className="font-display text-2xl font-bold text-[#0F2438]">
              Designed around real daily operations
            </h2>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Every module links physical stock movements to financial records so owners know
              exact balances, supplier costs, wastage, and estimated operating profit.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-2.5">
              <Layers className="w-5 h-5 text-emerald-800" />
              <h3 className="text-base font-semibold text-slate-900">01. Variations & Units</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Track sizes, colours, grades, and brands across pieces, kilograms, grams, litres,
                cartons, packets, pairs, and bags.
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-2.5">
              <TrendingUp className="w-5 h-5 text-emerald-800" />
              <h3 className="text-base font-semibold text-slate-900">02. Sales & Expenses</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Record multi-item sales, customer returns, transport, rent, and wages while keeping
                sales revenue clearly separated from estimated profit.
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-2.5">
              <ShieldCheck className="w-5 h-5 text-emerald-800" />
              <h3 className="text-base font-semibold text-slate-900">03. Quality & Approvals</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Separate damaged, expired, or spoiled stock from normal sales and require manager or
                owner approval before write-offs alter balances.
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-2.5">
              <Lock className="w-5 h-5 text-emerald-800" />
              <h3 className="text-base font-semibold text-slate-900">04. Immutable Audit Trail</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Preserve every creation, delivery confirmation, return, and stock correction with
                actor identity and server timestamps.
              </p>
            </div>
          </div>
        </section>

        {/* Role-Based Access Control Matrix */}
        <section id="roles" className="border-y border-slate-200 bg-white">
          <div className="max-w-7xl mx-auto px-6 py-16">
            <div className="max-w-2xl mb-8">
              <h2 className="font-display text-2xl font-bold text-[#0F2438]">
                Role-based accountability and fraud reduction
              </h2>
              <p className="text-sm text-slate-600 mt-2">
                Individual staff accounts replace shared logins so each team member accesses only
                the records required for their responsibilities.
              </p>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#0F2438] text-white text-xs font-semibold">
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Access Scope & Responsibilities</th>
                    <th className="py-3 px-4">Sensitive Approvals</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm bg-white">
                  {roles.map((r) => (
                    <tr key={r} className="hover:bg-slate-50">
                      <td className="py-3.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                        {ROLE_LABELS[r]}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">{ROLE_PERMISSIONS_SUMMARY[r]}</td>
                      <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">
                        {r === 'owner' || r === 'manager' ? 'Can approve write-offs' : 'Submit requests only'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Sectors & Workflow */}
        <section id="sectors" className="max-w-7xl mx-auto px-6 py-16 grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-6 space-y-5">
            <h2 className="font-display text-2xl font-bold text-[#0F2438]">
              Configurable across business sectors
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Rather than forcing one rigid format, StockWise adapts categories, quality grades,
              and measurement units to your enterprise.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              {Object.entries(BUSINESS_TYPE_LABELS).map(([key, label]) => (
                <div
                  key={key}
                  className="flex items-center gap-2.5 p-3 bg-white border border-slate-200 rounded-md text-sm font-medium text-slate-800"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>{label}</span>
                </div>
              ))}
            </div>
          </div>

          <div id="workflow" className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
            <h2 className="font-display text-xl font-bold text-[#0F2438]">
              Example workflow: 20 pairs of shoes
            </h2>
            <ol className="space-y-4 text-sm text-slate-700">
              <li className="pb-3 border-b border-slate-100">
                <span className="font-semibold text-slate-900">1. Storekeeper records delivery:</span>{' '}
                Logs 20 pairs of Leather Loafers (Size 42, Black), supplier details, and UGX 65,000
                buying cost. Balance updates to 20 pairs.
              </li>
              <li className="pb-3 border-b border-slate-100">
                <span className="font-semibold text-slate-900">2. Sales attendant records sale:</span>{' '}
                Customer buys 1 pair at UGX 95,000. Stock decreases atomically to 19 pairs and the
                receipt enters searchable history.
              </li>
              <li>
                <span className="font-semibold text-slate-900">3. Authorised damage write-off:</span>{' '}
                Storekeeper flags 1 damaged pair with a written reason; Manager approves the write-off,
                updating sellable stock to 18 pairs while logging the audit event.
              </li>
            </ol>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6 px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <span>StockWise · Inventory, Sales & Business Records Management System</span>
          <span>Role-Based Access Control · Persistent Cloud Ledger & Exportable Backups</span>
        </div>
      </footer>
    </div>
  );
};
