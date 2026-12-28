/** 템플릿 창의 틀: 위쪽에 할 일 단추, 아래에 고를 것. 일하는 동안에는 닫히지 않는다. */
import { FormEvent, ReactNode } from "react";
import Popup from "components/popup/Popup";
import base from "components/template/template.module.scss";

type Props = {
  title: string;
  /** 위쪽 단추 줄. 누를 것이 없으면 비운다 */
  actions?: ReactNode;
  children: ReactNode;
  busy?: boolean;
  wide?: boolean;
  onClose: () => void;
  /** 이름을 적는 창: 위쪽 단추와 Enter가 함께 부른다 */
  onSubmit?: (event: FormEvent) => void;
};

const TemplateDialog = ({ title, actions, children, busy = false, wide, onClose, onSubmit }: Props) => {
  const Frame = onSubmit ? "form" : "div";
  return (
    <Popup
      title={title}
      setState={(open: boolean) => {
        if (!open && !busy) onClose();
      }}
      closeBtn={!busy}
      style={{ width: "100%", maxWidth: wide ? "640px" : "440px" }}
      contentScroll
    >
      <Frame className={base.saveForm} onSubmit={onSubmit}>
        {actions && <div className={base.saveBar}>{actions}</div>}
        {children}
      </Frame>
    </Popup>
  );
};

export default TemplateDialog;
