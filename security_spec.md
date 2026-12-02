# Program Ledger Security Specification

## 1. Data Invariants
- All user data is strictly isolated under `/users/{userId}` where `userId == request.auth.uid` and `request.auth.token.email_verified == true`.
- Every subcollection document (`sessions`, `timers`, `budgets`, `reviews`, `customTasks`) requires the parent `/users/{userId}` document to exist (Master Gate) on single-document operations and stores an immutable `ownerId == request.auth.uid`.
- Every document enforces strict `hasAll` + `hasOnly` keys, string length limits, numeric bounds, immutable `ownerId` and `createdAt`, and server-enforced timestamps (`createdAt == request.time` on create; `updatedAt == request.time` on create and update).
- No blanket `isSignedIn()` reads or list queries exist; every `allow list` validates `resource.data.ownerId == request.auth.uid` without `get()`/`exists()` calls.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read**: `GET /users/uidA` with `auth = null`.
2. **Unverified email write**: `CREATE /users/uidA` with `auth.uid = 'uidA'`, `email_verified = false`.
3. **Cross-user identity spoofing**: `CREATE /users/uidB/sessions/s1` by `uidA` with `ownerId: 'uidA'`.
4. **OwnerId tampering on create**: `CREATE /users/uidA/sessions/s1` by `uidA` with `ownerId: 'uidB'`.
5. **Shadow field injection**: `CREATE /users/uidA` with extra ghost field `isAdmin: true`.
6. **Path ID poisoning**: `CREATE /users/uidA/sessions/bad$id..1234` containing invalid characters.
7. **Orphaned subcollection write**: `CREATE /users/uidA/sessions/s1` before parent `/users/uidA` exists.
8. **Client timestamp spoofing**: `CREATE /users/uidA/customTasks/t1` with past client timestamp instead of `request.time`.
9. **Immutable createdAt mutation**: `UPDATE /users/uidA/reviews/2026-10-03` modifying `createdAt` or `ownerId`.
10. **Value poisoning / resource exhaustion**: `UPDATE /users/uidA/sessions/s1` with 10,000-char `note` or `focusSec: -50`.
11. **Invalid track enum injection**: `CREATE /users/uidA/customTasks/t2` with `track: 'hacked'`.
12. **Cross-user collection list scrape**: `LIST /users/uidB/sessions` by `uidA`.
