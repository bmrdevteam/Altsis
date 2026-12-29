/** 통합 검색의 「최근 검색」. 사람 이름과 아이디가 들어 있어 계정마다 따로 둔다. */
import { accountLocal } from "utils/accountStorage";
import { CommandItem, RecentItem } from "./types";

const STORAGE_KEY = "commandPaletteRecent";
const MAX_RECENT = 5;

export function getRecentSearches(): RecentItem[] {
  try {
    const recent = JSON.parse(accountLocal.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(recent) ? recent : [];
  } catch {
    return []; // 값이 깨졌으면 최근 없이 시작한다
  }
}

export function saveRecentSearch(item: CommandItem) {
  const others = getRecentSearches().filter((r) => r.label !== item.label);
  const latest: RecentItem = {
    label: item.label,
    description: item.description,
    category: item.category,
    icon: item.icon,
    path: item.id,
  };
  accountLocal.setItem(STORAGE_KEY, JSON.stringify([latest, ...others].slice(0, MAX_RECENT)));
}

export function clearRecentSearches() {
  accountLocal.removeItem(STORAGE_KEY);
}
