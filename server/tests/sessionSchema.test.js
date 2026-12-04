const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Session } = require('../src/models/MobileWorkspace');

test('session schema declares every field used by session persistence and rotation', () => {
  const persistedAt = new Date();
  const values = {
    user: '507f1f77bcf86cd799439011',
    digest: 'access-digest',
    deviceId: 'device-12345678',
    refreshHash: 'refresh-hash',
    refreshExpiresAt: persistedAt,
    device: 'COVEY client',
    lastSeen: persistedAt,
    lastRotatedAt: persistedAt,
    revoked: false,
    revokedAt: persistedAt,
    expiresAt: persistedAt,
    usedRefreshHashes: ['previous-refresh-hash'],
  };
  const session = new Session(values);

  for (const [field, value] of Object.entries(values)) {
    const actual = session.get(field);
    assert.notEqual(actual, undefined, `Session schema did not retain ${field}`);
    if (field === 'user') assert.equal(String(actual), value);
    else if (field === 'usedRefreshHashes') assert.deepEqual([...actual], value);
    else if (value instanceof Date) assert.equal(actual.getTime(), value.getTime());
    else assert.equal(actual, value);
  }
});
