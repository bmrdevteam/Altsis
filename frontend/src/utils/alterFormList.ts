import { TAlterChatSnapshot } from "utils/alterChatSnapshot";

type TFormRow = { title?: string; type?: string; archived?: boolean; userName?: string };

const TYPES: Array<[string, string]> = [
  ["timetable", "시간표"],
  ["syllabus", "강의계획서"],
  ["print", "출력"],
];

const typeLabel = (type?: string) => TYPES.find(([t]) => t === type)?.[1] || "기타";

const countByType = (rows: TFormRow[]) => {
  const parts = TYPES.map(([t, label]) => `${label} ${rows.filter((f) => f.type === t).length}`);
  const other = rows.filter((f) => !TYPES.some(([t]) => t === f.type)).length;
  return [...parts, ...(other ? [`기타 ${other}`] : [])].join(" · ");
};

/** 탭(전체·시간표·강의계획서·출력·보관됨)이 표에 보여 주는 양식. 화면 표의 거르기와 같다. */
const inTab = (f: TFormRow, tab: string) => {
  if (tab === "보관됨") return f.archived === true;
  if (f.archived) return false;
  const type = TYPES.find(([, label]) => label === tab)?.[0];
  return !type || f.type === type;
};

/**
 * 양식 목록 화면의 Alter 데이터. 종류는 저장된 값으로 센다.
 * 2026-12-14 #1025: 목록 화면이 종류를 보내지 않아 제목으로 짐작해 「종류별 개수」가 틀렸다(실제 시간표 5 · 강의계획서 6 · 출력 4).
 * 재검증: 보관 양식까지 섞고 작성자를 빼서 화면 표(15행·작성자)와 어긋났다. 항목은 지금 탭 표에 보이는 행만, 작성자와 함께 싣는다.
 */
export const buildFormListSnapshot = (
  list: TFormRow[],
  tab: string,
  shown: TFormRow[] = list
): TAlterChatSnapshot => {
  const active = list.filter((f) => !f.archived);
  const archived = list.filter((f) => f.archived);
  const rows = shown.filter((f) => inTab(f, tab));
  return {
    summary:
      // 관리자 양식은 응답을 받지 않는다(#1194 #1195). 요약은 400자에서 잘리므로 앞에 둔다.
      `관리자 양식 목록(응답을 받지 않는 시간표·강의계획서·출력 틀. 답을 받는 신청서·설문은 보드 활동이라 이 화면에서도 보드를 골라 활동으로 만듦). 지금 탭: ${tab}(표 ${rows.length}행). 종류별 개수(보관 제외): ${countByType(active)}. ` +
      `보관됨 ${archived.length}(${countByType(archived)}). ` +
      `항목은 지금 탭 표에 보이는 행이고 차례도 표와 같습니다. 종류는 「종류」 값으로 세고 제목으로 짐작하지 마세요. 다른 탭의 양식은 위 개수로만 답하세요.`,
    items: rows.map((f) => ({
      title: String(f.title || "(제목 없음)"),
      fields: { 종류: typeLabel(f.type), 작성자: String(f.userName || "-"), ...(f.archived ? { 상태: "보관됨" } : {}) },
    })),
    totalCount: rows.length,
  };
};
