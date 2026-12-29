import { TBoard } from "types/board";
import type { TBoardListSort } from "./BoardListFilterBar";

/** 정렬 기준. 화면에 보이는 이름은 사전(boards:filter.sort.<value>)에서 찾는다. */
export const BOARD_LIST_SORTS: TBoardListSort[] = [
  "default",
  "name",
  "updatedAt",
  "createdAt",
  "postCount",
  "creatorName",
];

const BOARD_LIST_SORT_KEY = "boardListSort";

/** 지난번에 고른 정렬. 저장된 값이 없거나 알 수 없는 값이면 기본 정렬. */
export const readStoredBoardListSort = (): TBoardListSort => {
  try {
    const stored = localStorage.getItem(BOARD_LIST_SORT_KEY) as TBoardListSort;
    return BOARD_LIST_SORTS.includes(stored) ? stored : "default";
  } catch {
    return "default";
  }
};

export const storeBoardListSort = (value: TBoardListSort): void => {
  localStorage.setItem(BOARD_LIST_SORT_KEY, value);
};

const collator = new Intl.Collator("ko", { sensitivity: "base" });

const compareBySort = (a: TBoard, b: TBoard, sortBy: TBoardListSort): number => {
  switch (sortBy) {
    case "name":
      return collator.compare(a.name || "", b.name || "");
    case "updatedAt":
      return (
        new Date(b.updatedAt || 0).getTime() -
        new Date(a.updatedAt || 0).getTime()
      );
    case "createdAt":
      return (
        new Date(b.createdAt || 0).getTime() -
        new Date(a.createdAt || 0).getTime()
      );
    case "postCount":
      return (b.postCount || 0) - (a.postCount || 0);
    case "creatorName":
      return collator.compare(a.creatorName || "", b.creatorName || "");
    case "default":
    default:
      return 0;
  }
};

/** 고정(핀) 보드를 항상 상단에 두고, 그 아래에서 sortBy를 적용한다. */
export const sortBoardsForList = (
  boards: TBoard[],
  sortBy: TBoardListSort
): TBoard[] => {
  return [...boards].sort((a, b) => {
    const pin = Number(!!b.isFavorited) - Number(!!a.isFavorited);
    if (pin !== 0) return pin;
    return compareBySort(a, b, sortBy);
  });
};
