'use client';

import { useScoreStore } from '../hooks/useScoreStore';
import {
  FINGERING_SYSTEM_OPTIONS,
  KEY_SIGNATURE_OPTIONS,
  TIME_SIGNATURE_OPTIONS,
  getInstrumentLabel,
} from '../lib/constants';
import { MobileSheet } from './MobileSheet';
import { TempoInput } from '../core/TempoInput';
import { useEditorLocale, useEditorT } from '../i18n/editor-locale';
import { getEffectiveFingeringKey } from '@/lib/editor/tonality';
import { getAvailableKeySignatures } from '../lib/fingeringMap';
import type { FingeringSystem, KeySignature, TimeSignature } from '@/lib/editor/types';

interface ScoreSettingsSheetProps {
  open: boolean;
  onClose: () => void;
}

const INPUT_CLASS =
  'h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-base text-slate-900 outline-none transition-shadow focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-semibold text-slate-600">{label}</span>
      {children}
    </label>
  );
}

export function ScoreSettingsSheet({ open, onClose }: ScoreSettingsSheetProps) {
  const document = useScoreStore((state) => state.document);
  const updateTitle = useScoreStore((state) => state.updateTitle);
  const updateScoreInfo = useScoreStore((state) => state.updateScoreInfo);
  const updateSettings = useScoreStore((state) => state.updateSettings);
  const locale = useEditorLocale();
  const t = useEditorT();
  const availableFingeringValues = getAvailableKeySignatures(document.settings.instrumentType);
  const availableFingeringOptions = FINGERING_SYSTEM_OPTIONS.filter((option) =>
    availableFingeringValues.includes(option.value)
  );
  const effectiveFingeringKey = getEffectiveFingeringKey(document.settings);
  const selectedFingeringKey = availableFingeringValues.includes(effectiveFingeringKey)
    ? effectiveFingeringKey
    : 'C';

  const instrumentLabel =
    locale === 'en'
      ? document.settings.instrumentType === '6-hole'
        ? '6-hole ocarina'
        : '12-hole ocarina'
      : getInstrumentLabel(document.settings.instrumentType);

  return (
    <MobileSheet open={open} onClose={onClose} title={t('乐谱设置', 'Score settings')} description={instrumentLabel}>
      <div className="space-y-5 p-4">
        <Field label={t('乐谱标题', 'Score title')}>
          <input className={INPUT_CLASS} value={document.title} onChange={(event) => updateTitle(event.target.value)} />
        </Field>

        <div className="grid grid-cols-3 gap-2">
          <Field label={t('谱面调号', 'Key')}>
            <select
              className={INPUT_CLASS}
              value={document.settings.keySignature}
              onChange={(event) => updateSettings({ keySignature: event.target.value as KeySignature })}
            >
              {KEY_SIGNATURE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </Field>
          <Field label={t('指法', 'Fingering')}>
            <select
              className={INPUT_CLASS}
              value={selectedFingeringKey}
              onChange={(event) => updateSettings({ fingeringKey: event.target.value as FingeringSystem })}
            >
              {availableFingeringOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {t(option.label, `${option.value} fingering`)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('拍号', 'Time')}>
            <select
              className={INPUT_CLASS}
              value={document.settings.timeSignature}
              onChange={(event) => updateSettings({ timeSignature: event.target.value as TimeSignature })}
            >
              {TIME_SIGNATURE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </Field>
        </div>
        {(document.keyChanges?.length ?? 0) > 0 && (
          <p className="rounded-lg bg-sky-50 px-3 py-2 text-[11px] leading-5 text-sky-800">
            {t(
              `谱面有 ${document.keyChanges?.length} 个调性提示。要修改它们，请点谱面的圈号或谱脚的提示文字。`,
              `This score has ${document.keyChanges?.length} tonality hint(s). Click a circled number or footnote line to edit it.`
            )}
          </p>
        )}

        <div className="grid grid-cols-[1fr_auto] items-end gap-3">
          <Field label={t('速度', 'Tempo')}>
            <TempoInput
              min={40}
              max={300}
              className={INPUT_CLASS}
              value={document.settings.tempo}
              onValueChange={(tempo) => updateSettings({ tempo })}
            />
          </Field>
          <label className="flex h-11 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={document.settings.showTempo !== false}
              onChange={(event) => updateSettings({ showTempo: event.target.checked })}
              className="h-5 w-5 accent-indigo-600"
            />
            {t('显示', 'Show')}
          </label>
        </div>

        <div className="grid gap-4 border-t border-slate-200 pt-5 sm:grid-cols-2">
          <Field label={t('制谱', 'Transcribed by')}>
            <input className={INPUT_CLASS} value={document.producer} onChange={(event) => updateScoreInfo({ producer: event.target.value })} />
          </Field>
          <Field label={t('作词', 'Lyrics by')}>
            <input className={INPUT_CLASS} value={document.lyricist || ''} onChange={(event) => updateScoreInfo({ lyricist: event.target.value })} />
          </Field>
          <Field label={t('作曲', 'Music by')}>
            <input className={INPUT_CLASS} value={document.composer || ''} onChange={(event) => updateScoreInfo({ composer: event.target.value })} />
          </Field>
          <Field label={t('其他信息', 'Notes')}>
            <input className={INPUT_CLASS} value={document.additionalInfo || ''} onChange={(event) => updateScoreInfo({ additionalInfo: event.target.value })} />
          </Field>
        </div>
      </div>
    </MobileSheet>
  );
}
