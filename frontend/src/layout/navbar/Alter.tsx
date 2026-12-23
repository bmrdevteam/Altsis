import i18n from "i18n";
import { useAuth } from "contexts/authContext";
import { useAlter } from "contexts/alterContext";
import { canShowAlter } from "pages/boards/altBoard/formAiPermission";
import AlterPanel from "./AlterPanel";
import AlterStarIcon from "./AlterStarIcon";
import style from "./Alter.module.scss";

const Alter = () => {
  const { currentSchool, currentSeason, currentRegistration, currentUser } =
    useAuth();
  const {
    isOpen,
    isWorking,
    hasBackgroundResult,
    toggle,
    close,
  } = useAlter();

  const aiEnabled = canShowAlter(currentSchool, currentSeason, {
    role: currentRegistration?.role,
    auth: currentUser?.auth,
    userId: currentUser?._id,
    user: currentUser,
    schoolId: currentSchool?._id,
  });

  if (!aiEnabled || currentUser?.isParent) return null;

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
      </button>
      {/* 닫아도 언마운트하지 않아 진행 중 fetch/SSE가 끊기지 않음 */}
      <div
        className={isOpen ? undefined : style.panelHostHidden}
        aria-hidden={!isOpen}
      >
        <AlterPanel onClose={close} />
      </div>
    </div>
  );
};

export default Alter;
