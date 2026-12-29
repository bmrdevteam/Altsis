/**
 * 지우기처럼 되돌릴 수 없는 일 앞에서 패널 위에 띄우는 확인창(#1343).
 *
 * window.confirm은 브라우저가 대화상자를 막아 두면(「이 페이지의 대화상자 그만 보기」, 자동화 브라우저) 아무것도 띄우지 않고
 * 바로 false를 돌려준다. 그래서 대화 삭제 메뉴·「선택 삭제」를 눌러도 메뉴만 닫히고 아무 일도 일어나지 않았다.
 * 확인창을 화면 안의 요소로 그려 브라우저 설정과 상관없이 늘 보이게 한다.
 */
import i18n from "i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import style from "./AskConfirm.module.scss";

type Pending = { message: string; confirmLabel: string; resolve: (ok: boolean) => void };

export const useAskConfirm = () => {
  const [pending, setPending] = useState<Pending | null>(null);
  const current = useRef<Pending | null>(null);

  /** 확인창을 띄우고 누른 단추로 끝나는 약속. 이미 떠 있던 창은 취소로 닫는다. */
  const ask = useCallback(
    (message: string, confirmLabel = i18n.t("alter:ui.delete")) =>
      new Promise<boolean>((resolve) => {
        current.current?.resolve(false);
        const next = { message, confirmLabel, resolve };
        current.current = next;
        setPending(next);
      }),
    []
  );

  const close = useCallback((ok: boolean) => {
    current.current?.resolve(ok);
    current.current = null;
    setPending(null);
  }, []);

  // 패널이 닫히면 기다리던 쪽은 취소로 끝난다.
  useEffect(() => () => current.current?.resolve(false), []);

  useEffect(() => {
    if (!pending) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pending, close]);

  const dialog = pending
    ? createPortal(
        <div className={style.backdrop} role="presentation" onClick={() => close(false)}>
          <div
            className={style.dialog}
            role="alertdialog"
            aria-modal="true"
            aria-label={i18n.t("alter:ui.confirm")}
            onClick={(event) => event.stopPropagation()}
          >
            <p className={style.message}>{pending.message}</p>
            <div className={style.actions}>
              {/* 실수로 Enter를 눌러도 지워지지 않게 처음 초점은 취소에 둔다. */}
              <button type="button" className={style.cancel} autoFocus onClick={() => close(false)}>
                {i18n.t("alter:ui.cancel")}
              </button>
              <button type="button" className={style.confirm} onClick={() => close(true)}>
                {pending.confirmLabel}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )
    : null;

  return { ask, dialog };
};
