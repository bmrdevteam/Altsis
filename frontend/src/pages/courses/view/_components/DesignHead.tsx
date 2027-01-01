/** 수업을 열고 고치는 화면의 머리 줄: 제목과 실행 단추. 긴 강의계획서를 쓰는 동안에도 위에 붙어 있다. */
import { ReactNode } from "react";
import i18n from "i18n";
import { PanelButton } from "components/panel/Panel";
import style from "./designHead.module.scss";

type Props = {
  title: string;
  submitLabel: string;
  onSubmit: () => void;
  onCancel: () => void;
  /** 실행 단추 앞에 두는 것 */
  children?: ReactNode;
};

const DesignHead = ({ title, submitLabel, onSubmit, onCancel, children }: Props) => (
  <div className={style.head}>
    <h2>{title}</h2>
    {children}
    <PanelButton onClick={onCancel}>{i18n.t("courses:c.cancel")}</PanelButton>
    <PanelButton kind="primary" onClick={onSubmit}>
      {submitLabel}
    </PanelButton>
  </div>
);

export default DesignHead;
