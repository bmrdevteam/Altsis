import i18n from "i18n";
import { ReactNode } from "react";
import Svg from "assets/svg/Svg";
import style from "./chatUi.module.scss";
import { ExpandPanelIcon, FullscreenIcon } from "./PanelIcons";

type Props = {
  title: ReactNode;
  subtitle?: ReactNode;
  leading?: ReactNode;
  onBack?: () => void;
  backDisabled?: boolean;
  actions?: ReactNode;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  /** 화면 전체로 보기 */
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onClose?: () => void;
  closeTitle?: string;
};

const ChatPanelHeader = ({
  title,
  subtitle,
  leading,
  onBack,
  backDisabled,
  actions,
  isExpanded = false,
  onToggleExpand,
  isFullscreen = false,
  onToggleFullscreen,
  onClose,
  closeTitle = i18n.t("common:msgr.close"),
}: Props) => (
  <div className={style.header}>
    <div className={style.titleArea}>
      {onBack && (
        <button
          type="button"
          className={style.iconBtn}
          onClick={onBack}
          disabled={backDisabled}
          aria-label={i18n.t("common:msgr.toList")}
          title={i18n.t("common:msgr.toList")}
        >
          <Svg
            type="arrowLeft"
            width="16px"
            height="16px"
            style={{ fill: "var(--accent-1)" }}
          />
        </button>
      )}
      {leading}
      <div className={style.titleInfo}>
        <h3 className={style.title}>{title}</h3>
        {subtitle ? <span className={style.subtitle}>{subtitle}</span> : null}
      </div>
    </div>
    <div className={style.headerActions}>
      {actions}
      {onToggleExpand && (
        <button
          type="button"
          className={`${style.iconBtn} ${style.labeledBtn}`}
          onClick={onToggleExpand}
          aria-label={isExpanded ? i18n.t("common:msgr.smaller") : i18n.t("common:msgr.larger")}
          title={isExpanded ? i18n.t("common:msgr.smaller") : i18n.t("common:msgr.larger")}
        >
          <ExpandPanelIcon expanded={isExpanded} />
          <span className={style.btnLabel}>{isExpanded ? i18n.t("common:msgr.small") : i18n.t("common:msgr.large")}</span>
        </button>
      )}
      {onToggleFullscreen && (
        <button
          type="button"
          className={`${style.iconBtn} ${style.labeledBtn} ${style.fullscreenBtn}`}
          onClick={onToggleFullscreen}
          aria-label={isFullscreen ? i18n.t("common:msgr.exitFull") : i18n.t("common:msgr.enterFull")}
          title={isFullscreen ? i18n.t("common:msgr.exitFull") : i18n.t("common:msgr.enterFull")}
        >
          <FullscreenIcon active={isFullscreen} />
          <span className={style.btnLabel}>{isFullscreen ? i18n.t("common:msgr.fullOff") : i18n.t("common:msgr.full")}</span>
        </button>
      )}
      {onClose && (
        <button
          type="button"
          className={style.iconBtn}
          onClick={onClose}
          aria-label={i18n.t("common:msgr.close")}
          title={closeTitle}
        >
          <Svg type="x" width="16px" height="16px" />
        </button>
      )}
    </div>
  </div>
);

export default ChatPanelHeader;
