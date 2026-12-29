import { TAltForm } from "types/altForm";

/** 활동 기록(시트) 보기 방식 */
export type TSheetViewMode =
  | "table"
  | "doc"
  | "timetable"
  | "summary"
  | "aiChat"
  | "approval";

export const SHEET_VIEW_MODES: TSheetViewMode[] = [
  "table",
  "doc",
  "timetable",
  "summary",
  "aiChat",
  "approval",
];

export const formSupportsApproval = (form: TAltForm | undefined) =>
  !!form?.fields?.some((field) => field.type === "approval");

/** 이 활동에서 고를 수 있는 보기. 순서가 곧 보기 전환 단추의 순서다. */
export const availableViewModes = (supports: {
  approval: boolean;
  timetable: boolean;
  aiChat: boolean;
}): TSheetViewMode[] => [
  "table",
  "doc",
  ...(supports.approval ? (["approval"] as const) : []),
  "summary",
  ...(supports.timetable ? (["timetable"] as const) : []),
  ...(supports.aiChat ? (["aiChat"] as const) : []),
];

const storageKey = (formId: string) => `altSheet_${formId}_viewMode`;

/** 양식별로 마지막에 고른 보기 (없으면 null) */
export const readStoredViewMode = (formId: string): TSheetViewMode | null => {
  try {
    const stored = localStorage.getItem(storageKey(formId));
    if (stored && SHEET_VIEW_MODES.includes(stored as TSheetViewMode)) {
      return stored as TSheetViewMode;
    }
  } catch {
    /* 저장소를 못 쓰는 브라우저: 기본 보기로 연다 */
  }
  return null;
};

export const writeStoredViewMode = (formId: string, mode: TSheetViewMode) => {
  try {
    localStorage.setItem(storageKey(formId), mode);
  } catch {
    /* 저장소를 못 쓰는 브라우저: 이번에만 바뀐 보기로 둔다 */
  }
};

/**
 * 고른 적이 없을 때의 보기.
 * 결재 양식은 결재 보기로 연다. 결재 보기는 목록을 50건씩 받지만,
 * 문서·표 보기는 응답 전부를 본문까지 받아(별무리 결재 양식 약 24MB) 휴대폰에서 오래 걸린다.
 */
/** 직접 입력 활동은 행을 넣는 표로 연다(#2635). 결재 양식은 결재 보기, 나머지는 문서 보기. */
export const defaultViewMode = (form: TAltForm | undefined): TSheetViewMode =>
  form?.settings?.directInputMode ? "table" : formSupportsApproval(form) ? "approval" : "doc";

/**
 * 알림 등에서 응답 하나로 바로 들어올 때의 보기.
 * 결재 양식은 결재 보기 팝업으로 그 문서만 받는다. 편집으로 들어오면 문서 보기에서 연다.
 */
export const deepLinkViewMode = (
  form: TAltForm | undefined,
  edit = false
): TSheetViewMode => (!edit && formSupportsApproval(form) ? "approval" : "doc");
