/** 학생이 AI와 이야기하는 입력 칸 바로 위의 주의 한 줄. 활동 챗봇과 학생 모드 Alter가 함께 쓴다. */
import { useTranslation } from "react-i18next";
import style from "./StudentAiCare.module.scss";

const StudentAiCare = () => {
  const { t } = useTranslation("alter");
  return <p className={style.care}>{t("panel.studentCare")}</p>;
};

export default StudentAiCare;
