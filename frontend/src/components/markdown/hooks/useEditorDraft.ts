import { useCallback, useEffect, useRef, useState } from "react";

export type DraftData = {
  content: string;
  title?: string;
  savedAt: number;
};

const DRAFT_PREFIX = "editor-draft-";
/** 남은 임시글을 고르기 전에 새로 쓴 글을 두는 자리(#2483). 고르고 나면 이 글이 다음 임시글이 된다. */
const NEXT_SUFFIX = ":next";
const SAVED_EVENT = "editor-draft-saved";
const SAVE_INTERVAL = 30_000; // 30초
const EXPIRE_MS = 7 * 24 * 60 * 60 * 1000; // 7일

const readDraft = (key: string): DraftData | null => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed: DraftData = JSON.parse(raw);
    if (Date.now() - parsed.savedAt > EXPIRE_MS || !parsed.content?.trim()) {
      localStorage.removeItem(key);
      return null;
    }
    return parsed;
  } catch {
    return null; // 파싱 실패 시 무시
  }
};

/** 기한이 지난 임시글을 누구 것이든 치운다. 다시 열지 않는 글의 임시글이 이 기기에 계속 남지 않게 한다. */
const sweepDrafts = () => {
  try {
    Object.keys(localStorage)
      .filter((key) => key.startsWith(DRAFT_PREFIX))
      .forEach(readDraft);
  } catch {
    // 저장소를 쓸 수 없는 브라우저
  }
};

const writeDraft = (key: string, data: DraftData) => {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // quota 초과 시 무시
  }
};

/** 저장한 뒤 그 글의 임시글을 모두 지운다(따로 둔 새 글 포함). 편집기 밖(글 저장 화면)에서 쓴다. */
export const removeEditorDraft = (draftKey: string) => {
  localStorage.removeItem(`${DRAFT_PREFIX}${draftKey}`);
  localStorage.removeItem(`${DRAFT_PREFIX}${draftKey}${NEXT_SUFFIX}`);
  // 열려 있는 편집기에 저장됐다고 알린다: 「고쳤음」을 끄지 않으면 30초 뒤 저장한 글과 같은 임시글이 다시 생긴다
  window.dispatchEvent(new CustomEvent(SAVED_EVENT, { detail: draftKey }));
};

/**
 * 편집기 임시글. 30초마다 지금 글을 남기되(#2483)
 * - 연 뒤 글을 고쳤을 때만 남긴다(열어 두기만 해도 「저장된 임시글이 있습니다」가 나오던 것).
 * - 남은 임시글을 복원할지 버릴지 고르기 전에는 그 임시글을 덮지 않고 새 글을 따로 둔다(복원 전에 30초가 지나면
 *   임시글이 지금 글로 덮여 사라지던 것). 고르면 따로 둔 글이 다음 임시글로 올라온다.
 */
export function useEditorDraft(draftKey?: string) {
  const [hasDraft, setHasDraft] = useState(false);
  const [draftData, setDraftData] = useState<DraftData | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const getDataRef = useRef<(() => DraftData) | null>(null);
  const editedRef = useRef(false);
  const pendingRef = useRef(false);

  const storageKey = draftKey ? `${DRAFT_PREFIX}${draftKey}` : null;

  /** 남은 임시글을 보이게 한다. 본 자리에 없고 따로 둔 글만 있으면 그 글을 본 자리로 올린다. */
  const showPending = useCallback(() => {
    if (!storageKey) return;
    let pending = readDraft(storageKey);
    const next = readDraft(storageKey + NEXT_SUFFIX);
    if (!pending && next) {
      writeDraft(storageKey, next);
      localStorage.removeItem(storageKey + NEXT_SUFFIX);
      pending = next;
    }
    pendingRef.current = !!pending;
    setDraftData(pending);
    setHasDraft(!!pending);
  }, [storageKey]);

  // 드래프트 존재 여부 확인
  useEffect(() => {
    editedRef.current = false;
    sweepDrafts();
    showPending();
  }, [showPending]);

  const saveDraft = useCallback(
    (data: DraftData) => {
      if (!storageKey) return;
      writeDraft(pendingRef.current ? storageKey + NEXT_SUFFIX : storageKey, data);
    },
    [storageKey]
  );

  const clearDraft = useCallback(() => {
    if (!storageKey) return;
    editedRef.current = false;
    localStorage.removeItem(storageKey);
    localStorage.removeItem(storageKey + NEXT_SUFFIX);
    pendingRef.current = false;
    setHasDraft(false);
    setDraftData(null);
  }, [storageKey]);

  /** 남은 임시글을 고른 뒤: 본 자리를 비우고, 그 사이 새로 쓴 글이 있으면 다음 임시글로 보인다. */
  const resolvePending = useCallback(() => {
    if (!storageKey) return;
    localStorage.removeItem(storageKey);
    showPending();
  }, [storageKey, showPending]);

  // 복원을 고르면 그 사이 따로 둔 글은 버리고, 복원한 임시글은 다음 저장 전까지 그 자리에 남긴다.
  const restoreDraft = useCallback(() => {
    if (storageKey) localStorage.removeItem(storageKey + NEXT_SUFFIX);
    pendingRef.current = false;
    setHasDraft(false);
    return draftData;
  }, [draftData, storageKey]);

  const dismissDraft = useCallback(() => {
    resolvePending();
  }, [resolvePending]);

  /** 사용자가 글을 고쳤다. 이때부터 임시글을 남긴다. */
  const markEdited = useCallback(() => {
    editedRef.current = true;
  }, []);

  /** 고친 글이 있으면 지금 남긴다 */
  const keepNow = useCallback(() => {
    if (!editedRef.current || !getDataRef.current || !storageKey) return;
    const data = getDataRef.current();
    if (data.content?.trim()) saveDraft(data);
  }, [storageKey, saveDraft]);

  // 자동 저장 시작 (getData 콜백 등록)
  const startAutoSave = useCallback(
    (getData: () => DraftData) => {
      getDataRef.current = getData;
      if (intervalRef.current) clearInterval(intervalRef.current);
      intervalRef.current = setInterval(keepNow, SAVE_INTERVAL);
    },
    [keepNow]
  );

  // 휴대폰은 가린 화면을 말없이 닫기도 하므로, 가릴 때 바로 남긴다
  useEffect(() => {
    const onHide = () => document.visibilityState === "hidden" && keepNow();
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [keepNow]);

  // 편집기 밖에서 저장하면 그 뒤로는 다시 고칠 때까지 임시글을 남기지 않는다
  useEffect(() => {
    if (!draftKey) return;
    const onSaved = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== draftKey) return;
      editedRef.current = false;
      pendingRef.current = false;
      setHasDraft(false);
      setDraftData(null);
    };
    window.addEventListener(SAVED_EVENT, onSaved);
    return () => window.removeEventListener(SAVED_EVENT, onSaved);
  }, [draftKey]);

  // 클린업
  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  return {
    hasDraft,
    draftData,
    saveDraft,
    clearDraft,
    restoreDraft,
    dismissDraft,
    startAutoSave,
    markEdited,
  };
}
