/**
 * 주소의 해시(`#탭`)와 켜진 탭을 맞추는 규칙. 가로 탭(Tab)과 왼쪽 메뉴(sideMenu/SideMenu)가 함께 쓴다.
 *
 * - 해시가 비면 기본 탭으로 주소를 바꾼다. `keepEmpty`면 두고 아무것도 고르지 않는다(휴대폰의 메뉴 목록).
 * - 예전 이름의 해시(이미 나간 링크)는 새 키로 넘긴다.
 * - 목록에 없는 탭이면 주소는 두고 기본 탭을 보인다(#2734). 그 탭이 나중에 생기면 옮겨 간다.
 */
import { useEffect, useRef, useState } from "react";
import { NavigateOptions, useLocation } from "react-router-dom";
import { useAppNavigate } from "hooks/useAppNavigate";
import { TabItem, decodeTabHash, matchTabKey, pickDefaultTabKey } from "./tabItems";

/** 보드 채팅 딥링크(?boardChatRoom=)가 여는 탭의 예전 이름. 새 모양 탭은 legacy로 잇는다. */
const CHAT_TAB_NAME = "채팅";

type Options = {
  /** 주소를 쓰지 않는 탭(창 안의 탭) */
  dontUsePaths?: boolean;
  defaultTab?: string;
  /** 해시가 비어도 기본 탭을 고르지 않는다 */
  keepEmpty?: boolean;
  onTabChange?: (tabKey: string) => void;
};

const useTabHash = (items: readonly TabItem[], options: Options = {}) => {
  const { dontUsePaths, defaultTab, keepEmpty, onTabChange } = options;
  const navigate = useAppNavigate();
  const location = useLocation();
  const clickedRef = useRef<string | null>(null);
  const [activeKey, setActiveKey] = useState<string | undefined>(dontUsePaths ? items[0]?.key : undefined);

  const go = (hash: string | undefined, navigateOptions: NavigateOptions) =>
    navigate({ pathname: location.pathname, search: location.search, hash }, navigateOptions);

  useEffect(() => {
    if (dontUsePaths) return;
    const key = decodeTabHash(location.hash);
    if (!key) {
      clickedRef.current = null;
      if (keepEmpty) {
        setActiveKey(undefined);
        return;
      }
      // 보드 채팅 딥링크인데 해시가 비면 기본 탭(계획서/활동)으로 가지 않음
      const defaultKey = new URLSearchParams(location.search).has("boardChatRoom")
        ? matchTabKey(items, CHAT_TAB_NAME) ?? CHAT_TAB_NAME
        : pickDefaultTabKey(items, defaultTab);
      setActiveKey(defaultKey);
      go(defaultKey, { replace: true });
      return;
    }
    const matched = matchTabKey(items, key);
    if (matched && matched !== key) {
      // 예전 이름의 해시(이미 나간 링크) → 새 키로 넘긴다. 기록 표시(state)는 그대로 둔다.
      setActiveKey(matched);
      go(matched, { replace: true, state: location.state });
    } else {
      setActiveKey(key);
      // 누른 탭으로 주소가 실제로 바뀌었을 때만 알린다(막힌 이동은 알리지 않음)
      if (clickedRef.current === key) onTabChange?.(key);
    }
    clickedRef.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.hash, location.pathname, location.search, keepEmpty]);

  // 해시 탭이 나중에 items에 생기면(예: 보드 로드 후 채팅) 다시 맞춤
  useEffect(() => {
    if (dontUsePaths) return;
    const matched = matchTabKey(items, decodeTabHash(location.hash));
    if (matched && activeKey !== matched) setActiveKey(matched);
  }, [items, location.hash, dontUsePaths, activeKey]);

  // 주소의 탭이 목록에 없으면(볼 수 없는 탭의 옛 링크, 아직 안 읽힌 보드) 빈 화면 대신 기본 탭을 보인다(#2734).
  const known = items.some((item) => item.key === activeKey);
  const isMenu = !!keepEmpty && !decodeTabHash(location.hash);
  const shownKey = isMenu ? undefined : known ? activeKey : pickDefaultTabKey(items, defaultTab);

  /** 탭 고르기. 주소로 움직이는 탭은 이동만 부르고, 켜진 탭은 바뀐 주소에서 정한다(#2605). */
  const select = (key: string, navigateOptions: NavigateOptions = { replace: true }) => {
    if (dontUsePaths) {
      setActiveKey(key);
      onTabChange?.(key);
      return;
    }
    // 떠날지 묻는 창에서 「취소」하면 주소가 그대로라 편집 화면을 건드리지 않는다.
    clickedRef.current = key;
    go(key, navigateOptions);
  };

  return { shownKey, select };
};

export default useTabHash;
