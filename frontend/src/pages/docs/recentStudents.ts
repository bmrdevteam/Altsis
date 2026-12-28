/**
 * 문서 화면의 「최근」 학생. 계정과 학교마다 브라우저에 기억한다.
 * 사람(uid)만 견주고 이름·학년은 지금 학기 명단에서 가져온다 — 학기가 바뀌면 옛 등록(rid)이 아니라 새 등록이 열린다.
 */
import { accountLocal } from "utils/accountStorage";
import { StudentOption } from "./studentSearchOptions";

const MAX_RECENT = 5;
const recentKey = (schoolId: string) => `docsStudentPickerRecent_${schoolId}`;

export const readRecentUids = (schoolId: string): string[] => {
  try {
    const raw = JSON.parse(accountLocal.getItem(recentKey(schoolId)) || "[]");
    if (!Array.isArray(raw)) return [];
    return raw
      .map((item) => item?.uid)
      .filter((uid): uid is string => typeof uid === "string" && !!uid);
  } catch {
    // 저장소가 막혔거나 값이 깨졌으면 최근 없이 시작한다.
    return [];
  }
};

const writeRecentUids = (schoolId: string, uids: string[]) => {
  // 저장소가 막힌 브라우저에서는 이번 화면에서만 기억한다.
  accountLocal.setItem(recentKey(schoolId), JSON.stringify(uids.map((uid) => ({ uid }))));
};

export const addRecentUid = (schoolId: string, uids: string[], uid: string): string[] => {
  const next = [uid, ...uids.filter((other) => other !== uid)].slice(0, MAX_RECENT);
  writeRecentUids(schoolId, next);
  return next;
};

export const clearRecentUids = (schoolId: string): string[] => {
  writeRecentUids(schoolId, []);
  return [];
};

/** 최근 학생 가운데 지금 명단에 있는 사람만, 최근 순으로 */
export const recentOptions = (options: StudentOption[], uids: string[]): StudentOption[] => {
  const byUid = new Map(options.map((option) => [option.uid, option]));
  return uids.flatMap((uid) => byUid.get(uid) ?? []);
};
