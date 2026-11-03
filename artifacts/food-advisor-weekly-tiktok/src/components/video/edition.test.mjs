// Run: node --test src/components/video/edition.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { showPilot, editionIndex, EDITIONS } from './editionRules.ts';
const before = Date.UTC(2026, 10, 23, 9);
test('23 Nov edition may show pilot (window ends 30 Nov)', () => assert.equal(showPilot('2026-11-23', before), true));
test('30 Nov edition never shows pilot (window overlaps 1 Dec 13:57)', () => assert.equal(showPilot('2026-11-30', Date.UTC(2026, 10, 30, 9)), false));
test('7 Dec edition shows standard Pro', () => assert.equal(showPilot('2026-12-07', Date.UTC(2026, 11, 7, 9)), false));
test('old edition rendered after expiry does not revive pilot', () => {
  assert.equal(showPilot('2026-11-09', Date.UTC(2026, 11, 1, 13, 57)), false);
  assert.equal(showPilot('2026-11-02', Date.UTC(2027, 0, 4)), false);
});
test('rotation is deterministic over four editions', () => {
  assert.equal(EDITIONS.length, 4);
  assert.deepEqual(['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30'].map(editionIndex), [0, 1, 2, 3, 0]);
});
