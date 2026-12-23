import { MutableRefObject, useEffect } from "react";
import { useLocation } from "react-router-dom";

import { BOARD_TAB, boardTabOf } from "utils/boardTabs";

const CHAT_TAB = BOARD_TAB.chat;

/**
 * 주소에서 보드 탭 키를 읽는다. 옛 이름의 해시(`#채팅`)도 같은 키(`chat`)로 읽는다.
 * - `#chat`처럼 해시로 연 탭
 * - 해시 없이 `?boardChatRoom=`(알림에서 온 채팅 딥링크)로 연 경우는 채팅 탭
 */
export const boardTabFromUrl = (hash: string, search: string): string => {
  const raw = hash.replace(/^#/, "");
  let key = "";
  try {
    key = decodeURIComponent(raw);
  } catch {
    key = raw;
  }
  if (!key && new URLSearchParams(search).has("boardChatRoom")) return CHAT_TAB;
  return boardTabOf(key) ?? key;
};

type Options = {
  /** 주소로 탭을 고르는 화면인지 (embedded·surface 모드에서는 false) */
  enabled: boolean;
  /** 지금 열 수 있는 탭 이름들 */
  tabs: string[];
  /** 마지막으로 처리한 탭 */
  activeTabRef: MutableRefObject<string>;
  /** 탭을 눌렀을 때와 같은 처리(채팅 읽음 처리·뱃지 지우기 등) */
  onTabChange: (tab: string) => void;
};

/** 주소로 탭이 바뀔 때 탭을 누른 것처럼 처리해야 하는지: 채팅에 들어가거나 채팅에서 나갈 때만 */
export const shouldSyncBoardTab = (
  urlTab: string,
  currentTab: string,
): boolean =>
  urlTab !== currentTab && (urlTab === CHAT_TAB || currentTab === CHAT_TAB);

/**
 * 탭을 누르지 않고 주소로 바로 연 채팅 탭(알림 링크, 새로고침, 뒤로 가기)도
 * 누른 것과 똑같이 처리한다. Tab 컴포넌트는 누를 때만 onTabChange를 부르므로,
 * 이 처리가 없으면 알림으로 채팅에 들어왔을 때 채팅 탭 뱃지가 남고 새 메시지마다 늘어난다.
 * 다른 탭은 첫 로드가 이미 데이터를 읽으므로 다시 부르지 않는다.
 */
export const useBoardTabFromUrl = ({
  enabled,
  tabs,
  activeTabRef,
  onTabChange,
}: Options) => {
  const location = useLocation();
  const tab = boardTabFromUrl(location.hash, location.search);
  const available = tab !== "" && tabs.includes(tab);

  useEffect(() => {
    if (
      !enabled ||
      !available ||
      !shouldSyncBoardTab(tab, activeTabRef.current)
    )
      return;
    onTabChange(tab);
  }, [enabled, available, tab, onTabChange, activeTabRef]);
};
