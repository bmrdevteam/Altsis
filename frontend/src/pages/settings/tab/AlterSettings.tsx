/**
 * 설정 › Alter: 기억·스킬·예약 실행·구글 연결·AI 앱 연결을 한 화면에서 칸으로 나눠 보여 준다.
 * 칸마다 주소(?tab=memory 등)가 따로 있어 바로 열 수 있다.
 */
import i18n from "i18n";
import { KeyboardEvent, ReactNode, useRef } from "react";
import Svg from "assets/svg/Svg";
import style from "style/pages/settings/settings.module.scss";
import { ALTER_TABS, AlterTab } from "../settingsTab";

export const alterTabLabel = (tab: AlterTab) => i18n.t(`settings:alterTab.${tab}` as const);

const alterTabHint = (tab: AlterTab) => i18n.t(`settings:alterTabHint.${tab}` as const);

type Props = {
  active: AlterTab;
  onSelect: (tab: AlterTab) => void;
  children: ReactNode;
};

const AlterSettings = ({ active, onSelect, children }: Props) => {
  const tabRefs = useRef<Partial<Record<AlterTab, HTMLButtonElement | null>>>(
    {},
  );

  // 탭 목록 안에서는 화살표·Home·End로 옮겨 다닌다(WAI-ARIA tabs).
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = ALTER_TABS.indexOf(active);
    const last = ALTER_TABS.length - 1;
    const next =
      event.key === "ArrowRight"
        ? index === last
          ? 0
          : index + 1
        : event.key === "ArrowLeft"
          ? index === 0
            ? last
            : index - 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : -1;
    if (next < 0) return;
    event.preventDefault();
    const tab = ALTER_TABS[next];
    onSelect(tab);
    tabRefs.current[tab]?.focus();
  };

  return (
    <div className={`${style.settings_container} ${style.alter_settings}`}>
      <header className={style.alter_header}>
        <span className={style.alter_mark} aria-hidden>
          <Svg type="sparkle" width="22px" height="22px" />
        </span>
        <div>
          <h1 className={style.alter_title}>Alter</h1>
          <p className={style.alter_lead}>
            {i18n.t("settings:alter.lead")}
          </p>
        </div>
      </header>

      <div
        className={style.alter_tabs}
        role="tablist"
        aria-label={i18n.t("settings:alter.tabsAria")}
        onKeyDown={onKeyDown}
      >
        {ALTER_TABS.map((tab) => {
          const selected = tab === active;
          return (
            <button
              key={tab}
              ref={(el) => {
                tabRefs.current[tab] = el;
              }}
              id={`alter-tab-${tab}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls="alter-panel"
              tabIndex={selected ? 0 : -1}
              title={alterTabHint(tab)}
              className={`${style.alter_tab} ${
                selected ? style.alter_tab_active : ""
              }`}
              onClick={() => onSelect(tab)}
            >
              {alterTabLabel(tab)}
            </button>
          );
        })}
      </div>

      <section
        id="alter-panel"
        role="tabpanel"
        aria-labelledby={`alter-tab-${active}`}
        className={style.alter_panel}
      >
        {children}
      </section>
    </div>
  );
};

export default AlterSettings;
