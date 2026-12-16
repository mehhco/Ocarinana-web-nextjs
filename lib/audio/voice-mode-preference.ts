import type { PlaybackVoiceMode } from './solfege';

export const VOICE_MODE_STORAGE_KEY = 'ocarinana.playback.voiceMode';

export function readVoiceModePreference(): PlaybackVoiceMode {
  if (typeof window === 'undefined') return 'tone';

  try {
    return window.localStorage.getItem(VOICE_MODE_STORAGE_KEY) === 'solfege'
      ? 'solfege'
      : 'tone';
  } catch {
    return 'tone';
  }
}

export function writeVoiceModePreference(mode: PlaybackVoiceMode) {
  if (typeof window === 'undefined') return;

  try {
    window.localStorage.setItem(VOICE_MODE_STORAGE_KEY, mode);
  } catch {
    // 存储不可用时只影响“记住偏好”，不影响本次播放
  }
}
