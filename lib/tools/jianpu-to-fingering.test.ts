import assert from 'node:assert/strict';
import test from 'node:test';
import {
  JIANPU_MAX_NOTES,
  parseJianpuInput,
} from './jianpu-to-fingering.ts';

test('忽略调号、拍号、速度、小节线和增时线，只保留音高', () => {
  const parsed = parseJianpuInput('1=C 4/4 ♩=120 1 2 3 | 5 - 6 0 7');

  assert.deepEqual(
    parsed.notes.map((note) => note.value),
    ['1', '2', '3', '5', '6', '7']
  );
  assert.equal(parsed.restCount, 1);
  assert.deepEqual(parsed.invalidTokens, []);
});

test('支持高音点、低音点以及本应用支持的升降音', () => {
  const parsed = parseJianpuInput("1' 2, #6 b7");

  assert.deepEqual(
    parsed.notes.map((note) => ({
      value: note.value,
      register: note.register,
      degree: note.degree,
      label: note.label,
    })),
    [
      { value: '1', register: 'high', degree: '1', label: '高音1' },
      { value: '2', register: 'low', degree: '2', label: '低音2' },
      { value: '#6', register: 'basic', degree: '♯6', label: '♯6' },
      { value: 'b7', register: 'basic', degree: '♭7', label: '♭7' },
    ]
  );
});

test('连续数字和中文分隔符都能解析', () => {
  const parsed = parseJianpuInput('123 0 321，55');

  assert.deepEqual(
    parsed.notes.map((note) => note.value),
    ['1', '2', '3', '3', '2', '1', '5', '5']
  );
  assert.equal(parsed.restCount, 1);
});

test('无法识别的片段会单独列出，但不会影响其它音符', () => {
  const parsed = parseJianpuInput("1 8 C5 1'");

  assert.deepEqual(
    parsed.notes.map((note) => [note.value, note.register]),
    [
      ['1', 'basic'],
      ['1', 'high'],
    ]
  );
  assert.deepEqual(parsed.invalidTokens, ['8', 'c5']);
});

test('叠高/低音点仍算无效片段，其它升降音已支持', () => {
  const parsed = parseJianpuInput("1'' 2,, #5 b3 1',");

  assert.deepEqual(
    parsed.notes.map((note) => [note.value, note.degree]),
    [['#5', '♯5'], ['b3', '♭3']]
  );
  assert.deepEqual(parsed.invalidTokens, ["1''", '2,,', "1',"]);
});

test('支持组合高低音点并保留音符数量上限', () => {
  const marks = parseJianpuInput('1\u0307 6\u0323 5\u0307');

  assert.deepEqual(
    marks.notes.map((note) => [note.value, note.register]),
    [
      ['1', 'high'],
      ['6', 'low'],
      ['5', 'high'],
    ]
  );

  const parsed = parseJianpuInput(Array.from({ length: JIANPU_MAX_NOTES + 5 }, () => '1').join(' '));

  assert.equal(parsed.notes.length, JIANPU_MAX_NOTES);
  assert.equal(parsed.truncated, true);
});
