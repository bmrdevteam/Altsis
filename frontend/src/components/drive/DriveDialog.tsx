/**
 * 자료의 작은 창 틀. 공통 Popup 안에 폭·단추 줄을 더하고, 열 때 첫 칸에 초점을 둔다.
 */
import { ReactNode, useEffect, useRef } from "react";
import i18n from "i18n";
import Popup from "components/popup/Popup";
import style from "./drive.module.scss";

type Props = {
  title: string;
  children: ReactNode;
  /** 아래 단추 줄 */
  footer: ReactNode;
  onClose: () => void;
  /** 목록을 보이는 넓은 창 */
  wide?: boolean;
};

const FOCUSABLE = 'input, button:not(:disabled), [tabindex="0"]';

const DriveDialog = ({ title, children, footer, onClose, wide }: Props) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const first =
      ref.current?.querySelector<HTMLElement>("[data-autofocus]") ??
      ref.current?.querySelector<HTMLElement>("input:checked") ??
      ref.current?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();
  }, []);

  return (
    <Popup title={title} setState={onClose} closeBtn style={{ width: wide ? "640px" : "480px", maxWidth: "100%", minWidth: 0 }} contentScroll>
      <div ref={ref} className={style.dialog}>
        {children}
        <div className={style.dialogFooter}>{footer}</div>
      </div>
    </Popup>
  );
};

/** 창의 단추 둘: 취소와 할 일. */
export const DialogButtons = ({
  go,
  onGo,
  onCancel,
  cancel = i18n.t("boards:drive.name.cancel"),
  disabled,
}: {
  go: string;
  onGo?: () => void;
  onCancel: () => void;
  cancel?: string;
  disabled?: boolean;
}) => (
  <>
    <button type="button" className={style.button} onClick={onCancel}>
      {cancel}
    </button>
    <button type={onGo ? "button" : "submit"} className={style.buttonMain} onClick={onGo} disabled={disabled}>
      {go}
    </button>
  </>
);

export default DriveDialog;
