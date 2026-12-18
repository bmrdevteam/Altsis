/**
 * 「길게 누르면 복사·받기」 첫 사용 안내. 답 아래 단추를 없앴으니 처음 한 번은 알려야 한다.
 * - 기기마다 한 번: 닫거나 메뉴를 한 번 열면 다시 보이지 않는다(localStorage).
 * - 대화에 답이 여럿이어도 가장 나중에 그린 답 하나에만 보인다.
 */
import { useEffect, useRef, useSyncExternalStore } from "react";

export const ANSWER_HINT_KEY = "alter.answerMenuHint.v1";

let owner: number | null = null;
let nextId = 1;
let seen = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

const readSeen = () => {
  if (seen) return true;
  try {
    seen = window.localStorage.getItem(ANSWER_HINT_KEY) === "1";
  } catch {
    seen = false;
  }
  return seen;
};

/** 안내를 다 봤다고 적는다(닫기·메뉴 열기). */
export const markAnswerHintSeen = () => {
  seen = true;
  try {
    window.localStorage.setItem(ANSWER_HINT_KEY, "1");
  } catch {
    /* 저장이 막혀도 이번 화면에서는 숨긴다 */
  }
  emit();
};

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** 테스트용: 모듈 상태를 처음으로. */
export const resetAnswerHintForTest = () => {
  owner = null;
  seen = false;
  emit();
};

/** 이 답이 안내를 보일 차례인가. enabled가 false면 차례를 잡지 않는다. */
export const useAnswerHint = (enabled: boolean) => {
  const id = useRef(0);
  if (!id.current) {
    id.current = nextId;
    nextId += 1;
  }
  useEffect(() => {
    if (!enabled) return undefined;
    owner = id.current;
    emit();
    return () => {
      if (owner === id.current) {
        owner = null;
        emit();
      }
    };
  }, [enabled]);
  return useSyncExternalStore(
    subscribe,
    () => enabled && owner === id.current && !readSeen(),
    () => false
  );
};

/** 터치 기기(마우스를 올릴 수 없는 화면)인가. 안내 문구와 '…' 단추 모양을 고른다. */
export const isTouchOnly = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(hover: none)").matches;
