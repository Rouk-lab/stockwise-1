import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './lib/firebase';
import {
  acceptWorkspaceInvite,
  confirmPurchaseDelivery,
  createBusinessWorkspace,
  createProductRecord,
  createTeamInvite,
  deleteExpenseEntry,
  ensureUserProfile,
  listMyOwnedBusinesses,
  listPendingInvitesForEmail,
  loadStarterUgandanDataset,
  logBackupExport,
  processSaleReturn,
  recordExpenseEntry,
  recordPurchaseOrder,
  recordSalesBatch,
  reviewStockAdjustment,
  revokeTeamInvite,
  submitStockAdjustment,
  switchActiveBusiness,
  updateBusinessSettings,
  updateMemberRoleOrStatus,
  updateProductRecord,
} from './lib/stockwiseService';
import type { ActorContext } from './lib/stockwiseService';
import {
  canManagePurchases,
  canRecordSales,
  canViewFinancials,
} from './types/stockwise';
import type {
  Business,
  BusinessInvite,
  BusinessMember,
  ExpenseRecord,
  Product,
  PurchaseRecord,
  SaleRecord,
  StockAdjustment,
  UserProfile,
  WorkspaceSection,
} from './types/stockwise';
import { LandingSignIn } from './components/LandingSignIn';
import { WorkspaceOnboarding } from './components/WorkspaceOnboarding';
import { SidebarNav } from './components/SidebarNav';
import { TopHeader } from './components/TopHeader';
import { OverviewView } from './components/OverviewView';
import { InventoryView } from './components/InventoryView';
import { SalesView } from './components/SalesView';
import { PurchasesView } from './components/PurchasesView';
import { QualityLossesView } from './components/QualityLossesView';
import { ExpensesView } from './components/ExpensesView';
import { ReportsBackupView } from './components/ReportsBackupView';
import { TeamAuditView } from './components/TeamAuditView';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [ownedBusinesses, setOwnedBusinesses] = useState<Business[]>([]);
  const [pendingInvites, setPendingInvites] = useState<BusinessInvite[]>([]);
  const [activeBusiness, setActiveBusiness] = useState<Business | null>(null);
  const [currentMember, setCurrentMember] = useState<BusinessMember | null>(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);

  // Live collections scoped by business & role
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [adjustments, setAdjustments] = useState<StockAdjustment[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [members, setMembers] = useState<BusinessMember[]>([]);
  const [dataLoading, setDataLoading] = useState(false);

  // UI Navigation & quick actions
  const [activeSection, setActiveSection] = useState<WorkspaceSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [saleComposerOpen, setSaleComposerOpen] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const bootstrapUserWorkspace = useCallback(async (firebaseUser: User) => {
    setWorkspaceLoading(true);
    try {
      const userProf = await ensureUserProfile(firebaseUser);
      setProfile(userProf);

      const [owned, invites] = await Promise.all([
        listMyOwnedBusinesses(firebaseUser.uid),
        listPendingInvitesForEmail(firebaseUser.email || ''),
      ]);
      setOwnedBusinesses(owned);
      setPendingInvites(invites);
    } finally {
      setWorkspaceLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setProfile(null);
      setOwnedBusinesses([]);
      setPendingInvites([]);
      setActiveBusiness(null);
      setCurrentMember(null);
      setProducts([]);
      setSales([]);
      setPurchases([]);
      setAdjustments([]);
      setExpenses([]);
      setMembers([]);
      return;
    }
    void bootstrapUserWorkspace(user);
  }, [authReady, user, bootstrapUserWorkspace]);

  // Listen to activeBusiness and currentMember once profile.activeBusinessId is set
  useEffect(() => {
    if (!authReady || !user || !profile?.activeBusinessId) {
      setActiveBusiness(null);
      setCurrentMember(null);
      return;
    }
    const bizId = profile.activeBusinessId;
    const unsubBiz = onSnapshot(
      doc(db, 'businesses', bizId),
      (snap) => {
        if (snap.exists()) {
          setActiveBusiness({ id: snap.id, ...(snap.data() as Omit<Business, 'id'>) });
        } else {
          setActiveBusiness(null);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `businesses/${bizId}`)
    );

    const unsubMember = onSnapshot(
      doc(db, 'businesses', bizId, 'members', user.uid),
      (snap) => {
        if (snap.exists()) {
          setCurrentMember({ id: snap.id, ...(snap.data() as Omit<BusinessMember, 'id'>) });
        } else {
          setCurrentMember(null);
        }
      },
      (err) =>
        handleFirestoreError(err, OperationType.GET, `businesses/${bizId}/members/${user.uid}`)
    );

    return () => {
      unsubBiz();
      unsubMember();
    };
  }, [authReady, user, profile?.activeBusinessId]);

  // Subscribe to role-permitted workspace subcollections
  const activeBizId = activeBusiness?.id ?? '';
  const memberRole = currentMember?.role;
  const memberStatus = currentMember?.status;

  useEffect(() => {
    if (!authReady || !user || !activeBizId || !memberRole || memberStatus !== 'active') {
      setProducts([]);
      setSales([]);
      setPurchases([]);
      setAdjustments([]);
      setExpenses([]);
      setMembers([]);
      return;
    }

    setDataLoading(true);
    const unsubs: Array<() => void> = [];

    // 1. Products (all active staff)
    const productsPath = `businesses/${activeBizId}/products`;
    unsubs.push(
      onSnapshot(
        query(collection(db, productsPath), orderBy('name', 'asc'), limit(250)),
        (snap) => {
          setProducts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) })));
          setDataLoading(false);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, productsPath)
      )
    );

    // 2. Members (all active staff)
    const membersPath = `businesses/${activeBizId}/members`;
    unsubs.push(
      onSnapshot(
        query(collection(db, membersPath), limit(100)),
        (snap) => {
          setMembers(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BusinessMember, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, membersPath)
      )
    );

    // 3. Adjustments (all active staff)
    const adjustmentsPath = `businesses/${activeBizId}/adjustments`;
    unsubs.push(
      onSnapshot(
        query(collection(db, adjustmentsPath), orderBy('createdAt', 'desc'), limit(150)),
        (snap) => {
          setAdjustments(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StockAdjustment, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, adjustmentsPath)
      )
    );

    // 4. Sales (Owner, Manager, Sales Attendant)
    if (canRecordSales(memberRole)) {
      const salesPath = `businesses/${activeBizId}/sales`;
      unsubs.push(
        onSnapshot(
          query(collection(db, salesPath), orderBy('createdAt', 'desc'), limit(200)),
          (snap) => {
            setSales(
              snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SaleRecord, 'id'>) }))
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, salesPath)
        )
      );
    } else {
      setSales([]);
    }

    // 5. Purchases (Owner, Manager, Storekeeper)
    if (canManagePurchases(memberRole)) {
      const purchasesPath = `businesses/${activeBizId}/purchases`;
      unsubs.push(
        onSnapshot(
          query(collection(db, purchasesPath), orderBy('createdAt', 'desc'), limit(150)),
          (snap) => {
            setPurchases(
              snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PurchaseRecord, 'id'>) }))
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, purchasesPath)
        )
      );
    } else {
      setPurchases([]);
    }

    // 6. Expenses (Owner, Manager)
    if (canViewFinancials(memberRole)) {
      const expensesPath = `businesses/${activeBizId}/expenses`;
      unsubs.push(
        onSnapshot(
          query(collection(db, expensesPath), orderBy('expenseDate', 'desc'), limit(150)),
          (snap) => {
            setExpenses(
              snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ExpenseRecord, 'id'>) }))
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, expensesPath)
        )
      );
    } else {
      setExpenses([]);
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, activeBizId, memberRole, memberStatus]);

  const actor: ActorContext | null = useMemo(() => {
    if (!user || !currentMember) return null;
    return {
      uid: user.uid,
      name: currentMember.displayName,
      role: currentMember.role,
    };
  }, [user, currentMember]);

  const lowStockCount = useMemo(
    () => products.filter((p) => p.status === 'active' && p.currentStock <= p.reorderLevel).length,
    [products]
  );

  const pendingAdjustmentsCount = useMemo(
    () => adjustments.filter((a) => a.status === 'pending').length,
    [adjustments]
  );

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In was cancelled or failed.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  if (!authReady || (user && workspaceLoading)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm font-medium text-slate-600">Loading StockWise workspace...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <LandingSignIn
        onSignIn={handleGoogleSignIn}
        signingIn={signingIn}
        authError={authError}
      />
    );
  }

  if (!profile?.activeBusinessId || !activeBusiness || !currentMember) {
    return (
      <WorkspaceOnboarding
        userEmail={user.email || ''}
        userName={profile?.displayName || user.displayName || 'User'}
        pendingInvites={pendingInvites}
        onCreateBusiness={async (data) => {
          const newId = await createBusinessWorkspace({
            uid: user.uid,
            ownerName: profile?.displayName || user.displayName || 'Owner',
            ...data,
          });
          setProfile((prev) => (prev ? { ...prev, activeBusinessId: newId } : prev));
          const updatedOwned = await listMyOwnedBusinesses(user.uid);
          setOwnedBusinesses(updatedOwned);
        }}
        onAcceptInvite={async (invite) => {
          await acceptWorkspaceInvite({
            invite,
            uid: user.uid,
            displayName: profile?.displayName || user.displayName || 'Staff Member',
          });
          setProfile((prev) => (prev ? { ...prev, activeBusinessId: invite.businessId } : prev));
          setPendingInvites((prev) => prev.filter((i) => i.id !== invite.id));
        }}
        onSignOut={handleSignOut}
      />
    );
  }

  if (currentMember.status === 'suspended') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h1 className="font-display text-lg font-bold text-slate-900">
            Workspace access suspended
          </h1>
          <p className="text-sm text-slate-600">
            Your staff account in <strong>{activeBusiness.name}</strong> is currently suspended.
            Contact the business owner to restore access.
          </p>
          <button
            type="button"
            onClick={handleSignOut}
            className="px-4 py-2 text-sm font-medium text-white bg-[#0F2438] rounded-md cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const handleQuickAction = () => {
    if (activeSection === 'inventory') {
      setProductModalOpen(true);
    } else {
      setActiveSection('sales');
      setSaleComposerOpen(true);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <SidebarNav
        business={activeBusiness}
        ownedBusinesses={ownedBusinesses}
        memberRole={currentMember.role}
        memberName={currentMember.displayName}
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onSwitchBusiness={async (bizId) => {
          await switchActiveBusiness(user.uid, bizId);
          setProfile((prev) => (prev ? { ...prev, activeBusinessId: bizId } : prev));
          setActiveSection('overview');
        }}
        pendingAdjustmentsCount={pendingAdjustmentsCount}
        lowStockCount={lowStockCount}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopHeader
          businessName={activeBusiness.name}
          activeSection={activeSection}
          memberRole={currentMember.role}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onQuickAction={handleQuickAction}
          onSignOut={handleSignOut}
        />

        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto">
          {activeSection === 'overview' && actor && (
            <OverviewView
              business={activeBusiness}
              memberRole={currentMember.role}
              products={products}
              sales={sales}
              purchases={purchases}
              adjustments={adjustments}
              expenses={expenses}
              loading={dataLoading}
              onNavigate={setActiveSection}
              onLoadStarterData={() =>
                loadStarterUgandanDataset({ businessId: activeBusiness.id, actor })
              }
            />
          )}

          {activeSection === 'inventory' && actor && (
            <InventoryView
              currency={activeBusiness.currency}
              memberRole={currentMember.role}
              products={products}
              modalOpen={productModalOpen}
              onOpenModal={() => setProductModalOpen(true)}
              onCloseModal={() => setProductModalOpen(false)}
              onCreateProduct={async (data) => {
                await createProductRecord({
                  businessId: activeBusiness.id,
                  actor,
                  ...data,
                });
              }}
              onUpdateProduct={async (product, updates) => {
                await updateProductRecord({
                  businessId: activeBusiness.id,
                  actor,
                  product,
                  updates,
                });
              }}
            />
          )}

          {activeSection === 'sales' && actor && canRecordSales(currentMember.role) && (
            <SalesView
              currency={activeBusiness.currency}
              products={products}
              sales={sales}
              composerOpen={saleComposerOpen}
              onOpenComposer={() => setSaleComposerOpen(true)}
              onCloseComposer={() => setSaleComposerOpen(false)}
              onRecordSale={(data) =>
                recordSalesBatch({
                  businessId: activeBusiness.id,
                  actor,
                  ...data,
                })
              }
              onProcessReturn={(sale, product, reason) =>
                processSaleReturn({
                  businessId: activeBusiness.id,
                  actor,
                  sale,
                  product,
                  returnReason: reason,
                })
              }
            />
          )}

          {activeSection === 'purchases' && actor && canManagePurchases(currentMember.role) && (
            <PurchasesView
              currency={activeBusiness.currency}
              products={products}
              purchases={purchases}
              onCreatePurchase={(data) =>
                recordPurchaseOrder({
                  businessId: activeBusiness.id,
                  actor,
                  ...data,
                })
              }
              onConfirmDelivery={(purchase, product) =>
                confirmPurchaseDelivery({
                  businessId: activeBusiness.id,
                  actor,
                  purchase,
                  product,
                })
              }
            />
          )}

          {activeSection === 'quality' && actor && (
            <QualityLossesView
              currency={activeBusiness.currency}
              memberRole={currentMember.role}
              products={products}
              adjustments={adjustments}
              onSubmitAdjustment={(data) =>
                submitStockAdjustment({
                  businessId: activeBusiness.id,
                  actor,
                  ...data,
                })
              }
              onReviewAdjustment={(adjustment, product, decision, reviewNotes) =>
                reviewStockAdjustment({
                  businessId: activeBusiness.id,
                  actor,
                  adjustment,
                  product,
                  decision,
                  reviewNotes,
                })
              }
            />
          )}

          {activeSection === 'expenses' && actor && canViewFinancials(currentMember.role) && (
            <ExpensesView
              currency={activeBusiness.currency}
              memberRole={currentMember.role}
              expenses={expenses}
              onRecordExpense={(data) =>
                recordExpenseEntry({
                  businessId: activeBusiness.id,
                  actor,
                  ...data,
                })
              }
              onDeleteExpense={(expense) =>
                deleteExpenseEntry({
                  businessId: activeBusiness.id,
                  actor,
                  expense,
                })
              }
            />
          )}

          {activeSection === 'reports' && actor && (
            <ReportsBackupView
              business={activeBusiness}
              memberRole={currentMember.role}
              products={products}
              sales={sales}
              purchases={purchases}
              adjustments={adjustments}
              expenses={expenses}
              onLogExport={(format) =>
                logBackupExport({ businessId: activeBusiness.id, actor, format })
              }
            />
          )}

          {activeSection === 'team' && actor && (
            <TeamAuditView
              currentUid={user.uid}
              business={activeBusiness}
              memberRole={currentMember.role}
              members={members}
              onSendInvite={(email, role) =>
                createTeamInvite({
                  businessId: activeBusiness.id,
                  businessName: activeBusiness.name,
                  actor,
                  invitedEmail: email,
                  role,
                })
              }
              onRevokeInvite={(inviteId) =>
                revokeTeamInvite({
                  businessId: activeBusiness.id,
                  actor,
                  inviteId,
                })
              }
              onUpdateMember={(member, newRole, newStatus) =>
                updateMemberRoleOrStatus({
                  businessId: activeBusiness.id,
                  actor,
                  member,
                  newRole,
                  newStatus,
                })
              }
              onUpdateBusiness={(data) =>
                updateBusinessSettings({
                  businessId: activeBusiness.id,
                  actor,
                  ...data,
                })
              }
            />
          )}
        </main>
      </div>
    </div>
  );
}
