import { FINGERING_MAP } from '@/components/editor/lib/fingeringMap';
import { KEY_SIGNATURE_RANGES, getInstrumentLabel } from '@/components/editor/lib/constants';
import { FINGERING_SYSTEMS } from '@/lib/editor/types.ts';
import type { FingeringSystem, InstrumentType } from '@/lib/editor/types';
import {
  buildFingeringChart,
  type FingeringNote,
} from './fingering-chart';

export const OCARINA_FINGERING_PATH = '/tools/ocarina-fingering';

export interface OcarinaFingeringChart {
  /** 页面锚点，例如 fingering-12-hole-c */
  anchor: string;
  instrument: InstrumentType;
  instrumentLabel: string;
  keySignature: FingeringSystem;
  notes: FingeringNote[];
  /** 该调在编辑器里可用的最低音 */
  lowest: FingeringNote | null;
  /** 该调在编辑器里可用的最高音 */
  highest: FingeringNote | null;
}

const INSTRUMENT_ORDER: InstrumentType[] = ['12-hole', '6-hole'];
const KEY_ORDER: FingeringSystem[] = [...FINGERING_SYSTEMS];

export function getOcarinaFingeringCharts(): OcarinaFingeringChart[] {
  return INSTRUMENT_ORDER.flatMap((instrument) =>
    KEY_ORDER.flatMap((keySignature) => {
      const map = FINGERING_MAP[instrument][keySignature];
      const ranges = KEY_SIGNATURE_RANGES[instrument][keySignature];
      if (!map || !ranges) return [];
      const notes = buildFingeringChart({
        instrumentLabel: getInstrumentLabel(instrument),
        keySignature,
        map,
        ranges,
      });

      return [{
        anchor: `fingering-${instrument}-${keySignature.toLowerCase()}`,
        instrument,
        instrumentLabel: getInstrumentLabel(instrument),
        keySignature,
        notes,
        lowest: notes[0] ?? null,
        highest: notes[notes.length - 1] ?? null,
      }];
    })
  );
}

export function getTotalFingeringCount(charts: OcarinaFingeringChart[]): number {
  return charts.reduce((total, chart) => total + chart.notes.length, 0);
}
