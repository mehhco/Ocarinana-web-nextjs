export const METRONOME_STORAGE_KEY = 'ocarinana.playback.metronome';

export function readMetronomePreference(): boolean {
  if (typeof window === 'undefined') return false;

  try {
    return window.localStorage.getItem(METRONOME_STORAGE_KEY) === 'on';
  } catch {
    return false;
  }
}

export function writeMetronomePreference(enabled: boolean) {
  if (typeof window === 'undefined') return;

  try {
    window.localStorage.setItem(METRONOME_STORAGE_KEY, enabled ? 'on' : 'off');
  } catch {
    // 存储不可用时只影响“记住偏好”，不影响本次播放
  }
}
