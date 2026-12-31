/** 「키 관리」의 줄마다 보일 상태. 키가 안 되는 것이 먼저고, 그다음이 바꿀 날이다. */
import type { TKeyState } from "hooks/usePlatformKeysAPI";

export type TKeyBadge = TKeyState | "due" | "soon" | "checking" | "locked";
export type TBadgeTone = "good" | "warn" | "bad" | "plain";

export const badgeOf = (state: TKeyState | undefined, due: "due" | "soon" | null = null): TKeyBadge => {
  if (state === "bad" || state === "off") return state;
  return due ?? state ?? "checking";
};

export const TONES: Record<TKeyBadge, TBadgeTone> = {
  ok: "good",
  due: "warn",
  soon: "warn",
  bad: "bad",
  off: "plain",
  unknown: "plain",
  checking: "plain",
  locked: "plain",
};

/** 새 키를 만드는 그 회사의 화면. AI는 고른 회사마다 달라 PROVIDER_INFO에 있다 */
export const KEY_SITES = {
  google: "https://console.cloud.google.com/auth/clients",
  pixabay: "https://pixabay.com/api/docs/",
} as const;
