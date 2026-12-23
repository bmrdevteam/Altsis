/**
 * 사이드바 목표에 표시할 항목 id 목록 (학교·사용자별 localStorage)
 */

export type TGoalSidebarChip = {
  id: string;
  label: string;
  value: string;
  current?: number;
  total?: number;
  /** 남은 목표 수 (total - current) */
  remaining?: number;
  kind?: "enrolled" | "created" | "mentoring" | "archive" | "board" | "other";
  href: string;
};

const EVENT = "altsis:goals-sidebar-prefs";

export function goalSidebarPrefsKey(schoolId: string, userId: string) {
  return `goals.sidebarSelected:${schoolId}:${userId}`;
}

/**
 * 끈 항목을 저장한다(#2633). 예전에는 켠 항목 목록을 저장해, 나중에 생긴 활동은 목록에 없어 꺼진 것으로 보였다.
 * 예전 목록(켠 항목)이 있으면 지금 항목 가운데 빠진 것을 끈 것으로 한 번 옮긴다.
 */
export function goalSidebarHiddenKey(schoolId: string, userId: string) {
  return `goals.sidebarHidden:${schoolId}:${userId}`;
}

const readList = (key: string): string[] | null => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : null;
  } catch {
    return null;
  }
};

export function readHiddenGoalItemIds(schoolId: string, userId: string, allIds: string[]): string[] {
  const hidden = readList(goalSidebarHiddenKey(schoolId, userId));
  if (hidden) return hidden;
  const legacy = readList(goalSidebarPrefsKey(schoolId, userId));
  if (!legacy) return [];
  const moved = allIds.filter((id) => !legacy.includes(id));
  localStorage.setItem(goalSidebarHiddenKey(schoolId, userId), JSON.stringify(moved));
  localStorage.removeItem(goalSidebarPrefsKey(schoolId, userId));
  return moved;
}

export function visibleGoalItemIds(allIds: string[], hidden: string[]): string[] {
  const off = new Set(hidden);
  return allIds.filter((id) => !off.has(id));
}

/** 켠 항목(selected)으로 새 끈 목록: 지금 보이지 않는 항목(다른 학기 등)의 끈 표시는 남긴다 */
export function nextHiddenGoalItemIds(oldHidden: string[], allIds: string[], selected: string[]): string[] {
  const here = new Set(allIds);
  return [...oldHidden.filter((id) => !here.has(id)), ...allIds.filter((id) => !selected.includes(id))];
}

export function writeHiddenGoalItemIds(schoolId: string, userId: string, hidden: string[]) {
  localStorage.setItem(goalSidebarHiddenKey(schoolId, userId), JSON.stringify(hidden));
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { schoolId, userId } }));
}

export function subscribeGoalSidebarPrefs(handler: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key && (e.key.startsWith("goals.sidebarSelected:") || e.key.startsWith("goals.sidebarHidden:"))) handler();
  };
  const onCustom = () => handler();
  window.addEventListener("storage", onStorage);
  window.addEventListener(EVENT, onCustom);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(EVENT, onCustom);
  };
}
