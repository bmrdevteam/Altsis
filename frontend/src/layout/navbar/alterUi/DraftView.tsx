import i18n from "i18n";
import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import AnswerIcon from "./answerIcons";
import type { TCardLook } from "./cardTone";
import { ToneIcon, toneClass } from "./ToneCard";
import tone from "./ToneCard.module.scss";
import style from "../Alter.module.scss";
import own from "./DraftView.module.scss";

type Props = {
  /** 옆 칸. 없으면 화면 전체에 연다. */
  host: HTMLElement | null;
  look: TCardLook;
  title: string;
  /** 이름 아래 한 줄 */
  info?: ReactNode;
  ariaLabel: string;
  closeLabel: string;
  /** 머리의 단추들(⋯·넣기) */
  actions?: ReactNode;
  onClose: () => void;
  children: ReactNode;
};

/** 결과의 내용을 보는 곳. 전체 화면의 Alter에서는 대화 옆 칸에, 그 밖에서는 화면 전체에 열린다. 머리와 단추는 늘 위에 붙어 있다. */
const DraftView = ({ host, look, title, info, ariaLabel, closeLabel, actions, onClose, children }: Props) => {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // 옆 칸만 닫는다. 그대로 두면 Alter 전체 화면까지 함께 꺼진다.
      event.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const inside = (
    <>
      <div className={own.bar}>
        <ToneIcon {...look} small />
        <div className={own.barText}>
          <strong>{title}</strong>
          <span role="status">{info}</span>
        </div>
        <div className={own.barActions}>{actions}</div>
        <button type="button" className={`${tone.round} ${own.close}`} onClick={onClose} aria-label={closeLabel} title={closeLabel}>
          <AnswerIcon name="close" />
        </button>
      </div>
      <div className={own.body}>{children}</div>
    </>
  );
  const shell = `${own.view} ${tone.toned} ${toneClass(look.tone)}`;
  if (host) {
    return createPortal(
      <section className={shell} aria-label={ariaLabel}>
        {inside}
      </section>,
      host
    );
  }
  return createPortal(
    <div className={`${style.searchFsRoot} ${own.root}`}>
      <button type="button" className={style.searchFsBackdrop} onClick={onClose} aria-label={i18n.t("alter:ui.close")} />
      <div className={`${style.searchFsPanel} ${own.panel} ${shell}`} role="dialog" aria-modal="true" aria-label={ariaLabel}>
        {inside}
      </div>
    </div>,
    document.body
  );
};

export default DraftView;
