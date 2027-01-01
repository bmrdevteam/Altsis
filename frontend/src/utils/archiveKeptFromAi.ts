/**
 * 학교가 「AI에 보내기」를 끈 기록 항목을 화면이 Alter에 넘기지 않게 한다.
 * 같은 판정의 서버 쪽은 backend/src/utils/archiveKeptFromAi.js다(화면이 보낸 것을 서버가 한 번 더 본다).
 */
type TItem = { label: string; keepFromAi?: boolean };

/** 막아 둔 기록 항목의 이름들. 값이 없는 예전 항목은 보낸다. */
export const keptFromAiLabels = (formArchive?: TItem[] | null): string[] =>
  (Array.isArray(formArchive) ? formArchive : []).filter((item) => item?.keepFromAi === true).map((item) => item.label);

/** 데이터 연결 경로("학교//archive//항목//칸")가 가리키는 기록 항목. 기록이 아니면 빈 문자열. */
export const archiveLabelOf = (location: unknown): string => {
  const parts = typeof location === "string" ? location.split("//") : [];
  return parts[1] === "archive" ? parts[2] || "" : "";
};

/** 양식 어디에든(칸, 표 반복, 차트) 막아 둔 항목이 연결돼 있는지. */
export const showsKeptRecords = (form: unknown, keptLabels: string[]): boolean => {
  if (keptLabels.length === 0) return false;
  if (typeof form === "string") return keptLabels.includes(archiveLabelOf(form));
  if (!form || typeof form !== "object") return false;
  return Object.values(form).some((value) => showsKeptRecords(value, keptLabels));
};

const SKIPPED_NOTE = "(학교가 AI에 보내지 않기로 한 기록 항목이 있어 이 부분은 읽지 않았습니다. 화면에서 직접 확인해야 합니다.)";

/** 화면 글자를 읽을 때(alterScreenText.ts) 이 요소를 빼고, Alter에는 뺐다는 말만 남긴다. */
export const skipForAlter = (kept: boolean): { "data-alter-skip"?: string } => (kept ? { "data-alter-skip": SKIPPED_NOTE } : {});
