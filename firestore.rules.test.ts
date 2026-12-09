/**
 * Phase 0 Payload-First Security TDD Suite for StockWise
 * Documents the 12 adversarial payloads ("Dirty Dozen") verified against firestore.rules.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  targetPath: string;
  expectedResult: 'PERMISSION_DENIED';
  rationale: string;
  payload: Record<string, unknown>;
}

export const DIRTY_DOZEN_PAYLOADS: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Shadow Field Injection on Product Create',
    targetPath: '/businesses/biz-1/products/prod-1',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'keys().hasOnly(...) rejects unwhitelisted ghost fields like isAdminApproved.',
    payload: {
      businessId: 'biz-1',
      name: 'Maize Flour 2kg',
      sku: 'MF-001',
      category: 'Grains',
      variation: '2kg Packet',
      unit: 'packets',
      qualityGrade: 'Prime / Grade A',
      openingStock: 50,
      currentStock: 50,
      reorderLevel: 10,
      buyingPrice: 4500,
      sellingPrice: 6000,
      damagedStock: 0,
      status: 'active',
      createdBy: 'uid-owner',
      isAdminApproved: true,
    },
  },
  {
    id: 2,
    name: 'Self-Role Escalation by Sales Attendant',
    targetPath: '/businesses/biz-1/members/uid-attendant',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'Non-owners can only update displayName and updatedAt on their own member doc.',
    payload: { role: 'owner' },
  },
  {
    id: 3,
    name: 'Unverified Email Admin Spoof',
    targetPath: '/businesses/biz-1/auditLogs/log-1',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'isVerified() mandates request.auth.token.email_verified == true.',
    payload: { auth: { email: 'omunenefarouk69@gmail.com', email_verified: false } },
  },
  {
    id: 4,
    name: 'Cross-User PII Scraping',
    targetPath: '/users/uid-other',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'allow get on /users/{userId} restricts read to request.auth.uid == userId.',
    payload: { requesterUid: 'uid-attacker' },
  },
  {
    id: 5,
    name: 'ID Poisoning with Oversized Non-Alphanumeric Key',
    targetPath: '/businesses/biz-1/products/' + 'A'.repeat(200) + '$bad',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'isValidId() restricts document IDs to <=128 chars matching ^[a-zA-Z0-9_\\-]+$.',
    payload: {},
  },
  {
    id: 6,
    name: 'Client-Forged Timestamp',
    targetPath: '/businesses/biz-1/expenses/exp-1',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'incoming().createdAt == request.time blocks backdated timestamps.',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 7,
    name: 'Unauthorized Adjustment Self-Approval by Storekeeper',
    targetPath: '/businesses/biz-1/adjustments/adj-1',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'Storekeepers can only create adjustments with status == pending.',
    payload: { status: 'approved', reviewedBy: 'uid-storekeeper' },
  },
  {
    id: 8,
    name: 'Audit Log Deletion Attempt',
    targetPath: '/businesses/biz-1/auditLogs/log-1',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'auditLogs has allow update, delete: if false.',
    payload: {},
  },
  {
    id: 9,
    name: 'Terminal State Mutation on Approved Adjustment',
    targetPath: '/businesses/biz-1/adjustments/adj-approved',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'allow update requires existing().status == pending.',
    payload: { status: 'pending' },
  },
  {
    id: 10,
    name: 'Cross-Business Sales Scraping',
    targetPath: '/businesses/biz-2/sales',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'hasBusinessRole(businessId, ...) verifies active membership in biz-2.',
    payload: { requesterBusiness: 'biz-1' },
  },
  {
    id: 11,
    name: 'Invite Hijacking by Wrong Email',
    targetPath: '/invites/inv-for-alice',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'Accepting invite requires existing().invitedEmail == request.auth.token.email.',
    payload: { status: 'accepted', authEmail: 'eve@example.com' },
  },
  {
    id: 12,
    name: 'Blanket List Query on Invites',
    targetPath: '/invites',
    expectedResult: 'PERMISSION_DENIED',
    rationale: 'allow list requires resource.data.invitedEmail or invitedBy match.',
    payload: {},
  },
];
