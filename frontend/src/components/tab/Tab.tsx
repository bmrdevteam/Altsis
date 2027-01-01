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
import { CSSProperties, ReactNode } from "react";
import { useTheme } from "contexts/themeContext";
import style from "./tab.module.scss";
import { TabItemsInput, normalizeTabItems } from "./tabItems";
import useTabHash from "./useTabHash";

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
  /** 이미 켜진 탭을 다시 눌렀을 때(그 탭의 첫 화면으로 돌아갈 때 쓴다) */
  onTabReselect?: (tabKey: string) => void;
  /** 탭 헤더 왼쪽에 붙는 콘텐츠 (예: 프로필) */
  headerStart?: ReactNode;
}) => {
  const { designStyle } = useTheme();
  const items = normalizeTabItems(props.items);
  const { shownKey, select } = useTabHash(items, props);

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
                  onClick={() => (shownKey === value && props.onTabReselect ? props.onTabReselect(value) : select(value))}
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
