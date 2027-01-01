import type { TAltSheetRow } from "types/altSheet";

/** 낸 사람 수. 계정 없이 낸 응답은 누구인지 견줄 수 없어 하나를 한 사람으로 센다(서버 sheetApprovalList.js와 같은 셈) */
export const countRespondents = (rows: Pick<TAltSheetRow, "_respondent" | "_guest">[]): number =>
  new Set(rows.map((row) => row._respondent || (row._guest && `guest:${row._guest.no}`)).filter(Boolean)).size;
