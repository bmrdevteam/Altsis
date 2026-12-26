import i18n from "i18n";
import { useAlterOptional } from "contexts/alterContext";
import { useAuth } from "contexts/authContext";
import AlterStarIcon from "layout/navbar/AlterStarIcon";
import { canShowAlter, isAlterStudent } from "../formAiPermission";
import style from "./editorField.module.scss";

/** 창이 상단바를 가리므로 창 안에서 Alter를 연다. 발표·시트 초안을 쓸 수 없는 학생에게는 두지 않는다. */
const SourceAlterButton = () => {
  const alter = useAlterOptional();
  const { currentSchool, currentSeason, currentRegistration, currentUser } = useAuth();
  const who = { role: currentRegistration?.role, auth: currentUser?.auth, userId: currentUser?._id, user: currentUser, schoolId: currentSchool?._id };
  if (!alter || currentUser?.isParent || isAlterStudent(who) || !canShowAlter(currentSchool, currentSeason, who)) return null;
  return (
    <button type="button" className={style.alter} onClick={alter.toggle} title="Alter" aria-label={i18n.t("common:msgr.alterOpen")} aria-expanded={alter.isOpen}>
      <AlterStarIcon size={20} state={alter.isWorking ? "working" : "idle"} />
    </button>
  );
};

export default SourceAlterButton;
