import { FLOWERS, GARDEN_CONFIG } from './config.js';

const STORAGE_KEY = 'ascii_garden_state_v1';

export function getLocalDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseLocalDateKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

export function loadGardenState() {
  const today = getLocalDateKey();
  const defaultState = {
    firstVisitDate: GARDEN_CONFIG.startDate || today,
    bloomed: {},
    dew: 0,
    previewExtraDays: 0,
    previewUnlockAll: false,
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      saveGardenState(defaultState);
      return defaultState;
    }
    const parsed = JSON.parse(raw);
    const merged = {
      ...defaultState,
      ...parsed,
      bloomed: parsed.bloomed && typeof parsed.bloomed === 'object' ? parsed.bloomed : {},
    };
    if (GARDEN_CONFIG.startDate) {
      merged.firstVisitDate = GARDEN_CONFIG.startDate;
    }
    return merged;
  } catch {
    return defaultState;
  }
}

export function saveGardenState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in private mode
  }
}

export function resetGardenState() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
  return loadGardenState();
}

export function getCurrentDayNumber(state) {
  const start = parseLocalDateKey(state.firstVisitDate || getLocalDateKey());
  const now = parseLocalDateKey(getLocalDateKey());
  const diffDays = Math.round((now.getTime() - start.getTime()) / 86400000);
  const baseDay = Math.max(1, diffDays + 1) + (state.previewExtraDays || 0);
  return Math.min(FLOWERS.length, baseDay);
}

export function isFlowerAvailable(flower, state) {
  if (state.previewUnlockAll) return true;
  return flower.day <= getCurrentDayNumber(state);
}

export function isFlowerBloomed(flowerId, state) {
  return Boolean(state.bloomed[flowerId]);
}

export function getBloomedFlowers(state) {
  return FLOWERS.filter((f) => isFlowerBloomed(f.id, state));
}

export function getNextAvailableUnbloomed(state) {
  return FLOWERS.find((f) => isFlowerAvailable(f, state) && !isFlowerBloomed(f.id, state)) || null;
}

export function getNextLockedFlower(state) {
  const curDay = getCurrentDayNumber(state);
  if (state.previewUnlockAll) return null;
  return FLOWERS.find((f) => f.day > curDay) || null;
}

export function formatCountdownToMidnight() {
  const now = new Date();
  const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  const ms = Math.max(0, nextMidnight.getTime() - now.getTime());
  const totalMin = Math.floor(ms / 60000);
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  return `${hours}ч ${String(mins).padStart(2, '0')}м`;
}
