import React, { useEffect, useMemo, useState } from 'react';
import { RefreshCw, Shield, UserPlus, X } from 'lucide-react';
import { fetchAuditLogsOnce, listBusinessInvitesSentBy } from '../lib/stockwiseService';
import {
  BUSINESS_TYPE_LABELS,
  canManageTeam,
  canViewFinancials,
  ROLE_LABELS,
  ROLE_PERMISSIONS_SUMMARY,
} from '../types/stockwise';
import type {
  AuditLog,
  Business,
  BusinessInvite,
  BusinessMember,
  BusinessType,
  StaffRole,
} from '../types/stockwise';

interface TeamAuditViewProps {
  currentUid: string;
  business: Business;
  memberRole: StaffRole;
  members: BusinessMember[];
  onSendInvite: (email: string, role: Exclude<StaffRole, 'owner'>) => Promise<void>;
  onRevokeInvite: (inviteId: string) => Promise<void>;
  onUpdateMember: (
    member: BusinessMember,
    newRole: StaffRole,
    newStatus: 'active' | 'suspended'
  ) => Promise<void>;
  onUpdateBusiness: (data: {
    name: string;
    businessType: BusinessType;
    currency: string;
    location: string;
  }) => Promise<void>;
}

export const TeamAuditView: React.FC<TeamAuditViewProps> = ({
  currentUid,
  business,
  memberRole,
  members,
  onSendInvite,
  onRevokeInvite,
  onUpdateMember,
  onUpdateBusiness,
}) => {
  const isOwner = canManageTeam(memberRole);
  const canAudit = canViewFinancials(memberRole);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Exclude<StaffRole, 'owner'>>('sales_attendant');
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [sentInvites, setSentInvites] = useState<BusinessInvite[]>([]);

  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [auditSearch, setAuditSearch] = useState('');

  // Business settings form
  const [bizName, setBizName] = useState(business.name);
  const [bizType, setBizType] = useState<BusinessType>(business.businessType);
  const [bizCurrency, setBizCurrency] = useState(business.currency);
  const [bizLocation, setBizLocation] = useState(business.location);
  const [savingBiz, setSavingBiz] = useState(false);
  const [bizSavedMsg, setBizSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    setBizName(business.name);
    setBizType(business.businessType);
    setBizCurrency(business.currency);
    setBizLocation(business.location);
  }, [business]);

  const loadInvitesAndLogs = () => {
    if (canAudit) {
      setLoadingLogs(true);
      fetchAuditLogsOnce(business.id)
        .then(setAuditLogs)
        .finally(() => setLoadingLogs(false));
      listBusinessInvitesSentBy(currentUid, business.id).then(setSentInvites);
    }
  };

  useEffect(() => {
    loadInvitesAndLogs();
  }, [business.id, currentUid, canAudit]);

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.includes('@')) {
      setInviteError('Enter a valid staff Google email address.');
      return;
    }
    setInviteError(null);
    setInviting(true);
    try {
      await onSendInvite(inviteEmail.trim(), inviteRole);
      setInviteEmail('');
      loadInvitesAndLogs();
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : 'Unable to send invitation.');
    } finally {
      setInviting(false);
    }
  };

  const handleSaveBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBiz(true);
    setBizSavedMsg(null);
    try {
      await onUpdateBusiness({
        name: bizName.trim(),
        businessType: bizType,
        currency: bizCurrency,
        location: bizLocation.trim(),
      });
      setBizSavedMsg('Business settings saved.');
    } finally {
      setSavingBiz(false);
    }
  };

  const filteredLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (l) =>
        l.action.toLowerCase().includes(q) ||
        l.summary.toLowerCase().includes(q) ||
        l.actorName.toLowerCase().includes(q)
    );
  }, [auditLogs, auditSearch]);

  return (
    <div className="space-y-6">
      {/* Staff Roster & Invites */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Staff Accounts & Permissions ({members.length})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Each employee signs in individually with role-enforced access
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-4">Staff Member</th>
                  <th className="py-2.5 px-4">Assigned Role</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {members.map((m) => {
                  const isWorkspaceOwner = m.uid === business.ownerId;
                  return (
                    <tr key={m.uid} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-medium text-slate-900">
                        {m.displayName}
                        {m.uid === currentUid ? ' (You)' : ''}
                      </td>
                      <td className="py-3 px-4">
                        {isOwner && !isWorkspaceOwner ? (
                          <select
                            value={m.role}
                            onChange={(e) =>
                              onUpdateMember(m, e.target.value as StaffRole, m.status)
                            }
                            aria-label={`Role for ${m.displayName}`}
                            className="px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                          >
                            <option value="manager">Manager</option>
                            <option value="sales_attendant">Sales Attendant</option>
                            <option value="storekeeper">Storekeeper</option>
                          </select>
                        ) : (
                          <span className="text-slate-800">{ROLE_LABELS[m.role]}</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {isOwner && !isWorkspaceOwner ? (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateMember(
                                m,
                                m.role,
                                m.status === 'active' ? 'suspended' : 'active'
                              )
                            }
                            className={`text-xs font-medium underline cursor-pointer ${
                              m.status === 'active' ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {m.status === 'active' ? 'Active (Suspend)' : 'Suspended (Reactivate)'}
                          </button>
                        ) : (
                          <span
                            className={
                              m.status === 'active'
                                ? 'font-medium text-emerald-700'
                                : 'font-medium text-red-700'
                            }
                          >
                            {m.status === 'active' ? 'Active' : 'Suspended'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Invite Staff Panel or Role Permissions Summary */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          {canAudit ? (
            <>
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-emerald-800" />
                <h2 className="text-sm font-semibold text-slate-900">Invite Staff Member</h2>
              </div>
              <form onSubmit={handleInviteSubmit} className="space-y-3">
                {inviteError && (
                  <div className="p-2.5 bg-red-50 border border-red-200 rounded text-xs text-red-800">
                    {inviteError}
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Staff Google Email
                  </label>
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="staff@example.com"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Role Assignment
                  </label>
                  <select
                    value={inviteRole}
                    onChange={(e) =>
                      setInviteRole(e.target.value as Exclude<StaffRole, 'owner'>)
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    <option value="manager">Manager</option>
                    <option value="sales_attendant">Sales Attendant</option>
                    <option value="storekeeper">Storekeeper</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={inviting}
                  className="w-full py-2 text-xs font-semibold text-white bg-emerald-800 rounded-md hover:bg-emerald-900 disabled:opacity-60 cursor-pointer"
                >
                  {inviting ? 'Sending Invite...' : 'Send Workspace Invite'}
                </button>
              </form>

              {sentInvites.filter((i) => i.status === 'pending').length > 0 && (
                <div className="pt-3 border-t border-slate-200 space-y-2">
                  <div className="text-xs font-medium text-slate-700">Pending Invitations</div>
                  {sentInvites
                    .filter((i) => i.status === 'pending')
                    .map((inv) => (
                      <div
                        key={inv.id}
                        className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-0"
                      >
                        <div>
                          <div className="font-medium text-slate-800">{inv.invitedEmail}</div>
                          <div className="text-slate-500">{ROLE_LABELS[inv.role]}</div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await onRevokeInvite(inv.id);
                            loadInvitesAndLogs();
                          }}
                          className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                          title="Revoke invite"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#0F2438]" />
                <h2 className="text-sm font-semibold text-slate-900">Your Role Permissions</h2>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                You are signed in as <strong>{ROLE_LABELS[memberRole]}</strong>:{' '}
                {ROLE_PERMISSIONS_SUMMARY[memberRole]}
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Business Settings (Owner Only) */}
      {isOwner && (
        <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Business Profile & Settings</h2>
          {bizSavedMsg && (
            <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-900">
              {bizSavedMsg}
            </div>
          )}
          <form onSubmit={handleSaveBusiness} className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-end">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Business Name</label>
              <input
                type="text"
                required
                value={bizName}
                onChange={(e) => setBizName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Sector</label>
              <select
                value={bizType}
                onChange={(e) => setBizType(e.target.value as BusinessType)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {Object.entries(BUSINESS_TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Location</label>
              <input
                type="text"
                value={bizLocation}
                onChange={(e) => setBizLocation(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <label className="block text-xs font-medium text-slate-700 mb-1">Currency</label>
                <select
                  value={bizCurrency}
                  onChange={(e) => setBizCurrency(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="UGX">UGX</option>
                  <option value="KES">KES</option>
                  <option value="TZS">TZS</option>
                  <option value="RWF">RWF</option>
                  <option value="USD">USD</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={savingBiz}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F2438] rounded-md hover:bg-[#16334F] cursor-pointer whitespace-nowrap"
              >
                {savingBiz ? 'Saving...' : 'Save'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Immutable Audit Trail (Owner & Manager) */}
      {canAudit && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Immutable Activity & Audit Trail
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Traceable record of all sales, deliveries, adjustments, and permission updates
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Filter audit events..."
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-md"
              />
              <button
                type="button"
                onClick={loadInvitesAndLogs}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh
              </button>
            </div>
          </div>

          {loadingLogs ? (
            <div className="p-8 text-center text-sm text-slate-500">Loading audit events...</div>
          ) : filteredLogs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-600">
              No audit events recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                    <th className="py-2.5 px-4">Timestamp</th>
                    <th className="py-2.5 px-4">Actor & Role</th>
                    <th className="py-2.5 px-4">Action</th>
                    <th className="py-2.5 px-4">Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {filteredLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">
                        {log.createdAt?.toDate
                          ? log.createdAt.toDate().toLocaleString('en-UG', {
                              dateStyle: 'short',
                              timeStyle: 'short',
                            })
                          : 'Just now'}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <span className="font-medium text-slate-900">{log.actorName}</span>
                        <span className="text-slate-500"> · {ROLE_LABELS[log.actorRole]}</span>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                        {log.action}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">{log.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
