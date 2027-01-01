import { getDeadlineRemainingLabel, isDeadlineUrgent } from "./activityDeadline";
import style from "./altBoard.module.scss";

/** 「마감 1일 남음」. 활동 목록·할 일·응답 화면 머리가 같은 표시를 쓴다. 마감이 없거나 지났으면 없다. */
const DeadlineLabel = ({ closeAt }: { closeAt?: string | null }) => {
  const label = getDeadlineRemainingLabel(closeAt);
  return label ? <span className={isDeadlineUrgent(closeAt) ? style.deadlineUrgent : undefined}>{label}</span> : null;
};

export default DeadlineLabel;
