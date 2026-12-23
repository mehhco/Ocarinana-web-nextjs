import assert from 'node:assert/strict';
import test from 'node:test';
import {
  analyzeScoreInstruments,
  buildScoreProfile,
  buildScoreVariants,
  findMissingFingering,
  getActiveVariant,
  getConvertedInstrumentTypes,
  getIndexableScoreVariants,
  getNativeScoreSettings,
  getNoteLabel,
  getNoteSortKey,
  isNativeVariantSlug,
  resolveVariantTarget,
} from './score-variants.ts';
import type { NoteValue, ScoreDocument } from '@/lib/editor/types';
import type { FingeringChecker } from './score-variants.ts';
import { hasFingering } from '../../components/editor/lib/fingeringMap.ts';

function makeDocument(): Partial<ScoreDocument> {
  return {
    version: 'v2',
    scoreId: 'score-1',
    title: '测试曲',
    producer: '测试',
    measures: [
      {
        id: 'm1',
        elements: [
          { id: 'n1', type: 'note', value: '1', duration: '1/4' },
          { id: 'n2', type: 'note', value: '6', duration: '1/4', hasLowDot: true, lyrics: '月' },
        ],
      },
      {
        id: 'm2',
        elements: [
          { id: 'n3', type: 'note', value: 'b7', duration: '1/8', hasAugmentationDot: true },
          { id: 'n4', type: 'rest', value: '0', duration: '1/4' },
        ],
      },
      {
        id: 'm3',
        elements: [
          { id: 'n5', type: 'note', value: '3', duration: '1/2', hasHighDot: true },
          { id: 'n6', type: 'note', value: '3', duration: '1/4', hasHighDot: true },
        ],
      },
    ],
    lyrics: [],
    sections: [],
    playbackOrder: [],
    settings: {
      instrumentType: '12-hole',
      keySignature: 'C',
      timeSignature: '4/4',
      tempo: 120,
      showTempo: true,
      skin: 'white',
      showLyrics: true,
      showFingering: true,
    },
  } as unknown as Partial<ScoreDocument>;
}

function makeNoteDocument(
  notes: Array<{ value: NoteValue; hasHighDot?: boolean; hasLowDot?: boolean; lyrics?: string }>,
  settings: Partial<ScoreDocument['settings']> = {}
): Partial<ScoreDocument> {
  const document = makeDocument();
  document.measures = [
    {
      id: 'm1',
      elements: notes.map((note, index) => ({
        id: `note-${index}`,
        type: 'note' as const,
        duration: '1/4' as const,
        ...note,
      })),
    },
  ];
  document.settings = {
    ...document.settings!,
    instrumentType: '12-hole',
    keySignature: 'C',
    ...settings,
  } as ScoreDocument['settings'];
  delete document.keyChanges;

  return document;
}

const allowAll: FingeringChecker = () => true;

test('未提供设置时回落到十二孔 C 调', () => {
  assert.deepEqual(getNativeScoreSettings(null), {
    instrumentType: '12-hole',
    keySignature: 'C',
  });
  assert.deepEqual(getNativeScoreSettings({ instrumentType: '6-hole', keySignature: 'G' }), {
    instrumentType: '6-hole',
    keySignature: 'G',
  });
  assert.equal(getNativeScoreSettings({ keySignature: 'D' }).keySignature, 'D');
  assert.equal(getNativeScoreSettings({ keySignature: 'D' }).fingeringKey, 'C');
});

test('版本 slug 解析出孔数与调号的组合', () => {
  assert.deepEqual(resolveVariantTarget('6-hole', { instrumentType: '12-hole', keySignature: 'F' }), {
    instrumentType: '6-hole',
    keySignature: 'F',
  });
  assert.deepEqual(resolveVariantTarget('1-g', { instrumentType: '6-hole', keySignature: 'C' }), {
    instrumentType: '6-hole',
    keySignature: 'G',
  });
  assert.equal(resolveVariantTarget('9-hole', { instrumentType: '6-hole', keySignature: 'C' }), null);
});

test('音符排序：低八度 < 中音区 < 高八度，降号低于本位', () => {
  assert.ok(getNoteSortKey('7', false, true) < getNoteSortKey('1'));
  assert.ok(getNoteSortKey('7') < getNoteSortKey('3', true));
  assert.ok(getNoteSortKey('b7') < getNoteSortKey('7'));
  assert.equal(getNoteLabel('3', true), '高音3');
  assert.equal(getNoteLabel('6', false, true), '低音6');
  assert.equal(getNoteLabel('b7'), '降7');
});

