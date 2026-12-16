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
  closeTitle = "닫기",
}: Props) => (
  <div className={style.header}>
    <div className={style.titleArea}>
      {onBack && (
        <button
          type="button"
          className={style.iconBtn}
          onClick={onBack}
          disabled={backDisabled}
          aria-label="목록으로"
          title="목록으로"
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
          aria-label={isExpanded ? "작게 보기" : "크게 보기"}
          title={isExpanded ? "작게 보기" : "크게 보기"}
        >
          <ExpandPanelIcon expanded={isExpanded} />
          <span className={style.btnLabel}>{isExpanded ? "작게" : "크게"}</span>
        </button>
      )}
      {onToggleFullscreen && (
        <button
          type="button"
          className={`${style.iconBtn} ${style.labeledBtn} ${style.fullscreenBtn}`}
          onClick={onToggleFullscreen}
          aria-label={isFullscreen ? "전체 화면 끝내기" : "전체 화면으로 보기"}
          title={isFullscreen ? "전체 화면 끝내기" : "전체 화면으로 보기"}
        >
          <FullscreenIcon active={isFullscreen} />
          <span className={style.btnLabel}>{isFullscreen ? "전체 화면 끄기" : "전체 화면"}</span>
        </button>
      )}
      {onClose && (
        <button
          type="button"
          className={style.iconBtn}
          onClick={onClose}
          aria-label="닫기"
          title={closeTitle}
        >
          <Svg type="x" width="16px" height="16px" />
        </button>
      )}
    </div>
  </div>
);

export default ChatPanelHeader;
