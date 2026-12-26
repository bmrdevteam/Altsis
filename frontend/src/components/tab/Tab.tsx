/**
 * @file Tab component
 *
 * @author seedlessapple <luminousseedlessapple@gmail.com>
 *
 * -------------------------------------------------------
 *
 * IN PRODUCTION
 * - Tab Component
 *
 * -------------------------------------------------------
 *
 * IN MAINTENANCE
 *
 * -------------------------------------------------------
 *
 * IN DEVELOPMENT
 *
 * -------------------------------------------------------
 *
 * DEPRECATED
 *
 * -------------------------------------------------------
 *
 * NOTES
 *
 */
import { CSSProperties, ReactNode, useState } from "react";
import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { useAppNavigate } from "hooks/useAppNavigate";
import { useTheme } from "contexts/themeContext";
import style from "./tab.module.scss";
import {
  TabItemsInput,
  decodeTabHash,
  matchTabKey,
  normalizeTabItems,
  pickDefaultTabKey,
} from "./tabItems";

/** 보드 채팅 딥링크(?boardChatRoom=)가 여는 탭의 예전 이름. 새 모양 탭은 legacy로 잇는다. */
const CHAT_TAB_NAME = "채팅";

/**
 * Tab Component
 *
 *
 * @param children children elements are placed in the middle of the tab header and content
 * @param items the tab elements: {"tabName(displayed name)": element}, or
 *   [{ key, label, element, legacy }] to keep the address key apart from the displayed name (tabItems.ts)
 * @param align alignment of the header - defaults to center
 *
 * @returns Tab Component
 *
 * @example
 * <Tab
 *  items={{
 *    TabName1: <element1 />,
 *    TabName2: <element2 />,
 *    TabName3: <element3 />,
 *    TabName4: <element4 />,
 *   }}
 *  align={"flex-start"}
 * />
 *
 * @example
 *
 * <Tab
 *  items={{
 *    TabName1: <element1 />,
 *    TabName2: <element2 />,
 *    TabName3: <element3 />,
 *    TabName4: <element4 />,
 *   }}
 *  align={"flex-start"}
 * >
 *  <ChildrenElemnet/>
 * </Tab>
 *
 */
