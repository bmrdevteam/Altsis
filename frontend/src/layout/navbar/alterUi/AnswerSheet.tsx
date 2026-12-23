import i18n from "i18n";
import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import AnswerActions from "./AnswerActions";
import AnswerIcon from "./answerIcons";
import { printAnswer } from "./answerExport";
import style from "./AnswerActions.module.scss";

type Props = {
  title: string;
  meta: string;
  /** 정리한 답 글. 맨 아래 복사·받기가 이 글로 파일을 만든다. */
  content: string;
  copyOnly?: boolean;
  /** 열자마자 인쇄 창을 띄운다(대화의 메뉴에서 「PDF로 저장」을 고른 경우). */
  autoPrint?: boolean;
  /** 그린 답 본문 */
  children: ReactNode;
  onClose: () => void;
};

/**
 * 결과 카드를 누르면 아래에서 올라오는 전체 보기. 위는 제목, 가운데는 답 전체, 맨 아래는 늘 보이는 복사·받기.
 * 뒤를 누르거나 Esc·닫기로 닫고, 닫으면 카드로 포커스를 돌린다. 열려 있는 동안 뒤 화면은 스크롤하지 않는다.
 */
export const AnswerSheet = ({ title, meta, content, copyOnly, autoPrint, children, onClose }: Props) => {
  const bodyRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const returnTo = useRef<Element | null>(typeof document !== "undefined" ? document.activeElement : null);
  const closeFn = useRef(onClose);
  closeFn.current = onClose;

  useEffect(() => {
    closeRef.current?.focus();
    const back = returnTo.current;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeFn.current();
    };
    window.addEventListener("keydown", onKey);
    // 본문이 그려진 다음 틀에 인쇄한다.
    const printFrame = autoPrint ? window.requestAnimationFrame(() => printAnswer(bodyRef.current, content)) : 0;
    return () => {
      if (printFrame) window.cancelAnimationFrame(printFrame);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      if (back instanceof HTMLElement && back.isConnected) back.focus();
    };
    // 열 때 한 번만: 포커스·스크롤 잠금·인쇄. 닫기는 closeFn으로 늘 최신 것을 부른다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (typeof document === "undefined") return null;
  return createPortal(
    <div className={style.sheetLayer}>
      <button type="button" className={style.sheetBackdrop} aria-label={i18n.t("alter:ui.close")} tabIndex={-1} onClick={onClose} />
      <div className={style.sheet} role="dialog" aria-modal="true" aria-label={title}>
        <div className={style.sheetHandle} aria-hidden />
        <div className={style.sheetHead}>
          <span className={style.cardIcon} aria-hidden>
            <AnswerIcon name="file" />
          </span>
          <div className={style.cardText}>
            <div className={style.sheetTitle}>{title}</div>
            <div className={style.cardMeta}>{meta}</div>
          </div>
          <button type="button" ref={closeRef} className={style.iconBtn} onClick={onClose} aria-label={i18n.t("alter:ui.close")}>
            <AnswerIcon name="close" />
          </button>
        </div>
        <div className={style.sheetBody}>
          <div ref={bodyRef}>{children}</div>
        </div>
        <div className={style.sheetFoot}>
          <AnswerActions content={content} bodyRef={bodyRef} copyOnly={copyOnly} />
        </div>
      </div>
    </div>,
    document.body
  );
};

export default AnswerSheet;
