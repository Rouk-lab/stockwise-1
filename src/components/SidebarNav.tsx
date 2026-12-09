import React from 'react';
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  Truck,
  ShieldAlert,
  Receipt,
  FileBarChart2,
  Users,
  X,
} from 'lucide-react';
import { ROLE_LABELS } from '../types/stockwise';
import type {
  Business,
  StaffRole,
  WorkspaceSection,
} from '../types/stockwise';
import {
  canManagePurchases,
  canRecordSales,
  canViewFinancials,
} from '../types/stockwise';

interface SidebarNavProps {
  business: Business;
  ownedBusinesses: Business[];
  memberRole: StaffRole;
  memberName: string;
  activeSection: WorkspaceSection;
  onSelectSection: (section: WorkspaceSection) => void;
  onSwitchBusiness: (businessId: string) => void;
  pendingAdjustmentsCount: number;
  lowStockCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const SidebarNav: React.FC<SidebarNavProps> = ({
  business,
  ownedBusinesses,
  memberRole,
  memberName,
  activeSection,
  onSelectSection,
  onSwitchBusiness,
  pendingAdjustmentsCount,
  lowStockCount,
  mobileOpen,
  onCloseMobile,
}) => {
  const navItems: Array<{
    id: WorkspaceSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    visible: boolean;
    count?: number;
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard, visible: true },
    { id: 'inventory', label: 'Inventory', icon: Package, visible: true, count: lowStockCount },
    { id: 'sales', label: 'Sales', icon: ShoppingCart, visible: canRecordSales(memberRole) },
    { id: 'purchases', label: 'Purchases', icon: Truck, visible: canManagePurchases(memberRole) },
    {
      id: 'quality',
      label: 'Quality & Losses',
      icon: ShieldAlert,
      visible: true,
      count: pendingAdjustmentsCount,
    },
    { id: 'expenses', label: 'Expenses', icon: Receipt, visible: canViewFinancials(memberRole) },
    { id: 'reports', label: 'Reports & Backup', icon: FileBarChart2, visible: true },
    { id: 'team', label: 'Team & Audit', icon: Users, visible: true },
  ];

  const handleNav = (id: WorkspaceSection) => {
    onSelectSection(id);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="h-full flex flex-col bg-[#0F2438] text-slate-200">
      <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between gap-3">
        <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
          StockWise
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 text-slate-300 hover:text-white cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Active Business Selector */}
      <div className="px-4 py-4 border-b border-white/10 space-y-1.5">
        <div className="text-xs text-slate-400">Active Workspace</div>
        {ownedBusinesses.length > 1 ? (
          <select
            value={business.id}
            onChange={(e) => onSwitchBusiness(e.target.value)}
            aria-label="Switch business workspace"
            className="w-full px-2.5 py-1.5 text-xs font-medium bg-white/10 text-white border border-white/15 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            {ownedBusinesses.map((b) => (
              <option key={b.id} value={b.id} className="text-slate-900">
                {b.name}
              </option>
            ))}
          </select>
        ) : (
          <div className="text-sm font-semibold text-white truncate">{business.name}</div>
        )}
        <div className="text-xs text-slate-400 truncate">
          {business.location} · {business.currency}
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Workspace modules">
        {navItems
          .filter((item) => item.visible)
          .map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-emerald-700/90 text-white'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.count === 'number' && item.count > 0 && (
                  <span className="font-mono tabular-nums text-xs text-amber-300 shrink-0">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
      </nav>

      {/* Signed-in staff identity */}
      <div className="px-4 py-4 border-t border-white/10 text-xs space-y-0.5">
        <div className="font-medium text-white truncate">{memberName}</div>
        <div className="text-slate-400 truncate">{ROLE_LABELS[memberRole]}</div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 min-h-screen">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-64 max-w-[80vw] h-full z-10">{sidebarContent}</div>
        </div>
      )}
    </>
  );
};
