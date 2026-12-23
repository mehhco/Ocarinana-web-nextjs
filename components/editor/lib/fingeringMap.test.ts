import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FINGERING_MAP,
  getAvailableKeySignatures,
} from './fingeringMap.ts';

test('bB 指法已取消：指法库只保留原有 C/F/G 三套', () => {
  assert.deepEqual(getAvailableKeySignatures('12-hole'), ['C', 'F', 'G']);
  assert.deepEqual(getAvailableKeySignatures('6-hole'), ['C', 'F', 'G']);
  assert.equal('Bb' in FINGERING_MAP['12-hole'], false);
  assert.equal('Bb' in FINGERING_MAP['6-hole'], false);
});
