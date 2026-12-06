import type { SavedWalkRecord } from '../types/tour';

const STORAGE_KEY = 'field-atlas.city-walk.saved.v1';

export function loadSavedWalks(): SavedWalkRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedWalkRecord =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.title === 'string' &&
        typeof item.anchorName === 'string' &&
        typeof item.anchorLocation?.lat === 'number' &&
        typeof item.anchorLocation?.lng === 'number' &&
        Array.isArray(item.stopRefs)
    );
  } catch {
    return [];
  }
}

export function persistSavedWalks(walks: SavedWalkRecord[]): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(walks.slice(0, 20)));
    return true;
  } catch {
    return false;
  }
}
