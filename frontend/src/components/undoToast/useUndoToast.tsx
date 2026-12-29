/**
 * 바꾼 뒤 잠깐 뜨는 알림과 「되돌리기」. 되돌릴 수 있는 일은 먼저 묻는 대신 이것으로 물린다.
 *
 * const { show, toast } = useUndoToast();
 * show("채팅 꺼짐", () => turnOn());   // 되돌릴 수 없는 일이면 두 번째를 비운다
 * return <>{…}{toast}</>;
 */
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import style from "./undoToast.module.scss";

export const UNDO_TOAST_MS = 6000;

type Shown = { id: number; message: string; undo?: () => void };

const useUndoToast = () => {
  const { t } = useTranslation("common");
  const [shown, setShown] = useState<Shown | null>(null);
  /** 마우스를 올리거나 초점이 있는 동안은 닫지 않는다 */
  const [held, setHeld] = useState(false);

  const show = useCallback((message: string, undo?: () => void) => {
    setShown((prev) => ({ id: (prev?.id ?? 0) + 1, message, undo }));
  }, []);

  useEffect(() => {
    if (!shown || held) return;
    const timer = setTimeout(() => setShown(null), UNDO_TOAST_MS);
    return () => clearTimeout(timer);
  }, [shown, held]);

  const close = () => {
    setHeld(false);
    setShown(null);
  };

  const toast = createPortal(
    <div className={style.region} role="status">
      {shown && (
        <div
          key={shown.id}
          className={style.toast}
          onMouseEnter={() => setHeld(true)}
          onMouseLeave={() => setHeld(false)}
          onFocus={() => setHeld(true)}
          onBlur={() => setHeld(false)}
        >
          {shown.message}
          {shown.undo && (
            <button
              type="button"
              onClick={() => {
                const { undo } = shown;
                close();
                undo?.();
              }}
            >
              {t("action.undo")}
            </button>
          )}
        </div>
      )}
    </div>,
    document.body
  );

  return { show, toast };
};

export default useUndoToast;
