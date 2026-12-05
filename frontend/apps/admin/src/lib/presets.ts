const KEY = 'velvet.admin.creatorPresets';

export interface FilterPreset {
  id: string;
  name: string;
  query: string;
  createdAt: number;
}

export function readPresets(): FilterPreset[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? (parsed as FilterPreset[]).filter((p) => p && typeof p.name === 'string') : [];
  } catch {
    return [];
  }
}

export function writePresets(presets: FilterPreset[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(presets.slice(0, 30)));
  } catch {
  }
}