const Tab = (props: {
  children?: JSX.Element[] | JSX.Element;
  items: TabItemsInput;
  align?: "flex-start" | "center" | "flex-end";
  dontUsePaths?: boolean;
  defaultTab?: string;
  badges?: Record<string, number>;
  /** 배지가 무엇을 세는지(마우스를 올리면 보이고 화면 읽기 프로그램이 읽는다). 탭 이름과 다른 것을 셀 때 씀(#783). */
  badgeTitles?: Record<string, string>;
  onTabChange?: (tabKey: string) => void;
  /** 탭 헤더 왼쪽에 붙는 콘텐츠 (예: 프로필) */
  headerStart?: ReactNode;
}) => {
  /**
   * import hooks
   */
  const navigate = useAppNavigate();
  const location = useLocation();
  const { designStyle } = useTheme();

  const items = normalizeTabItems(props.items);

  const clickedRef = useRef<string | null>(null);
  const [activeKey, setActiveKey] = useState<string | undefined>(
    props.dontUsePaths ? items[0]?.key : undefined
  );

  /**
   * if the location.hash is "" navigate to the first elemnt in the tab
   */
  useEffect(() => {
    if (!props.dontUsePaths) {
      const key = decodeTabHash(location.hash);
      if (!key) {
        const hasBoardChatDeepLink = new URLSearchParams(location.search).has(
          "boardChatRoom"
        );
        // 보드 채팅 딥링크인데 해시가 비면 기본 탭(계획서/활동)으로 가지 않음
        const defaultKey = hasBoardChatDeepLink
          ? matchTabKey(items, CHAT_TAB_NAME) ?? CHAT_TAB_NAME
          : pickDefaultTabKey(items, props.defaultTab);
        setActiveKey(defaultKey);
        navigate(
          {
            pathname: location.pathname,
            search: location.search,
            hash: defaultKey,
          },
          { replace: true }
        );
      } else {
        const matched = matchTabKey(items, key);
        if (matched && matched !== key) {
          // 예전 이름의 해시(이미 나간 링크) → 새 키로 넘긴다. 기록 표시(state)는 그대로 둔다.
          setActiveKey(matched);
          navigate(
            {
              pathname: location.pathname,
              search: location.search,
              hash: matched,
            },
            { replace: true, state: location.state }
          );
        } else {
          setActiveKey(key);
          // 누른 탭으로 주소가 실제로 바뀌었을 때만 알린다(막힌 이동은 알리지 않음)
          if (clickedRef.current === key) props.onTabChange?.(key);
        }
        clickedRef.current = null;
      }
    }
  }, [location.hash, location.pathname, location.search]);

  // 해시 탭이 나중에 items에 생기면(예: 보드 로드 후 채팅) 다시 맞춤
  useEffect(() => {
    if (props.dontUsePaths) return;
    const matched = matchTabKey(items, decodeTabHash(location.hash));
    if (matched && activeKey !== matched) {
      setActiveKey(matched);
    }
  }, [props.items, location.hash, props.dontUsePaths, activeKey]);

  // 주소의 탭이 목록에 없으면(볼 수 없는 탭의 옛 링크, 아직 안 읽힌 보드) 빈 화면 대신 기본 탭을 보인다(#2734).
  // 주소는 두어, 그 탭이 나중에 생기면 위 효과가 옮겨 간다.
  const shownKey = items.some((item) => item.key === activeKey)
    ? activeKey
    : pickDefaultTabKey(items, props.defaultTab);

  /**
   * Tab Header
   *
   * @returns Header element for the tab component
   */
  const Header = () => {
    const hasHeaderStart = props.headerStart != null;
    return (
      <div
        className={`${style.tab_menu_container} ${
          hasHeaderStart ? style.tab_menu_container_with_start : ""
        }`}
        data-fill-hide=""
      >
        {hasHeaderStart && (
          <div className={style.tab_header_start}>{props.headerStart}</div>
        )}
        <div
          className={style.tab_menu}
          style={
            {
              // CSS 변수로 넘겨 모바일 미디어쿼리에서 덮어쓸 수 있게 함
              "--tab-menu-justify":
                props.align ??
                (hasHeaderStart
                  ? "flex-end"
                  : designStyle === "modern"
                  ? "flex-start"
                  : "center"),
            } as CSSProperties
          }
        >
          {
            /**
             * run through the keys in the items prop
             */
            items.map(({ key: value, label }, index) => {
              return (
                <div
                  key={index}
                  className={`${style.tab_menu_item} ${
                    shownKey === value && style.active
                  }`}
                  onClick={() => {
                    if (props.dontUsePaths) {
                      setActiveKey(value);
                      props.onTabChange?.(value);
                      return;
                    }
                    // 주소로 움직이는 탭은 이동만 부르고, 켜진 탭은 바뀐 주소에서 정한다(#2605).
                    // 떠날지 묻는 창에서 「취소」하면 주소가 그대로라 편집 화면을 건드리지 않는다.
                    clickedRef.current = value;
                    navigate({ pathname: location.pathname, search: location.search, hash: value }, { replace: true });
                  }}
                >
                  {label}
                  {props.badges?.[value] != null && props.badges[value] > 0 && (
                    <span
                      className={style.tab_badge}
                      title={props.badgeTitles?.[value]}
                      aria-label={props.badgeTitles?.[value]}
                    >
                      {props.badges[value] > 99 ? "99+" : props.badges[value]}
                    </span>
                  )}
                </div>
              );
            })
          }
        </div>
        <div className={style.indicator_container}>
          <div className={style.indicator} id="indicator"></div>
        </div>
      </div>
    );
  };

  return (
    <div className={style.tab}>
      <Header />
      {props.children}
      <div className={style.tab_body}>
        {
          /**
           * display the corresponding item based on the location.hash
           */
          items.find((item) => item.key === shownKey)?.element
        }
      </div>
    </div>
  );
};

export default Tab;
