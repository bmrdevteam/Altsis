import { ReactNode } from "react";
import style from "style/pages/settings/settings.module.scss";

/** 쓰는 카드(새 기억·스킬·루틴)의 머리: 왼쪽에 제목, 오른쪽에 저장·취소. 긴 카드에서도 실행 단추가 먼저 보인다. */
const FormCardHead = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className={style.form_head}>
    <span className={style.form_title}>{title}</span>
    <div className={style.routine_actions}>{children}</div>
  </div>
);

export default FormCardHead;
