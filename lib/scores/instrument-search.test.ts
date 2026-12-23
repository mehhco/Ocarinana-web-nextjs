import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildInstrumentSearchMetadata,
  getInstrumentSearchFilter,
  INSTRUMENT_SEARCH_RULE_VERSION,
} from './instrument-search.ts';

test('孔数过滤同时匹配原生分类与当前规则版本下的转换目标', () => {
  const filter = getInstrumentSearchFilter('6-hole');

  assert.match(filter, /document->settings->>instrumentType\.eq\.6-hole/);
  assert.match(
    filter,
    new RegExp(
      `instrument_search_rule_version\\.eq\\.${INSTRUMENT_SEARCH_RULE_VERSION}`
    )
  );
  assert.match(filter, /converted_instrument_types\.cs\.\{6-hole\}/);
  assert.equal(filter.includes('12-hole'), false);
});

test('十二孔的过滤保留旧数据以 empty instrumentType 默认十二孔的行', () => {
  const filter = getInstrumentSearchFilter('12-hole');

  assert.match(filter, /instrumentType\.eq\.12-hole/);
  assert.match(filter, /instrumentType\.is\.null/);
  assert.match(filter, /converted_instrument_types\.cs\.\{12-hole\}/);
});

test('空文档没有可转换目标，但仍写入当前规则版本', () => {
  assert.deepEqual(buildInstrumentSearchMetadata(null), {
    converted_instrument_types: [],
    instrument_search_rule_version: INSTRUMENT_SEARCH_RULE_VERSION,
  });
});
