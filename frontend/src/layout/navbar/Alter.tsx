import { useEffect } from "react";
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
    setAvailable,
  } = useAlter();

  const aiEnabled = canShowAlter(currentSchool, currentSeason, {
    role: currentRegistration?.role,
    auth: currentUser?.auth,
    userId: currentUser?._id,
    user: currentUser,
    schoolId: currentSchool?._id,
  });

  // 팝업이 화면을 덮어도 Alter를 열 수 있게, 열 수 있는지를 알린다(#965).
  useEffect(() => {
    setAvailable(!!aiEnabled);
    return () => setAvailable(false);
  }, [aiEnabled, setAvailable]);

  if (!aiEnabled) return null;

  return (
    <div className={style.alterRoot}>
      <button
        type="button"
        className={style.iconBtn}
        onClick={toggle}
        title={
          isWorking
            ? "Alter (작업 진행 중)"
            : hasBackgroundResult
              ? "Alter (새 결과)"
              : "Alter"
        }
        aria-label={
          isWorking
            ? "Alter 열기 (작업 진행 중)"
            : hasBackgroundResult
              ? "Alter 열기 (새 결과)"
              : "Alter 열기"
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