test('谱面分析统计小节、音符、音域与歌词', () => {
  const profile = buildScoreProfile(makeDocument());

  assert.equal(profile.measureCount, 3);
  assert.equal(profile.noteCount, 5);
  assert.equal(profile.distinctNotes.length, 4);
  assert.equal(profile.highest?.label, '高音3');
  assert.equal(profile.highest?.measureNumber, 3);
  assert.equal(profile.lowest?.label, '低音6');
  assert.equal(profile.lowest?.measureNumber, 1);
  assert.equal(profile.accidentalCount, 1);
  assert.equal(profile.dottedNoteCount, 1);
  assert.equal(profile.shortNoteCount, 1);
  assert.equal(profile.hasLyrics, true);
  assert.equal(profile.lyricNoteCount, 1);
});

test('指法覆盖检查能找出缺指法的音', () => {
  const profile = buildScoreProfile(makeDocument());
  const onlyHighMissing: FingeringChecker = (_key, _value, hasHighDot) => !hasHighDot;

  assert.deepEqual(
    findMissingFingering(profile, 'C', '6-hole', onlyHighMissing).map((note) => note.label),
    ['高音3']
  );
  assert.deepEqual(findMissingFingering(profile, 'C', '6-hole', allowAll), []);
});

test('按真实指法计算可转换的孔数，缺低音 6 的十二孔 C 调谱不转六孔', () => {
  const twelveHoleWithLowSix = makeNoteDocument([
    { value: '1' },
    { value: '6', hasLowDot: true },
  ]);
  assert.deepEqual(getConvertedInstrumentTypes(twelveHoleWithLowSix, hasFingering), []);

  const twelveHoleSimple = makeNoteDocument([{ value: '1' }, { value: '2' }]);
  assert.deepEqual(getConvertedInstrumentTypes(twelveHoleSimple, hasFingering), ['6-hole']);

  const sixHoleSimple = makeNoteDocument([{ value: '1' }, { value: '2' }], {
    instrumentType: '6-hole',
  });
  assert.deepEqual(getConvertedInstrumentTypes(sixHoleSimple, hasFingering), ['12-hole']);
});

test('没有音符、结构无效或转调锚点无法解析时不给转换资格', () => {
  assert.deepEqual(getConvertedInstrumentTypes(null, hasFingering), []);
  assert.deepEqual(getConvertedInstrumentTypes(makeNoteDocument([]), hasFingering), []);

  const invalidChange = makeNoteDocument([{ value: '1' }, { value: '2' }]);
  invalidChange.keyChanges = [
    {
      id: 'missing-anchor',
      anchor: { measureId: 'not-found', beforeElementId: 'note-1' },
      keySignature: 'F',
    },
  ];

  const coverage = analyzeScoreInstruments(invalidChange, hasFingering);
  assert.equal(coverage.supported['6-hole'], false);
  assert.equal(coverage.supported['12-hole'], false);
  assert.deepEqual(getConvertedInstrumentTypes(invalidChange, hasFingering), []);
});

test('转换资格逐音使用切换后的指法，而不是把开头指法套用全曲', () => {
  const falsePositive = makeNoteDocument([
    { value: '1' },
    { value: '4', hasHighDot: true },
  ]);
  falsePositive.keyChanges = [
    {
      id: 'to-f',
      anchor: { measureId: 'm1', beforeElementId: 'note-1' },
      keySignature: 'F',
    },
  ];
  // 六孔 C 有高音 4，但切换后的六孔 F 没有；旧判定只看开头 C 指，会误判可转。
  assert.deepEqual(getConvertedInstrumentTypes(falsePositive, hasFingering), []);

  const validAcrossChange = makeNoteDocument([
    { value: '1' },
    { value: '4', hasLowDot: true },
  ]);
  validAcrossChange.keyChanges = [
    {
      id: 'to-f',
      anchor: { measureId: 'm1', beforeElementId: 'note-1' },
      keySignature: 'F',
    },
  ];
  // 六孔 F 有低音 4；旧判定拿开头的六孔 C 指去查会漏掉这个可用版本。
  assert.deepEqual(getConvertedInstrumentTypes(validAcrossChange, hasFingering), ['6-hole']);
});

