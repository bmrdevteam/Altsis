export type TAltSheet = {
  _id: string;
  form: string;
  board: string;
  school: string;
  name: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type TAltSheetRow = {
  _id: string;
  sheet: string;
  form: string;
  board: string;
  _respondent?: string;
  _respondentId?: string;
  _respondentName?: string;
  data: Record<string, any>;
  _submittedAt: string;
  _updatedAt: string;
  /** 요일마다 회차 출제일 (KST YYYY-MM-DD) */
  _weekdayOccurrenceKey?: string;
  /** 미제출 초안. 양식 AltForm.isDraft(비공개)와 다름 */
  isDraft?: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

/** 결재 보기 상태 칩별 건수 (서버 집계) */
export type TApprovalListCounts = {
  mine: number;
  pending: number;
  approved: number;
  rejected: number;
  mineSubmitted: number;
  all: number;
};

/** 결재 보기 머리말 숫자 (검색·필터 반영 / 전체) */
export type TApprovalListStats = {
  rowCount: number;
  respondentCount: number;
  totalRowCount: number;
  totalRespondentCount: number;
};

/** GET alt-sheet-rows/approval-list 응답. rows의 data에는 목록 칸만 담긴다. */
export type TApprovalListPage = {
  rows: TAltSheetRow[];
  total: number;
  counts: TApprovalListCounts;
  stats: TApprovalListStats;
};
