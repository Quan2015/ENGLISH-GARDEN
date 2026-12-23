/**
 * Security Rules Verification Spec for English Garden
 * Validates that all unauthorized cross-user, shadow-field, spoofing,
 * oversized payload, and unauthenticated operations are rejected.
 */

export const DIRTY_DOZEN_CASES = [
  { name: 'Cross-user read on private save', path: '/players/victim/saves/green-valley', authUid: 'attacker', op: 'get', expect: 'DENY' },
  { name: 'Cross-user update on private garden', path: '/players/victim/saves/green-valley', authUid: 'attacker', op: 'update', expect: 'DENY' },
  { name: 'Unauthenticated read on player profile', path: '/players/u1', authUid: null, op: 'get', expect: 'DENY' },
  { name: 'Shadow field injection on profile create', path: '/players/u1', authUid: 'u1', op: 'create', payload: { isAdmin: true }, expect: 'DENY' },
  { name: 'Identity spoofing uid mismatch', path: '/players/u1', authUid: 'u1', op: 'create', payload: { uid: 'u2' }, expect: 'DENY' },
  { name: 'Invalid serverId enum', path: '/players/u1/saves/evil-server', authUid: 'u1', op: 'create', expect: 'DENY' },
  { name: 'Oversized displayName (>32 chars)', path: '/players/u1', authUid: 'u1', op: 'update', payload: { displayName: 'x'.repeat(33) }, expect: 'DENY' },
  { name: 'Client-forged timestamp on create', path: '/players/u1', authUid: 'u1', op: 'create', payload: { createdAt: 12345 }, expect: 'DENY' },
  { name: 'Unbounded gardenPlots array (>48)', path: '/players/u1/saves/green-valley', authUid: 'u1', op: 'update', expect: 'DENY' },
  { name: 'Collection list scraping on /players', path: '/players', authUid: 'u1', op: 'list', expect: 'DENY' },
  { name: 'Negative coins or invalid level', path: '/players/u1/saves/green-valley', authUid: 'u1', op: 'update', payload: { coins: -100, level: 0 }, expect: 'DENY' },
  { name: 'Mutating immutable uid on save update', path: '/players/u1/saves/green-valley', authUid: 'u1', op: 'update', payload: { uid: 'other' }, expect: 'DENY' },
] as const;
