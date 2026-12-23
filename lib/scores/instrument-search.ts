import type { InstrumentType, ScoreDocument } from '@/lib/editor/types';
import { hasFingering } from '../../components/editor/lib/fingeringMap.ts';
import { getConvertedInstrumentTypes } from './score-variants.ts';

/**
 * Bump this whenever the conversion eligibility rules or fingering maps change.
 * Search ignores converted targets whose recorded rule version is older.
 */
export const INSTRUMENT_SEARCH_RULE_VERSION = 1;

export interface InstrumentSearchMetadata {
  converted_instrument_types: InstrumentType[];
  instrument_search_rule_version: number;
}

export function buildInstrumentSearchMetadata(
  document: unknown
): InstrumentSearchMetadata {
  const scoreDocument =
    document && typeof document === 'object'
      ? (document as Partial<ScoreDocument>)
      : null;

  return {
    converted_instrument_types: getConvertedInstrumentTypes(scoreDocument, hasFingering),
    instrument_search_rule_version: INSTRUMENT_SEARCH_RULE_VERSION,
  };
}

/**
 * Supabase/PostgREST OR expression: the score is native to this instrument, or
 * it has a converted version accepted under the current rule version.
 */
export function getInstrumentSearchFilter(instrumentType: InstrumentType): string {
  const nativeConditions =
    instrumentType === '12-hole'
      ? [
          'document->settings->>instrumentType.eq.12-hole',
          'document->settings->>instrumentType.is.null',
        ]
      : [`document->settings->>instrumentType.eq.${instrumentType}`];

  return [
    ...nativeConditions,
    `and(instrument_search_rule_version.eq.${INSTRUMENT_SEARCH_RULE_VERSION},converted_instrument_types.cs.{${instrumentType}})`,
  ].join(',');
}
