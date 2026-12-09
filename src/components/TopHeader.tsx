import React from 'react';
import { LogOut, Menu, Plus } from 'lucide-react';
import type { StaffRole, WorkspaceSection } from '../types/stockwise';
import { canManageProducts, canRecordSales } from '../types/stockwise';

const SECTION_TITLES: Record<WorkspaceSection, string> = {
  overview: 'Overview',
  inventory: 'Inventory & Variations',
  sales: 'Sales & Returns',
  purchases: 'Purchases & Suppliers',
  quality: 'Quality & Wastage',
  expenses: 'Operating Expenses',
  reports: 'Reports & Backup',
  team: 'Team & Audit Trail',
};

interface TopHeaderProps {
  businessName: string;
  activeSection: WorkspaceSection;
  memberRole: StaffRole;
  onOpenMobileMenu: () => void;
  onQuickAction: () => void;
  onSignOut: () => Promise<void>;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  businessName,
  activeSection,
  memberRole,
  onOpenMobileMenu,
  onQuickAction,
  onSignOut,
}) => {
  const showQuickSale =
    (activeSection === 'overview' || activeSection === 'sales') && canRecordSales(memberRole);
  const showQuickProduct =
    activeSection === 'inventory' && canManageProducts(memberRole);

  return (
    <header className="bg-white border-b border-slate-200 px-4 lg:px-8 py-3.5 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md cursor-pointer"
        >
          <Menu className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="text-slate-500 truncate hidden sm:inline max-w-[200px]">
            {businessName}
          </span>
          <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
            /
          </span>
          <h1 className="font-display font-semibold text-slate-900 truncate">
            {SECTION_TITLES[activeSection]}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {(showQuickSale || showQuickProduct) && (
          <button
            type="button"
            onClick={onQuickAction}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-md hover:bg-emerald-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            {showQuickProduct ? 'Add Product' : 'Record Sale'}
          </button>
        )}

        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Sign Out</span>
        </button>
      </div>
    </header>
  );
};
