/**
 * 소개 페이지에서 고른 언어. 이 브라우저에 남는다. 소개 페이지는 로그인했든 아니든 이 언어로 보인다.
 * 소개 페이지 밖에서는 로그인하지 않았고 학원도 고르지 않았을 때만 쓴다(판단은 locale.ts의 resolveScreenLocale, 바꾸는 곳은 I18nSync).
 */
import { useSyncExternalStore } from "react";
import { isSupportedLocale, type Locale } from "./locale";

const KEY = "AppVisitorLocale";
const listeners = new Set<() => void>();

const readSaved = (): Locale | null => {
  try {
    const saved = window.localStorage.getItem(KEY);
    return isSupportedLocale(saved) ? saved : null;
  } catch {
    return null;
  }
};
let picked = readSaved();

export const getVisitorLocale = () => picked;

/** @param next 고른 언어. null이면 고르지 않은 것으로 되돌린다 */
export const setVisitorLocale = (next: Locale | null) => {
  if (next === picked) return;
  picked = next;
  try {
    if (next) window.localStorage.setItem(KEY, next);
    else window.localStorage.removeItem(KEY);
  } catch {
    // 저장소를 못 쓰면 이 창에서만 바뀐다
  }
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useVisitorLocale = () => useSyncExternalStore(subscribe, getVisitorLocale);
