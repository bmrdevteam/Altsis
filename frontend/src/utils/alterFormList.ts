import { TAlterChatSnapshot } from "utils/alterChatSnapshot";

type TFormRow = { title?: string; type?: string; archived?: boolean };

const TYPES: Array<[string, string]> = [
  ["timetable", "시간표"],
  ["syllabus", "강의계획서"],
  ["print", "출력"],
];

const typeLabel = (type?: string) => TYPES.find(([t]) => t === type)?.[1] || "기타";

/**
 * 양식 목록 화면의 Alter 데이터. 종류는 저장된 값으로 센다.
 * 2026-12-14 #1025: 목록 화면이 종류를 보내지 않아 제목으로 짐작해 「종류별 개수」가 틀렸다(실제 시간표 5 · 강의계획서 6 · 출력 4).
 */
export const buildFormListSnapshot = (
  list: TFormRow[],
  tab: string
): TAlterChatSnapshot => {
  const active = list.filter((f) => !f.archived);
  const counts = TYPES.map(([t, label]) => `${label} ${active.filter((f) => f.type === t).length}`);
  const archived = list.length - active.length;
  return {
    summary:
      `관리자 양식 목록(지금 탭: ${tab}). 종류별 개수(보관 제외): ${counts.join(" · ")} · 보관됨 ${archived}. ` +
      "종류는 각 항목의 「종류」 값입니다. 제목으로 종류를 짐작하지 마세요.",
    items: list.map((f) => ({
      title: String(f.title || "(제목 없음)"),
      fields: { 종류: typeLabel(f.type), ...(f.archived ? { 상태: "보관됨" } : {}) },
    })),
    totalCount: list.length,
  };
};
