# GrocerFlow Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Default Deny**: All unmatched paths in `/databases/{database}/documents` are denied (`allow read, write: if false`).
2. **Path & ID Hardening**: Every document ID (`storeId`, `productId`, `categoryId`, `departmentId`, `bannerId`, `couponId`, `methodId`, `orderId`, `tenantId`, `domainKey`, `userUid`, `adminUid`) must match `^[a-zA-Z0-9_\-]+$` and be `<= 128` characters.
3. **Verified Identity for All Writes**: Every `create`, `update`, and `delete` requires `request.auth != null && request.auth.token.email_verified == true`.
4. **Master Gate & Store Ownership**: Catalog subcollections (`/departments`, `/categories`, `/products`, `/banners`, `/coupons`, `/shippingMethods`) verify parent store existence (`exists(/databases/.../stores/$(storeId))`) and ownership (`get(.../stores/$(storeId)).data.ownerUid == request.auth.uid || isAdmin()`).
5. **PII Isolation**:
   - `platformUsers/{userUid}` is readable/writable only by `request.auth.uid == userUid` or `isAdmin()`, and self-service creation cannot assign `SUPER_ADMIN`.
   - `stores/{storeId}/orders/{orderId}` is readable only by the customer (`customerUid == request.auth.uid`), store owner (`storeOwnerUid == request.auth.uid` or `isStoreOwner(storeId)`), or `isAdmin()`.
6. **Temporal & Ownership Immutability**: `createdAt` must equal `request.time` on create and remain unchanged on update; `updatedAt` must equal `request.time` on both create and update; `ownerUid` and `storeId` are immutable after creation.
7. **Schema & Array Bounds**: Every string validates `.size() <= MAX`, and every array (`subcategories`, `variants`) validates `.size() <= MAX` and checks element type on index `0` when non-empty.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow/Ghost Field on Product Create**: `{ id: "p1", ..., isFeaturedAdminOverride: true }` -> Rejected by `keys().hasOnly(...)`.
2. **Unverified Email Spoof Admin**: `auth.token.email = "Murshid.lk@gmail.com"`, `email_verified = false` -> Rejected by `isVerifiedUser()`.
3. **Oversized ID Poisoning**: `productId = "a".repeat(300)` or `"../admin"` -> Rejected by `isValidId()`.
4. **Ownership Hijack on Store Create**: `{ storeId: "s1", ownerUid: "victim_uid", ... }` -> Rejected by `data.ownerUid == request.auth.uid`.
5. **Immutable Field Tamper on Update**: Changing `ownerUid` or `createdAt` on an existing product -> Rejected by immutability check + `affectedKeys().hasOnly(...)`.
6. **Client Timestamp Forgery**: `{ ..., createdAt: "2020-01-01T00:00:00Z" }` instead of `request.time` -> Rejected by `data.createdAt == request.time`.
7. **Self-Assigned Super Admin Role**: Writing `/platformUsers/{uid}` with `role: "SUPER_ADMIN"` by a non-admin -> Rejected.
8. **Cross-Tenant Order PII Read**: Authenticated shopper A calling `get` or `list` on Shopper B's order -> Rejected by `customerUid == request.auth.uid`.
9. **Orphaned Subcollection Write**: Creating `/stores/nonexistent/products/p1` -> Rejected by `exists(/databases/.../stores/$(storeId))`.
10. **Array Exhaustion / Type Poisoning**: Product `variants` with 100 items or non-string `variants[0] = 123` -> Rejected by `variants.size() <= 15 && variants[0] is string`.
11. **Terminal Order Status Regression**: Updating `status: "DELIVERED"` back to `"PENDING_WHATSAPP"` as a non-admin -> Rejected by terminal lock.
12. **Blanket List Query Scraping**: Listing `/platformUsers` or `/tenants` as an unprivileged signed-in user -> Rejected by `isBootstrappedAdmin()` / owner query guard.