test('十二孔 C 调曲谱生成原生、六孔、F 调与 G 调四个版本', () => {
  const profile = buildScoreProfile(makeDocument());
  const variants = buildScoreVariants({
    scoreId: 'score-1',
    title: '测试曲',
    native: { instrumentType: '12-hole', keySignature: 'C' },
    document: makeDocument(),
    profile,
    timeSignature: '4/4',
    hasFingering: allowAll,
  });

  assert.deepEqual(
    variants.map((variant) => variant.key),
    ['native', '6-hole', '1-f', '1-g']
  );
  assert.equal(variants[0].href, '/scores/score-1');
  assert.equal(variants[1].href, '/scores/score-1/6-hole');
  assert.equal(variants[1].label, '六孔版');
  assert.equal(variants[2].label, 'F 调版');
  assert.match(variants[1].seoTitle, /六孔陶笛谱 1=C/);
  assert.match(variants[2].seoTitle, /十二孔陶笛谱 1=F/);
  assert.ok(variants.every((variant) => variant.keywords.length >= 5));
});

test('缺指法的版本标记为不支持，并从可收录列表排除', () => {
  const profile = buildScoreProfile(makeDocument());
  const noHigh: FingeringChecker = (_key, _value, hasHighDot) => !hasHighDot;
  const variants = buildScoreVariants({
    scoreId: 'score-2',
    title: '测试曲',
    native: { instrumentType: '6-hole', keySignature: 'C' },
    document: makeDocument(),
    profile,
    timeSignature: '4/4',
    hasFingering: noHigh,
  });

  assert.equal(variants[0].isNative, true);
  assert.equal(variants[0].supported, false);
  assert.deepEqual(
    variants.filter((variant) => !variant.supported).map((variant) => variant.key),
    ['native', '12-hole', '1-f', '1-g']
  );
  assert.deepEqual(getIndexableScoreVariants(variants), []);
});

test('与原生孔数/调号相同的 slug 会被识别出来并收敛到基础页', () => {
  const native = { instrumentType: '6-hole' as const, keySignature: 'C' as const };

  assert.equal(isNativeVariantSlug('6-hole', native), true);
  assert.equal(isNativeVariantSlug('1-c', native), true);
  assert.equal(isNativeVariantSlug('12-hole', native), false);
  assert.equal(isNativeVariantSlug('1-g', native), false);
  assert.equal(isNativeVariantSlug('9-hole', native), false);
});

test('按 key 取当前版本，未知 key 回落到原生版本', () => {
  const profile = buildScoreProfile(makeDocument());
  const variants = buildScoreVariants({
    scoreId: 'score-3',
    title: '测试曲',
    native: { instrumentType: '12-hole', keySignature: 'C' },
    document: makeDocument(),
    profile,
    timeSignature: '4/4',
    hasFingering: allowAll,
  });

  assert.equal(getActiveVariant(variants, '1-f').keySignature, 'F');
  assert.equal(getActiveVariant(variants, 'native').key, 'native');
  assert.equal(
    getActiveVariant(variants, '1-c').key,
    'native'
  );
});

test('原生指法独立于谱面调号，覆盖检查按指法而非调号', () => {
  const native = getNativeScoreSettings({
    instrumentType: '12-hole',
    keySignature: 'F',
    fingeringKey: 'C',
  });
  assert.equal(native.keySignature, 'F');
  assert.equal(native.fingeringKey, 'C');

  const variants = buildScoreVariants({
    scoreId: 'score-fingering',
    title: '指法测试',
    native,
    document: makeDocument(),
    profile: buildScoreProfile(makeDocument()),
    timeSignature: '4/4',
    hasFingering: (key) => key === 'C',
  });
  assert.equal(variants[0].keySignature, 'F');
  assert.equal(variants[0].fingeringKey, 'C');
  assert.equal(variants[0].supported, true);
});

test('分段调性/独立指法谱不生成会改变单一调号的版本', () => {
  const variants = buildScoreVariants({
    scoreId: 'score-mixed',
    title: '分段调性',
    native: { instrumentType: '12-hole', keySignature: 'F', fingeringKey: 'C' },
    document: makeDocument(),
    profile: buildScoreProfile(makeDocument()),
    timeSignature: '4/4',
    hasFingering: allowAll,
    allowKeyVariants: false,
  });

  assert.deepEqual(variants.map((variant) => variant.key), ['native', '6-hole']);
  assert.equal(variants[0].fingeringKey, 'C');
  assert.equal(variants[1].fingeringKey, 'C');
});
