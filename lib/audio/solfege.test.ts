import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SOLFEGE_PROFILES,
  getSolfegeSyllable,
  type SolfegeSyllable,
} from './solfege.ts';
import {
  VOICE_MODE_STORAGE_KEY,
  readVoiceModePreference,
  writeVoiceModePreference,
} from './voice-mode-preference.ts';

test('数字音级映射到唱名，升降音映射到对应本位唱名', () => {
  const expected: Array<[string, SolfegeSyllable]> = [
    ['1', 'do'],
    ['2', 're'],
    ['3', 'mi'],
    ['4', 'fa'],
    ['5', 'sol'],
    ['6', 'la'],
    ['7', 'si'],
    ['b7', 'si'],
    ['#6', 'la'],
  ];

  for (const [value, syllable] of expected) {
    assert.equal(getSolfegeSyllable(value), syllable, `${value} 的唱名不对`);
  }

  assert.equal(getSolfegeSyllable('unknown'), 'do');
});

test('七个唱名都有元音共振峰和辅音定义', () => {
  const syllables: SolfegeSyllable[] = ['do', 're', 'mi', 'fa', 'sol', 'la', 'si'];

  assert.deepEqual(Object.keys(SOLFEGE_PROFILES).sort(), [...syllables].sort());

  for (const syllable of syllables) {
    const profile = SOLFEGE_PROFILES[syllable];

    assert.ok(profile.vowel.f1 > 0 && profile.vowel.f1 < profile.vowel.f2);
    assert.ok(profile.vowel.f2 < profile.vowel.f3);
    assert.ok(profile.consonant, `${syllable} 缺少辅音定义`);
    assert.ok(profile.consonant.gain > 0);
    assert.ok(profile.consonant.duration > 0);
  }
});

test('服务端/无 window 环境下唱名偏好默认 tone，写入不抛错', () => {
  assert.equal(VOICE_MODE_STORAGE_KEY, 'ocarinana.playback.voiceMode');
  assert.equal(readVoiceModePreference(), 'tone');
  assert.doesNotThrow(() => writeVoiceModePreference('solfege'));
});
