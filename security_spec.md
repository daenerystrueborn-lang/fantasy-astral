# Security Specification & Hardened Firestore Rules Audit (Phase 0)

## 1. Data Invariants
1. **Strict Identity Binding**: Every user-owned document (`UserPublicProfile`, `UserPrivateInfo`, `PlayerStyleRecord`, `ChatRoom`, `ChatRoomMember`, `ChatMessage`) must carry a `uid` / `createdBy` / `senderUid` matching `request.auth.uid` at creation, and remain immutable afterward.
2. **Authenticated Sessions, Verified Email & PII Isolation**: Standard reads/writes require `request.auth != null` with either `request.auth.token.email_verified == true` or an explicit Firebase Anonymous session (`request.auth.token.firebase.sign_in_provider == 'anonymous'`). Admin checks (`isAdmin()`) strictly require `email_verified == true` and reject anonymous sessions. Private PII (`email`, `phone`) exists only inside `/users/{userId}/private/{docId}` and is never exposed in `/users/{userId}` or readable by non-owners.
3. **Master Gate & Room Membership**: Access to `/chatRooms/{roomId}/messages/{messageId}` and `/chatRooms/{roomId}/members/{memberId}` is gated by verifying that the parent `/chatRooms/{roomId}` document exists and that the user is either an authorized member of that room (`exists(/databases/$(database)/documents/chatRooms/$(roomId)/members/$(request.auth.uid))`), an admin, or accessing a verified `global` room.
4. **Immutable Audit Fields & Server Timestamps**: `createdAt`, `updatedAt`, `joinedAt`, and `grantedAt` must strictly equal `request.time`. Document creators (`createdBy`) and message fields (`id`, `roomId`, `senderUid`, `createdAt`) cannot be mutated.
5. **Path & Payload Bounds**: Every document ID path variable matches `^[a-zA-Z0-9_-]{1,128}$` via `isValidId()`, every string has explicit `.size()` bounds, and exact key allowlists (`hasAll` + `hasOnly`) prevent shadow/ghost fields.
6. **Zero Unbounded List Scraping**: No collection permits blanket `allow list: if isSignedIn();`. List rules evaluate `resource.data` directly without `get()` or `exists()`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. **Identity Spoofing (Profile)**: Create `/users/userA` while authenticated as `userB` with `uid: "userA"`.
2. **Self-Assigned Admin Escalation**: Create or update `/admins/userA` as non-admin `userA`.
3. **Shadow / Ghost Field Injection**: Update `/users/userA` with `{ displayName: "Hero", isVerified: true, role: "owner", updatedAt: request.time }`.
4. **Unverified Email Bypass**: Attempt any write using a non-anonymous provider when `request.auth.token.email_verified == false`, or attempt admin actions from an anonymous session.
5. **Email Spoofing Admin Bypass**: Authenticate with admin email `daenerystrueborn@gmail.com` where `email_verified: false` and attempt to read `/users/victim/private/info`.
6. **PII Blanket Read**: Read `/users/victim/private/info` while signed in as unrelated `attacker`.
7. **ID Poisoning**: Attempt `create` on `/chatRooms/<2000-char-string>` or `/chatRooms/bad..slash`.
8. **Orphaned Chat Message**: Create `/chatRooms/nonexistent_room/messages/m1` where parent `/chatRooms/nonexistent_room` does not exist.
9. **Unauthorized Guild Message**: Create a message inside a `guild` chat room without a `/members/{uid}` record.
10. **Client Timestamp Forgery**: Create a `ChatMessage` with backdated `createdAt` instead of `request.time`.
11. **Message Tampering**: Attempt `update` on an existing `/chatRooms/{roomId}/messages/{messageId}` to rewrite `body` or `senderUid`.
12. **Blanket Query Scraping**: Execute `list` on `/users` or `/playerStyles` without scoping to own `uid`.
