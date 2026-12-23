import i18n from "i18n";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import style from "../markdown.module.scss";
import { CANVAS_IFRAME_SANDBOX } from "./canvasModel";
import { lockEmbedDoc } from "./sandboxCsp";
import { CloseIcon } from "./embedIcons";

type Props = {
  embedType: "code" | "url";
  /** code면 srcdoc, url이면 주소 */
  content: string;
  title?: string;
  onClose: () => void;
};

/** 캔버스·URL 임베드 전체 보기 (뷰어와 에디터의 URL 임베드 공용) */
const EmbedFullscreenOverlay = ({ embedType, content, title, onClose }: Props) => {
  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onEsc);
    return () => document.removeEventListener("keydown", onEsc);
  }, [onClose]);

  return createPortal(
    <div
      className={style.embedFullscreenOverlay}
      role="dialog"
      aria-modal="true"
      aria-label={title ? i18n.t("editor:viewer.fullViewOf", { title }) : i18n.t("editor:viewer.fullView")}
      onClick={onClose}
    >
      <iframe
        {...(embedType === "url" ? { src: content } : { srcDoc: lockEmbedDoc(content) })}
        sandbox={CANVAS_IFRAME_SANDBOX}
        title={title || i18n.t("editor:canvas.fullView")}
        onClick={(e) => e.stopPropagation()}
      />
      <button
        type="button"
        className={style.embedFullscreenClose}
        onClick={onClose}
        title={i18n.t("editor:canvas.closeEsc")}
        aria-label={i18n.t("editor:canvas.closeFullView")}
        // eslint-disable-next-line jsx-a11y/no-autofocus
        autoFocus
      >
        <CloseIcon />
      </button>
    </div>,
    document.body
  );
};

export default EmbedFullscreenOverlay;
