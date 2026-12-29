import { MouseEvent, ReactNode, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Svg from "assets/svg/Svg";
import { useRibbonHost } from "./ribbonHost";
import style from "./ribbon.module.scss";

export type TRibbonTab = {
  id: string;
  label: string;
  /** 탭을 열면 보이는 도구. 없으면 도구 줄이 없다 */
  tools: ReactNode;
  /** 표·도형처럼 고른 것에만 있는 탭 */
  context?: boolean;
};

type TStep = { can: boolean; run: () => void };

type Props = {
  tabs: TRibbonTab[];
  tab: string;
  onTab: (tab: string) => void;
  undo?: TStep;
  redo?: TStep;
  /** 탭 줄의 오른쪽 */
  trail?: ReactNode;
  /** 접어 두었어도 도구를 보인다 */
  open?: boolean;
};

/** 이보다 좁으면 탭과 도구를 한 줄로 */
const NARROW = 640;
const FOLD_KEY = "altsis.editor.ribbonFolded";

const readFolded = () => {
  try {
    return window.localStorage.getItem(FOLD_KEY) === "1";
  } catch {
    return false;
  }
};
const storeFolded = (folded: boolean) => {
  try {
    window.localStorage.setItem(FOLD_KEY, folded ? "1" : "0");
  } catch {
    // 저장소를 못 쓰는 브라우저에서는 이번 화면에서만 접는다
  }
};

/** 도구를 눌러도 문서에서 고른 자리를 잃지 않게 한다. 글을 넣는 칸과 고르는 칸은 제 초점을 가진다. */
const keepSelection = (event: MouseEvent) => {
  if (!(event.target as Element).closest("input, select, textarea")) event.preventDefault();
};

/** 네 모드가 함께 쓰는 도구 줄: 되돌리기와 탭이 윗줄, 고른 탭의 도구가 아랫줄. 휴대폰에서는 한 줄이고 도구를 옆으로 민다. */
const Ribbon = ({ tabs, tab, onTab, undo, redo, trail: own, open = false }: Props) => {
  const { t } = useTranslation("editor");
  const host = useRibbonHost();
  const trail = (own || host.trail) && (
    <span className={style.trail}>
      {own}
      {host.trail}
    </span>
  );
  const box = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  const [folded, setFolded] = useState(readFolded);

  useLayoutEffect(() => {
    const element = box.current;
    if (!element || typeof ResizeObserver === "undefined") return undefined;
    const measure = () => setNarrow(element.clientWidth > 0 && element.clientWidth < NARROW);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const shown = tabs.find(({ id }) => id === tab) ?? tabs[0];
  const fold = (next: boolean) => {
    storeFolded(next);
    setFolded(next);
  };
  const step = (icon: "undo" | "redo", { can, run }: TStep) => (
    <button type="button" className={style.icon} title={t(`c.${icon}`)} aria-label={t(`c.${icon}`)} disabled={!can} onClick={run}>
      <Svg type={icon} width="18px" height="18px" />
    </button>
  );
  const steps = (undo || redo) && (
    <span className={style.steps}>
      {undo && step("undo", undo)}
      {redo && step("redo", redo)}
    </span>
  );
  const tools = shown.tools && (
    <div className={style.tools} role="toolbar" aria-label={shown.label} key={shown.id}>
      {shown.tools}
    </div>
  );

  if (narrow) {
    return (
      <div ref={box} className={style.ribbon} data-narrow="" onMouseDown={keepSelection}>
        <select className={style.chooser} aria-label={t("ribbon.label")} value={shown.id} onChange={(event) => onTab(event.target.value)}>
          {tabs.map(({ id, label }) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        {tools || <span className={style.spacer} />}
        {trail}
        {steps}
      </div>
    );
  }

  const closed = folded && !open;
  return (
    <div ref={box} className={style.ribbon} onMouseDown={keepSelection}>
      <div className={style.head}>
        {steps}
        <div className={style.tabs} role="tablist" aria-label={t("ribbon.label")}>
          {tabs.map(({ id, label, context }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={id === shown.id}
              data-context={context || undefined}
              onClick={() => {
                if (closed) fold(false);
                onTab(id);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <span className={style.spacer} />
        {trail}
        <button
          type="button"
          className={style.icon}
          title={t(closed ? "ribbon.unfold" : "ribbon.fold")}
          aria-label={t(closed ? "ribbon.unfold" : "ribbon.fold")}
          aria-expanded={!closed}
          onClick={() => fold(!closed)}
        >
          <Svg type={closed ? "chevronDown" : "chevronUp"} width="18px" height="18px" />
        </button>
      </div>
      {!closed && tools}
    </div>
  );
};

export default Ribbon;
