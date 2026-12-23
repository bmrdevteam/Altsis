/**
 * 탭 목록의 두 모양을 하나로 맞추고, 주소의 해시에서 탭을 찾는다.
 *
 * - 옛 모양: `{ 탭이름: 화면 }` — 이름이 곧 키이자 주소 해시다.
 * - 새 모양: `[{ key, label, element, legacy }]` — 키(주소·비교용, 언어와 무관)와
 *   이름(화면 표시용)을 나눈다. `legacy`는 예전 주소에 쓰이던 이름으로, 그 해시로 들어오면
 *   새 키로 넘긴다(이미 나간 알림·푸시·즐겨찾기 링크가 계속 열리게).
 *
 * 화면을 하나씩 새 모양으로 옮기는 동안 두 모양을 함께 받는다.
 */
import { ReactNode } from "react";

export type TabItem = {
  /** 주소 해시와 비교에 쓰는 키. 언어가 바뀌어도 같다. */
  key: string;
  /** 화면에 보이는 이름 */
  label: string;
  element: ReactNode;
  /** 예전 주소의 해시 이름들 */
  legacy?: readonly string[];
};

export type TabItemsInput = Record<string, ReactNode> | readonly TabItem[];

export const normalizeTabItems = (items: TabItemsInput): TabItem[] =>
  Array.isArray(items)
    ? [...(items as readonly TabItem[])]
    : Object.entries(items as Record<string, ReactNode>).map(
        ([key, element]) => ({ key, label: key, element })
      );

/** `#이름`을 풀어 읽는다. 잘못 인코딩된 해시는 있는 그대로 읽는다. */
export const decodeTabHash = (hash: string): string => {
  const raw = (hash || "").replace(/^#/, "");
  try {
    return decodeURIComponent(raw);
  } catch {
    try {
      return decodeURI(raw);
    } catch {
      return raw;
    }
  }
};

/** 이름(키 또는 예전 이름)에 맞는 탭의 키. 없으면 null. */
export const matchTabKey = (
  items: readonly TabItem[],
  name: string
): string | null => {
  if (!name) return null;
  const byKey = items.find((item) => item.key === name);
  if (byKey) return byKey.key;
  const byLegacy = items.find((item) => item.legacy?.includes(name));
  return byLegacy ? byLegacy.key : null;
};

/** 해시가 비었을 때 여는 탭: 지정한 기본 탭이 있으면 그것, 없으면 첫 탭. */
export const pickDefaultTabKey = (
  items: readonly TabItem[],
  defaultTab?: string
): string | undefined =>
  (defaultTab ? matchTabKey(items, defaultTab) : null) ?? items[0]?.key;
