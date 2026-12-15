import assert from 'node:assert/strict';
import test from 'node:test';
import type { FingeringChecker } from '../scores/score-variants.ts';
import {
  RANGE_NOTE_OPTIONS,
  buildRangeNotes,
  evaluateRangeFit,
  getRangeNoteOption,
  getRangeSummary,
} from './ocarina-range.ts';

const allowAll: FingeringChecker = () => true;

test('手动音域选项覆盖低/中/高三个音区，共 21 个自然音级', () => {
  assert.equal(RANGE_NOTE_OPTIONS.length, 21);
  assert.equal(RANGE_NOTE_OPTIONS[0].id, 'low-1');
  assert.equal(RANGE_NOTE_OPTIONS[0].label, '低音1');
  assert.equal(RANGE_NOTE_OPTIONS[20].id, 'high-7');
  assert.equal(RANGE_NOTE_OPTIONS[20].label, '高音7');
  assert.equal(getRangeNoteOption('basic-3')?.label, '3');
  assert.equal(getRangeNoteOption('nope'), null);
});

test('区间包含端点之间的所有自然音级，写反端点会自动交换', () => {
  const range = buildRangeNotes('low-7', 'high-4');
  const reversed = buildRangeNotes('high-4', 'low-7');

  assert.equal(range.length, 12);
  assert.equal(range[0].label, '低音7');
  assert.equal(range[range.length - 1].label, '高音4');
  assert.deepEqual(reversed, range);
  assert.deepEqual(
    range.slice(0, 4).map((note) => note.label),
    ['低音7', '1', '2', '3']
  );
});

test('适配结果固定为六孔/十二孔 × C/F/G 六格，全部有指法即通过', () => {
  const notes = buildRangeNotes('low-7', 'high-4');
  const cells = evaluateRangeFit(notes, allowAll);

  assert.equal(cells.length, 6);
  assert.deepEqual(
    cells.map((cell) => [cell.instrumentLabel, cell.keyLabel]),
    [
      ['六孔', '1=C'],
      ['六孔', '1=F'],
      ['六孔', '1=G'],
      ['十二孔', '1=C'],
      ['十二孔', '1=F'],
      ['十二孔', '1=G'],
    ]
  );
  assert.ok(cells.every((cell) => cell.fits && cell.missing.length === 0));
});

test('缺指法的音会列出来，并让该格失败', () => {
  const notes = [
    { value: '6', hasHighDot: false, hasLowDot: true, label: '低音6' },
    { value: '4', hasHighDot: true, hasLowDot: false, label: '高音4' },
  ];
  const checker: FingeringChecker = (key, value, hasHighDot, hasLowDot, instrument) => {
    if (value === '6' && hasLowDot) return instrument === '12-hole' && key === 'C';
    if (value === '4' && hasHighDot) return key === 'C';
    return true;
  };

  const cells = evaluateRangeFit(notes, checker);
  const sixHoleC = cells.find(
    (cell) => cell.instrumentType === '6-hole' && cell.keySignature === 'C'
  );
  const twelveHoleC = cells.find(
    (cell) => cell.instrumentType === '12-hole' && cell.keySignature === 'C'
  );
  const sixHoleF = cells.find(
    (cell) => cell.instrumentType === '6-hole' && cell.keySignature === 'F'
  );

  assert.equal(sixHoleC?.fits, false);
  assert.deepEqual(sixHoleC?.missing, ['低音6']);
  assert.equal(twelveHoleC?.fits, true);
  assert.deepEqual(twelveHoleC?.missing, []);
  assert.equal(sixHoleF?.fits, false);
  assert.deepEqual(sixHoleF?.missing, ['低音6', '高音4']);
});

test('音域摘要返回最低音与最高音，空集合返回空', () => {
  const notes = buildRangeNotes('low-6', 'high-1');
  const summary = getRangeSummary(notes);

  assert.equal(summary.lowest?.label, '低音6');
  assert.equal(summary.highest?.label, '高音1');
  assert.deepEqual(getRangeSummary([]), { lowest: null, highest: null });
});
