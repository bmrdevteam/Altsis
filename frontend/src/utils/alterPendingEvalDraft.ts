/**
 * 평가 화면 밖에서 만든 Alter 평가 초안을 그 수업 평가 표로 가져간다.
 * Alter 패널이 초안을 맡겨 두고 수업 평가 화면으로 옮기면, 평가 화면이 목록을 불러온 뒤 한 번 꺼내 채운다.
 * 저장은 하지 않는다. 채운 행은 수정됨으로 표시되고 교사가 확인 후 행별로 저장한다.
 */

const KEY = "alter:pendingEvalDraft";
const MAX_AGE_MS = 10 * 60 * 1000;

export type TPendingEvalDraft = {
  syllabusId: string;
  classTitle?: string;
  csv: string;
  fillEmptyOnly: boolean;
  at: number;
};

export const stashEvalDraft = (draft: Omit<TPendingEvalDraft, "at">) => {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...draft, at: Date.now() }));
    return true;
  } catch {
    return false;
  }
};

/** 이 수업 것이고 10분 안에 맡긴 초안만 꺼낸다. 꺼내면 지운다. */
export const takeEvalDraft = (
  syllabusId: string,
  now = Date.now()
): TPendingEvalDraft | null => {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const draft = JSON.parse(raw) as TPendingEvalDraft;
    if (!draft || String(draft.syllabusId) !== String(syllabusId)) return null;
    sessionStorage.removeItem(KEY);
    if (!draft.csv || now - Number(draft.at || 0) > MAX_AGE_MS) return null;
    return draft;
  } catch {
    return null;
  }
};

export const evalDraftPath = (syllabusId: string) =>
  `/courses/mentoring/${encodeURIComponent(syllabusId)}#${encodeURIComponent("평가")}`;
