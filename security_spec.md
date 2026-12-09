# StockWise Security Specification (Phase 0 TDD)

## 1. Core Data Invariants
1. **Master Gate Isolation**: Every business resource under `/businesses/{businessId}/*` is strictly accessible only to verified, active staff members listed in `/businesses/{businessId}/members/{request.auth.uid}` (or the bootstrapped admin email when verified).
2. **PII Isolation**: User email addresses are stored exclusively in `/users/{userId}` (readable only by the owner of `{userId}`) and `/invites/{inviteId}` (readable only by the invited verified email or the business owner/manager). `/businesses/{businessId}/members/{memberUid}` stores zero PII.
3. **Zero Self-Assigned Privilege Escalation**: A user cannot create or update their own `/members/{uid}` document to assign themselves `owner` or `manager` unless either (a) they are atomically creating a new business where `getAfter(.../businesses/{businessId}).data.ownerId == request.auth.uid`, or (b) they are redeeming a valid `pending` `/invites/{inviteId}` matching their verified `request.auth.token.email` and exact `role`, while atomically flipping that invite to `accepted`.
4. **Immutable Ledgers & Terminal Locking**:
   - `stockMovements` and `auditLogs` are append-only (`allow update, delete: if false`).
   - `adjustments` with terminal status (`approved` or `rejected`) cannot be mutated afterwards.
   - `sales` with terminal status (`returned`) cannot be mutated afterwards.
   - `purchases` with terminal status (`received` or `cancelled`) cannot be mutated afterwards.
5. **Role-Based Action Boundaries**:
   - `sales_attendant` cannot create/modify products, confirm purchases, approve adjustments, or record/view expenses.
   - `storekeeper` cannot approve/reject adjustments (`pending` only), record sales, or record/view expenses.
   - Only `owner` and `manager` can approve/reject `adjustments`, record/update `expenses`, and view `auditLogs`.
   - Only `owner` can update business settings or modify staff member roles.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Product Create**: Adding `isAdminApproved: true` to a `/products/{id}` write -> MUST fail (`keys().hasOnly(...)`).
2. **Self-Role Escalation**: A `sales_attendant` updating `/businesses/{id}/members/{myUid}` to `role: "owner"` -> MUST fail.
3. **Unverified Email Admin Spoof**: Token with `email: "omunenefarouk69@gmail.com"` and `email_verified: false` -> MUST fail (`isVerified()` requires `email_verified == true`).
4. **PII Scraping**: Reading `/users/{otherUid}` as an authenticated non-owner -> MUST fail.
5. **ID Poisoning**: Creating `/businesses/{id}/products/<200-char string with $>` -> MUST fail (`isValidId()`).
6. **Client-Forged Timestamp**: Submitting `createdAt: Timestamp(2020-01-01)` instead of `request.time` -> MUST fail.
7. **Unauthorized Approval**: A `storekeeper` attempting to create an adjustment with `status: "approved"` or update a `pending` adjustment to `approved` -> MUST fail.
8. **Audit Log Tampering**: Any user (even `owner`) attempting to `update` or `delete` `/businesses/{id}/auditLogs/{logId}` -> MUST fail.
9. **Terminal State Mutation**: Attempting to update an already `approved` adjustment back to `pending` -> MUST fail.
10. **Cross-Business Leakage**: An active member of Business A listing `/businesses/B/sales` -> MUST fail.
11. **Invite Hijacking**: User B attempting to accept an invite whose `invitedEmail` belongs to User A -> MUST fail.
12. **Blanket List Query Scraping**: Unscoped `list` on `/invites` without matching `invitedEmail` or business ownership -> MUST fail.
