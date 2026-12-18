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
      aria-label={title ? `${title} 전체 보기` : "전체 보기"}
      onClick={onClose}
    >
      <iframe
        {...(embedType === "url" ? { src: content } : { srcDoc: lockEmbedDoc(content) })}
        sandbox={CANVAS_IFRAME_SANDBOX}
        title={title || "캔버스 전체 보기"}
        onClick={(e) => e.stopPropagation()}
      />
      <button
        type="button"
        className={style.embedFullscreenClose}
        onClick={onClose}
        title="닫기 (ESC)"
        aria-label="전체 보기 닫기"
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
