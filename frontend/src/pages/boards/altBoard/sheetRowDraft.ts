import { TAltForm } from "types/altForm";
import { TAltSheetRow } from "types/altSheet";
import { getRequiredResponseCount } from "./activityStatusVisual";

/** 응답 초안 행. 양식 AltForm.isDraft(비공개)와 다르다. */
export const isDraftSheetRow = (
  row: Pick<TAltSheetRow, "isDraft"> | null | undefined
): boolean => !!row?.isDraft;

export const isSubmittedSheetRow = (
  row: Pick<TAltSheetRow, "isDraft"> | null | undefined
): boolean => !!row && !row.isDraft;

export const splitMyRows = (
  rows: TAltSheetRow[] | null | undefined
): { draftRows: TAltSheetRow[]; submittedRows: TAltSheetRow[] } => {
  const draftRows: TAltSheetRow[] = [];
  const submittedRows: TAltSheetRow[] = [];
  for (const row of rows || []) {
    if (isDraftSheetRow(row)) draftRows.push(row);
    else submittedRows.push(row);
  }
  return { draftRows, submittedRows };
};

const timeValue = (raw?: string) => {
  if (!raw) return 0;
  const t = new Date(raw).getTime();
  return Number.isFinite(t) ? t : 0;
};

/** 임시 저장 목록: 최근 저장 순 */
export const sortDraftRows = (
  rows: TAltSheetRow[] | null | undefined
): TAltSheetRow[] => {
  const { draftRows } = splitMyRows(rows);
  return [...draftRows].sort(
    (a, b) => timeValue(b._updatedAt) - timeValue(a._updatedAt)
  );
};

/** 내 응답 목록: 최근 제출 순 */
export const sortSubmittedRows = (
  rows: TAltSheetRow[] | null | undefined
): TAltSheetRow[] => {
  const { submittedRows } = splitMyRows(rows);
  return [...submittedRows].sort(
    (a, b) => timeValue(b._submittedAt) - timeValue(a._submittedAt)
  );
};

/** 초안(최근 저장) 다음 제출본(최근 제출). 탭별 목록은 sortDraftRows / sortSubmittedRows. */
export const sortMyRowsForReview = (
  rows: TAltSheetRow[] | null | undefined
): TAltSheetRow[] => [...sortDraftRows(rows), ...sortSubmittedRows(rows)];

export type TInProgressDraftItem =
  | { kind: "local" }
  | { kind: "row"; row: TAltSheetRow };

/** 브라우저에만 있는(또는 빈) 새 응답 칸 */
export const LOCAL_DRAFT_ITEM: TInProgressDraftItem = { kind: "local" };

/** 작성 목록: 새 응답 칸이 있으면 맨 앞, 그다음 서버 초안(최근 저장 순). 초안이 없으면 늘 새 응답 칸이다. */
export const buildInProgressDraftList = (
  rows: TAltSheetRow[] | null | undefined,
  withLocal: boolean
): TInProgressDraftItem[] => {
  const drafts = sortDraftRows(rows).map((row): TInProgressDraftItem => ({ kind: "row", row }));
  return withLocal || drafts.length === 0 ? [LOCAL_DRAFT_ITEM, ...drafts] : drafts;
};

/**
 * 쓰기 화면을 열 때 고를 칸. 고른 초안이 있으면 그 초안,
 * 「새 응답」 칸에 쓴 글이 없고 서버 초안이 있으면 가장 최근 초안을 연다. 빈 새 응답을 먼저 열면
 * 챗봇 대화·저장한 초안은 왼쪽 「임시 저장」을 눌러야 보여, 하던 일이 사라진 것처럼 보였다(#2702).
 */
export const firstWriteItem = (
  drafts: TAltSheetRow[],
  pickedRowId: string | null | undefined,
  localHasContent: boolean
): TInProgressDraftItem => {
  const picked = pickedRowId ? drafts.find((r) => String(r._id) === String(pickedRowId)) : undefined;
  const row = picked ?? (localHasContent ? undefined : drafts[0]);
  return row ? { kind: "row", row } : LOCAL_DRAFT_ITEM;
};

/** 목표 N이 있으면 제출+초안이 N을 넘지 않게. 없으면 제한 없음(음수 아님). */
export const remainingDraftSlots = (
  form: TAltForm | null | undefined,
  submittedCount: number,
  draftCount: number
): number | null => {
  const target = getRequiredResponseCount(form);
  if (target == null) return null;
  return Math.max(0, target - submittedCount - draftCount);
};

export const canCreateAdditionalDraft = (
  form: TAltForm | null | undefined,
  submittedCount: number,
  draftCount: number
): boolean => {
  if (!form) return false;
  if (form.settings?.directInputMode) return false;
  if (!form.settings?.allowMultipleResponses) {
    return submittedCount === 0 && draftCount === 0;
  }
  const left = remainingDraftSlots(form, submittedCount, draftCount);
  if (left == null) return true;
  return left > 0;
};

/** 내 응답(개별 보기)에서 저장본을 바로 제출할 수 있는지 */
export const canSubmitReviewDraft = (
  row: Pick<TAltSheetRow, "isDraft"> | null | undefined,
  opts: {
    canSubmit: boolean;
    allowMultipleResponses?: boolean;
    quotaReached?: boolean;
  }
): boolean => {
  if (!isDraftSheetRow(row)) return false;
  if (!opts.canSubmit) return false;
  if (opts.allowMultipleResponses && opts.quotaReached) return false;
  return true;
};
