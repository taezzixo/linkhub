import type { ZoneId } from '../types';

const SAVED_KEY = 'linkhub:saved:v1';
const ZONE_KEY = 'linkhub:last-zone:v1';

export function loadSavedIds(): string[] {
  try {
    const raw = window.localStorage.getItem(SAVED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function persistSavedIds(ids: string[]): void {
  try {
    const unique = Array.from(new Set(ids));
    window.localStorage.setItem(SAVED_KEY, JSON.stringify(unique));
  } catch {
    // 프라이빗 모드 등 저장 불가 환경 무시
  }
}

export function loadLastZone(): ZoneId {
  try {
    const raw = window.localStorage.getItem(ZONE_KEY);
    return raw === 'builder' ? 'builder' : 'life';
  } catch {
    return 'life';
  }
}

export function persistLastZone(zone: ZoneId): void {
  try {
    window.localStorage.setItem(ZONE_KEY, zone);
  } catch {
    // 무시
  }
}

export function encodeKitParam(ids: string[]): string {
  return Array.from(new Set(ids))
    .filter((id) => /^[a-z0-9-]+$/i.test(id))
    .slice(0, 60)
    .join(',');
}

export function decodeKitParam(raw: string | null): string[] {
  if (!raw) return [];
  return Array.from(
    new Set(
      raw
        .split(',')
        .map((s) => s.trim())
        .filter((s) => /^[a-z0-9-]+$/i.test(s))
    )
  ).slice(0, 60);
}
