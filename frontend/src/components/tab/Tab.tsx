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
import { CSSProperties, KeyboardEvent, ReactNode, useId } from "react";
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

  const hasHeaderStart = props.headerStart != null;
  const tabsetId = useId();
  const shown = items.find((item) => item.key === shownKey);
  const choose = (key: string) => (shownKey === key && props.onTabReselect ? props.onTabReselect(key) : select(key));

  /** 화살표·Home·End는 초점만 옮기고, 고르는 것은 Enter·스페이스다(주소와 화면이 지나칠 때마다 바뀌지 않게). */
  const onTabKeyDown = (event: KeyboardEvent<HTMLDivElement>, key: string) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      choose(key);
      return;
    }
    const tabs = Array.from(event.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role="tab"]') ?? []);
    const at = tabs.indexOf(event.currentTarget);
    const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: -1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    tabs.at(next % tabs.length)?.focus();
  };

  // 머리를 안쪽 컴포넌트로 두지 않는다: 그릴 때마다 새 컴포넌트가 되어 통째로 다시 마운트되고 초점이 사라진다.
  const header = (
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
        role="tablist"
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
        {items.map(({ key, label }, index) => {
          const badge = props.badges?.[key] ?? 0;
          return (
            <div
              key={key}
              id={`${tabsetId}-${index}`}
              role="tab"
              aria-selected={shownKey === key}
              tabIndex={shownKey === key ? 0 : -1}
              className={`${style.tab_menu_item} ${shownKey === key ? style.active : ""}`}
              onClick={() => choose(key)}
              onKeyDown={(event) => onTabKeyDown(event, key)}
            >
              {label}
              {badge > 0 && (
                <span
                  className={style.tab_badge}
                  title={props.badgeTitles?.[key]}
                  aria-label={props.badgeTitles?.[key]}
                >
                  {badge > 99 ? "99+" : badge}
                </span>
              )}
            </div>
          );
        })}
      </div>
      <div className={style.indicator_container}>
        <div className={style.indicator} id="indicator"></div>
      </div>
    </div>
  );

  return (
    <div className={style.tab}>
      {header}
      {props.children}
      <div className={style.tab_body} role="tabpanel" aria-labelledby={shown && `${tabsetId}-${items.indexOf(shown)}`}>
        {
          /**
           * display the corresponding item based on the location.hash
           */
          shown?.element
        }
      </div>
    </div>
  );
};

export default Tab;
