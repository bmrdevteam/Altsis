import type { TCarriedFrom } from "types/activityLink";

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

/** 응답 제출·저장(CAltSheetRow, CAltSheetRowDraft)으로 보내는 값 */
export type TAltSheetRowSaveData = {
  form: string;
  data: Record<string, any>;
  /** 응답 수정·저장본 갱신: 기존 행 _id (본인 행) */
  row?: string;
  /** 이어 쓴 앞 응답의 _id */
  from?: string;
  /** 요일마다 회차 키 (출제일 KST YYYY-MM-DD) */
  weekdayOccurrenceKey?: string;
  /** 불러온 행의 _updatedAt. 그사이 다른 저장이 있으면 409 ROW_CONFLICT */
  baseUpdatedAt?: string | null;
  /** 충돌을 알고도 덮어쓸 때 true */
  force?: boolean;
};

export type TAltSheetRow = {
  _id: string;
  sheet: string;
  form: string;
  board: string;
  _respondent?: string;
  _respondentId?: string;
  _respondentName?: string;
  /** 낼 때의 학년과 반 */
  _respondentClass?: { grade?: string; group?: string };
  /** 이어 쓴 앞 응답 */
  _from?: TCarriedFrom;
  /** 계정 없이 낸 응답. no는 접수번호 */
  _guest?: { no: number };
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

/** 시트에서 바꾼 칸 하나. base는 고치기 전에 화면이 본 값(서버가 충돌을 가린다). */
export type TSheetCellChange = {
  row: string;
  field: string;
  value: string | number | null;
  base: unknown;
};

/** PUT alt-sheet-rows/cells 응답 */
export type TSheetCellSaveResult = {
  saved: { row: string; field: string; value: string | number | null }[];
  /** 다른 사람이 먼저 고친 칸. value는 지금 값, gone은 지워진 응답 */
  conflicts: { row: string; field: string; value: unknown; gone?: true }[];
  /** 넣을 수 없는 값 */
  invalid: { row: string; field: string; message: string; code?: string }[];
};
