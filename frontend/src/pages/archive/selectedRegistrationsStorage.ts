/**
 * 기록 화면에서 선택한 학생을 학기 단위로 유지 (항목 pid 이동·리마운트에도 복원)
 */

const STORAGE_PREFIX = "archive.selectedRegistrations";

function storageKey(seasonId: string) {
  return `${STORAGE_PREFIX}.${seasonId}`;
}

export function loadSelectedRegistrationIds(seasonId: string): string[] {
  if (!seasonId) return [];
  try {
    const raw = sessionStorage.getItem(storageKey(seasonId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(String).filter(Boolean);
  } catch {
    return [];
  }
}

export function saveSelectedRegistrationIds(
  seasonId: string,
  ids: string[]
): void {
  if (!seasonId) return;
  try {
    sessionStorage.setItem(
      storageKey(seasonId),
      JSON.stringify(ids.map(String))
    );
  } catch {
    /* ignore quota / private mode */
  }
}

/**
 * 주소의 ?students=등록id,… (Alter가 학생 기록을 저장한 뒤 주는 링크, #1484).
 * 기록 화면은 「학생 선택」에서 고른 학생만 표에 보여, 저장은 됐는데 화면이 「전체 0」으로 보였다.
 * 링크로 열면 그 학생들을 지금 선택에 더한다(지우지 않는다). 형식이 맞는 id만 받는다.
 */
export function linkedRegistrationIds(search: string): string[] {
  const raw = new URLSearchParams(search || "").get("students") || "";
  return raw
    .split(",")
    .map((id) => id.trim())
    .filter((id) => /^[a-f0-9]{24}$/i.test(id))
    .slice(0, 40);
}
