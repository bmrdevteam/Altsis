import i18n from "i18n";
import { useAlter } from "contexts/alterContext";
import useAlterEnabled from "hooks/useAlterEnabled";
import AlterPanel from "./AlterPanel";
import AlterStarIcon from "./AlterStarIcon";
import ChatPortal from "./chatUi/ChatPortal";
import useNavbarPanel from "./useNavbarPanel";
import style from "./Alter.module.scss";

const Alter = () => {
  const {
    isOpen,
    isWorking,
    hasBackgroundResult,
    toggle,
    close,
  } = useAlter();

  const enabled = useAlterEnabled();
  useNavbarPanel("alter", isOpen, () => close());

  if (!enabled) return null;

  return (
    <div className={style.alterRoot}>
      <button
        type="button"
        className={style.iconBtn}
        onClick={toggle}
        title={
          isWorking
            ? i18n.t("common:msgr.alterWorking")
            : hasBackgroundResult
              ? i18n.t("common:msgr.alterNew")
              : "Alter"
        }
        aria-label={
          isWorking
            ? i18n.t("common:msgr.alterOpenWorking")
            : hasBackgroundResult
              ? i18n.t("common:msgr.alterOpenNew")
              : i18n.t("common:msgr.alterOpen")
        }
        aria-expanded={isOpen}
      >
        <AlterStarIcon size={20} state={isWorking ? "working" : "idle"} />
        {hasBackgroundResult && !isWorking && <span className={style.newDot} aria-hidden />}
      </button>
      {/* 휴대폰에서는 위 막대가 쌓이는 층이라, 그 안에 두면 화면 가득 연 자료 파일 뒤에 깔린다. body로 옮겨 그린다. */}
      <ChatPortal>
        {/* 닫아도 언마운트하지 않아 진행 중 fetch/SSE가 끊기지 않음 */}
        <div
          className={`${style.panelHost} ${isOpen ? "" : style.panelHostHidden}`}
          aria-hidden={!isOpen}
          data-alter-skip
        >
          <AlterPanel onClose={close} />
        </div>
      </ChatPortal>
    </div>
  );
};

export default Alter;
