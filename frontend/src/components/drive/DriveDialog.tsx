/**
 * 자료의 작은 창 틀. 공통 Popup 안에 폭·단추 줄과 키보드 동작(열 때 첫 칸으로, 닫으면 있던 곳으로)을 더한다.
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
    const before = document.activeElement as HTMLElement | null;
    const first =
      ref.current?.querySelector<HTMLElement>("[data-autofocus]") ??
      ref.current?.querySelector<HTMLElement>("input:checked") ??
      ref.current?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();
    return () => before?.focus?.();
  }, []);

  /** Tab이 창 밖으로 나가지 않게 한다. */
  const keepInside = (event: React.KeyboardEvent) => {
    if (event.key !== "Tab") return;
    const stops = Array.from(ref.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    const edge = event.shiftKey ? stops[0] : stops[stops.length - 1];
    if (document.activeElement !== edge) return;
    event.preventDefault();
    (event.shiftKey ? stops[stops.length - 1] : stops[0])?.focus();
  };

  return (
    <Popup title={title} setState={onClose} closeBtn style={{ width: wide ? "640px" : "480px", maxWidth: "100%", minWidth: 0 }} contentScroll>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} className={style.dialog} onKeyDown={keepInside}>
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
