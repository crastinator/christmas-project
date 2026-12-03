type MenuPreference = 'sound' | 'vibration';
type StorageKey = MenuPreference | 'volume';
const DEFAULT_VOLUME = 25;

function readValue(name: StorageKey): string | null {
  try {
    return localStorage.getItem(`kaledos.menu.${name}`);
  } catch {
    return null;
  }
}

function writeValue(name: StorageKey, value: string): void {
  try {
    localStorage.setItem(`kaledos.menu.${name}`, value);
  } catch {
    // The preference still works for the current page when storage is disabled.
  }
}

export function readMenuPreference(name: MenuPreference, fallback: boolean): boolean {
  const value = readValue(name);
  return value === 'on' ? true : value === 'off' ? false : fallback;
}

export function writeMenuPreference(name: MenuPreference, enabled: boolean): void {
  writeValue(name, enabled ? 'on' : 'off');
}

export function readMenuVolume(): number {
  const saved = readValue('volume');
  if (saved !== null && /^\d{1,3}$/.test(saved) && Number(saved) <= 100) return Number(saved);
  // Preserve the mute choice from public preview builds that used a checkbox.
  return readMenuPreference('sound', true) ? DEFAULT_VOLUME : 0;
}

export function writeMenuVolume(percent: number): void {
  writeValue('volume', String(percent));
}
