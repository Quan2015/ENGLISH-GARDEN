# Security Specification — English Garden

## 1. Data Invariants
1. Every `/players/{uid}` document belongs strictly to `request.auth.uid == uid`. No other user may read, list, create, update, or delete it.
2. Every `/players/{uid}/saves/{serverId}` document belongs strictly to `request.auth.uid == uid`, where `serverId` must be one of `green-valley`, `sunny-farm`, `blue-lake`, `flower-town`.
3. Private garden plots (`gardenPlots`), inventory (`inventory`), coins, XP, level, and English progress live inside `/players/{uid}/saves/{serverId}` and are strictly inaccessible to any other user.
4. `uid`, `serverId`, and `createdAt` are immutable after creation; `updatedAt` and `createdAt` must equal `request.time`.
5. Array lengths are strictly bounded (`gardenPlots <= 48`, `inventory <= 28`, `learnedWords <= 200`, `quests <= 24`, `discoveredAreas <= 24`) to prevent storage/quota abuse.
6. Public online presence docs live under `/servers/{serverId}/presence/{uid}` with zero PII or private garden data; each player can only create, update, or delete their own presence doc, and list queries are capped at `limit <= 25`.
7. Live 1v1 Translation Duel queue (`/servers/{serverId}/duelQueue/{uid}`) allows owner-only write/delete, and duel rooms (`/servers/{serverId}/duelRooms/{roomId}`) are readable/writable strictly by `hostUid` and `guestUid`, with each player permitted to update only their own score state.
8. Direct duel invites (`/servers/{serverId}/duelInvites/{inviteId}`) and peer-to-peer coin donations (`/servers/{serverId}/coinDonations/{donationId}`) are readable only by sender/recipient; donations cannot touch another player's private save and are atomically claimed (`pending -> claimed`) strictly by the recipient.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Cross-user read on `/players/victim_uid/saves/green-valley` by `attacker_uid`.
2. Cross-user write/harvest on `/players/victim_uid/saves/green-valley` by `attacker_uid`.
3. Unauthenticated read or write on `/players/any_uid`.
4. Shadow field injection (`isAdmin: true`, `ghostField: 1`) on `/players/{uid}` create or update.
5. Identity spoofing (`uid: "other_user"`) inside `/players/{uid}` payload.
6. Invalid `serverId` path (`/players/{uid}/saves/hacked-server`).
7. Oversized `displayName` (> 32 chars) or empty `displayName`.
8. Client-forged timestamp (`createdAt: "2020-01-01"`) instead of `request.time`.
9. Unbounded array injection (`gardenPlots` with > 48 entries or `inventory` with > 28 entries).
10. Collection list scraping on `/players` or `/players/{uid}/saves`.
11. Negative coins or level < 1 injection.
12. Mutating immutable `uid` or `serverId` on update.
