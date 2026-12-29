/**
 * 보드 목록 화면의 탭 키. 주소 해시와 비교에는 이 키를 쓰고, 이름은 사전(boards:listTab.<key>)에서 찾는다.
 * 옛 주소는 탭 이름(`#보드`, `#할 일`)을 해시로 썼으므로 legacy로 이어 준다.
 */
export const BOARD_LIST_TAB = {
  boards: "boards",
  todos: "todos",
  materials: "materials",
} as const;

export type TBoardListTab =
  (typeof BOARD_LIST_TAB)[keyof typeof BOARD_LIST_TAB];

export const BOARD_LIST_TAB_LEGACY_NAME: Record<TBoardListTab, string> = {
  boards: "보드",
  todos: "할 일",
  materials: "자료",
};

/** 보이는 탭의 순서. 드라이브(`materials`)는 학원이 켰을 때만 보드 바로 오른쪽에 있다. */
export const boardListTabKeys = (driveEnabled: boolean): TBoardListTab[] => [
  BOARD_LIST_TAB.boards,
  ...(driveEnabled ? [BOARD_LIST_TAB.materials] : []),
  BOARD_LIST_TAB.todos,
];

/** 더 옛 주소: 목록 화면의 `#활동`은 지금의 할 일 탭이다. */
export const LEGACY_TODO_HASH = "활동";
