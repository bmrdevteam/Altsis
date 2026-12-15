import { DateRange } from "components/dateRangeFilter/DateRangeFilterDropdown";
import { TAltSheetRow } from "types/altSheet";

/**
 * 응답 행을 어느 칸까지 받을지 정한다.
 * 표 보기는 화면에 보이는 칸(과 필터·정렬에 쓰는 칸)만 받고,
 * 문서·시간표 등 다른 보기와 키워드 검색은 응답 전체를 받는다.
 */
export const ALL_ROW_FIELDS = "*";

/** 필요한 칸이 아직 안 왔을 때 보여 줄 빈 목록 (참조가 바뀌지 않게 한 번만 만든다) */
export const NO_ROWS: TAltSheetRow[] = [];

type TWantedRowFieldsInput = {
  viewMode: string;
  visibleFieldIds: string[];
  keyword: string;
  textFilters: Record<string, string>;
  dateFilters: Record<string, DateRange>;
  sortFieldId?: string | null;
};

/** 받아야 할 칸: ALL_ROW_FIELDS 또는 정렬된 필드 id를 쉼표로 이은 문자열 */
export const wantedRowFields = ({
  viewMode,
  visibleFieldIds,
  keyword,
  textFilters,
  dateFilters,
  sortFieldId,
}: TWantedRowFieldsInput): string => {
  // 키워드 검색은 숨긴 칸까지 찾으므로 전체가 필요하다
  if (viewMode !== "table" || keyword.trim()) return ALL_ROW_FIELDS;
  const ids = new Set(visibleFieldIds);
  for (const [id, v] of Object.entries(textFilters)) if (v.trim()) ids.add(id);
  for (const [id, r] of Object.entries(dateFilters)) if (r.from || r.to) ids.add(id);
  // _respondent·_submittedAt·_quiz_score 처럼 _로 시작하는 키는 칸 거르기와 상관없다
  if (sortFieldId && !sortFieldId.startsWith("_")) ids.add(sortFieldId);
  return Array.from(ids)
    .filter((id) => !id.startsWith("_"))
    .sort()
    .join(",");
};

/** 이미 받은 행(loaded)이 지금 필요한 칸(wanted)을 모두 담고 있는가 */
export const rowFieldsCover = (
  loaded: string | null,
  wanted: string
): boolean => {
  if (loaded === null) return false;
  if (loaded === ALL_ROW_FIELDS) return true;
  if (wanted === ALL_ROW_FIELDS) return false;
  const have = new Set(loaded.split(","));
  return wanted
    .split(",")
    .filter(Boolean)
    .every((id) => have.has(id));
};

/** GET /alt-sheet-rows 쿼리 */
export const rowFieldsQuery = (
  formId: string,
  wanted: string
): { form: string; fields?: string } =>
  wanted === ALL_ROW_FIELDS ? { form: formId } : { form: formId, fields: wanted };
