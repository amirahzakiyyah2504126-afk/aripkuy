# Security Specification — ArsipHub Firestore Rules

## 1. Data Invariants
1. **Verified Identity Gate**: Every read/write on `archives`, `settings`, and `users` requires `request.auth != null && request.auth.token.email_verified == true`.
2. **Strict Workspace Query Binding**: Every `list` query on `archives` must filter `resource.data.workspaceId == 'arsiphub-main'` without `get()` or `exists()` lookups.
3. **Immutable Ownership & Creation Timestamps**: `id`, `workspaceId`, `ownerUid`, and `createdAt` cannot be modified after creation. `createdAt == request.time` on create and `updatedAt == request.time` on create/update.
4. **Terminal State Protection**: Once an archive reaches `archiveStatus == 'Dimusnahkan'`, only a verified admin can modify it.
5. **Strict Key & Size Enforcement**: Every create enforces `keys().hasAll(...)` and `keys().hasOnly(...)`; every update enforces named action branches with `affectedKeys().hasOnly(...)`; every string enforces `.size()` limits.
6. **PII Isolation**: User role profiles under `/users/{userId}` contain no email/phone/address PII and can only be read/written by the owning UID (`request.auth.uid == userId`), with `allow list: if false`.

## 2. Dirty Dozen Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated List**: Anonymous client calls `getDocs(collection(db, 'archives'))`.
2. **Unverified Email Write**: Authenticated user with `email_verified: false` tries to create an archive.
3. **Shadow Ghost Field**: Verified user creates archive with extra field `isAdmin: true`.
4. **UID Spoofing**: Verified user creates archive with `ownerUid: 'other-user-uid'`.
5. **Path ID Poisoning**: Verified user creates `/archives/../../bad$id` with invalid characters.
6. **Timestamp Forgery**: Verified user creates archive with backdated client timestamp instead of `request.time`.
7. **Immutable Owner Tampering**: Verified user updates `ownerUid` or `createdAt` on an existing archive.
8. **Type / Size Poisoning**: Verified user updates `letterNumber` with a 500-char string or boolean.
9. **Terminal Destruction Tampering**: Non-admin user tries to modify an already `Dimusnahkan` archive.
10. **Cross-User Profile Read**: User A attempts `getDoc(doc(db, 'users', 'user-b'))`.
11. **User Collection Scraping**: User A attempts `getDocs(collection(db, 'users'))`.
12. **Unrestricted Settings ID**: User attempts to write `/settings/arbitrary_doc_id` instead of `report_config`.
