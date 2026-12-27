import { dropDrafts } from "utils/deviceDrafts";

export type FormResponseDraftPayload = {
  data: Record<string, any>;
  savedAt: number;
};

export const FORM_RESPONSE_DRAFT_PREFIX = "alt-form-response-";
export const FORM_RESPONSE_DRAFT_EXPIRE_MS = 7 * 24 * 60 * 60 * 1000;
export const FORM_RESPONSE_DRAFT_DEBOUNCE_MS = 1000;
export const FORM_RESPONSE_DRAFT_INTERVAL_MS = 30_000;

/** userKey는 로그인 아이디가 아니라 전역 고유한 currentUser._id이다. */
export const formResponseDraftStorageKey = (
  userKey: string,
  formId: string,
  rowId?: string | null
): string =>
  `${FORM_RESPONSE_DRAFT_PREFIX}${userKey}-${formId}-${rowId || "new"}`;

export const readFormResponseDraft = (
  storageKey: string | null | undefined,
  now = Date.now()
): FormResponseDraftPayload | null => {
  if (!storageKey || typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FormResponseDraftPayload;
    if (!parsed || typeof parsed.savedAt !== "number") {
      localStorage.removeItem(storageKey);
      return null;
    }
    if (now - parsed.savedAt > FORM_RESPONSE_DRAFT_EXPIRE_MS) {
      localStorage.removeItem(storageKey);
      return null;
    }
    if (!parsed.data || typeof parsed.data !== "object") return null;
    return parsed;
  } catch {
    return null;
  }
};

export const writeFormResponseDraft = (
  storageKey: string | null | undefined,
  data: Record<string, any>,
  savedAt = Date.now()
): boolean => {
  if (!storageKey || typeof localStorage === "undefined") return false;
  try {
    localStorage.setItem(
      storageKey,
      JSON.stringify({ data, savedAt } satisfies FormResponseDraftPayload)
    );
    return true;
  } catch {
    return false;
  }
};

/**
 * 지운(제출한) 키. 제출하면 임시 저장을 지우는데, 화면이 제출한 응답 보기로 바뀌며 키가 달라질 때 훅의 정리 함수가
 * 이전 키에 제출 전 답을 다시 써서, 다시 열면 「아직 서버에 올리지 않았습니다」로 되살아났다(#2473).
 * 지운 키에는 새로 고쳐 쓰기(reopenFormResponseDraft) 전까지 다시 쓰지 않는다.
 */
const closedKeys = new Set<string>();
export const reopenFormResponseDraft = (storageKey: string | null | undefined): void => {
  if (storageKey) closedKeys.delete(storageKey);
};

export const clearFormResponseDraft = (
  storageKey: string | null | undefined
): void => {
  if (storageKey) closedKeys.add(storageKey);
  if (!storageKey || typeof localStorage === "undefined") return;
  try {
    localStorage.removeItem(storageKey);
  } catch {
    // quota / private mode
  }
};

export const hasFormResponseDraftContent = (
  data: Record<string, any> | null | undefined
): boolean => {
  if (!data) return false;
  return Object.values(data).some((value) => {
    if (value == null || value === "") return false;
    if (Array.isArray(value)) return value.length > 0;
    if (typeof value === "object") return Object.keys(value).length > 0;
    return true;
  });
};

export const persistFormResponseDraft = (
  storageKey: string | null | undefined,
  data: Record<string, any>
): boolean => {
  if (!storageKey || closedKeys.has(storageKey)) return false;
  if (!hasFormResponseDraftContent(data)) return false;
  return writeFormResponseDraft(storageKey, data);
};

export type TDraftBind = {
  key: string | null;
  data: Record<string, any>;
};

/**
 * 저장 키가 바뀌면 이전 키에는 이전 값만 남긴다.
 * 새 화면 data로 `...-new`를 덮지 않기 위함(작성 중 캐러셀).
 */
export const persistPreviousDraftBind = (
  bound: TDraftBind,
  nextKey: string | null
): boolean => {
  if (!bound.key || bound.key === nextKey) return false;
  return persistFormResponseDraft(bound.key, bound.data);
};

/** 작성 칸 0에 두는 브라우저 `new` 초안. */
export const hasLocalComposeDraft = (
  userKey: string | null | undefined,
  formId: string | null | undefined,
  now = Date.now()
): boolean => {
  if (!userKey || !formId) return false;
  const stored = readFormResponseDraft(
    formResponseDraftStorageKey(userKey, formId, "new"),
    now
  );
  return hasFormResponseDraftContent(stored?.data);
};

/** 에디터 칸의 임시글을 두는 자리(utils/deviceDrafts.ts). 응답마다, 칸마다 하나 */
export const answerDraftPlace = (formId: string, rowId: string | null | undefined, fieldId = ""): string =>
  `form:${formId}-${rowId || "new"}-${fieldId}`;

/** 저장·제출 뒤 새 응답 초안과 함께 지정한 행들의 브라우저 임시본(에디터 칸의 임시글 포함)을 지운다. */
export const clearSavedLocalDrafts = (
  userId: string | null | undefined,
  formId: string,
  rowIds: (string | null | undefined)[]
): void => {
  if (!userId) return;
  for (const id of ["new", ...rowIds]) {
    if (id) {
      clearFormResponseDraft(formResponseDraftStorageKey(userId, formId, id));
      void dropDrafts(userId, answerDraftPlace(formId, id));
    }
  }
};
