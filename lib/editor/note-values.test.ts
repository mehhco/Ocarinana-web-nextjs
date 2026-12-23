import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatNoteValue,
  getNoteSemitones,
  getNoteSolfegeName,
  getNoteSortKey,
  isAccidentalNote,
} from './note-values.ts';

test('通用升降音：任意 1–7 音级带 #/b 都可读取，半音和高低排序正确', () => {
  assert.equal(getNoteSemitones('1'), 0);
  assert.equal(getNoteSemitones('#4'), 6);
  assert.equal(getNoteSemitones('b7'), 10);
  assert.equal(getNoteSemitones('b3'), 3);
  assert.equal(getNoteSemitones('#7'), 12);
  assert.equal(formatNoteValue('#4'), '♯4');
  assert.equal(formatNoteValue('b7'), '♭7');
  assert.equal(getNoteSolfegeName('#4'), '升 fa');
  assert.equal(getNoteSolfegeName('b3'), '降 mi');
  assert.equal(isAccidentalNote('#4'), true);
  assert.equal(isAccidentalNote('4'), false);
  assert.ok(getNoteSortKey('b3') < getNoteSortKey('3'));
  assert.ok(getNoteSortKey('#4') > getNoteSortKey('4'));
});
