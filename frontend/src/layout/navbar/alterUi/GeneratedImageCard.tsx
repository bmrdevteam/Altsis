import i18n from "i18n";
import { useState } from "react";
import { createPortal } from "react-dom";
import AnswerIcon from "./answerIcons";
import ToneCard, { toneClass } from "./ToneCard";
import tone from "./ToneCard.module.scss";
import style from "../Alter.module.scss";

type Props = { url: string; alt: string };

/** 내려받을 파일 이름. 파일 이름에 쓸 수 없는 문자는 뺀다. */
export const imageFileName = (alt: string, url: string) => {
  const ext = (/\.(png|jpe?g|webp|gif)(\?|$)/i.exec(url)?.[1] || "png").toLowerCase();
  const base = String(alt || i18n.t("alter:image.generated"))
    .replace(/[\\/:*?"<>|#&'%]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
  return `${base || i18n.t("alter:image.generated")}.${ext}`;
};

/**
 * 에이전트가 만든 그림. 누르면 크게 보고 내려받을 수 있다.
 * 파일 저장소가 다른 주소라 바로 받지 못하면 새 탭으로 연다(길게 눌러 저장).
 */
const GeneratedImageCard = ({ url, alt }: Props) => {
  const [open, setOpen] = useState(false);

  const download = async () => {
    try {
      const res = await fetch(url, { mode: "cors" });
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      const href = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = href;
      a.download = imageFileName(alt, url);
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
    } catch {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <ToneCard
      tone="web"
      icon="image"
      title={alt}
      ariaLabel={alt}
      actions={
        <button type="button" className={tone.round} aria-label={i18n.t("alter:ui.download")} title={i18n.t("alter:ui.download")} onClick={download}>
          <AnswerIcon name="download" />
        </button>
      }
    >
      <button type="button" className={style.imageCardPreview} onClick={() => setOpen(true)} aria-label={i18n.t("alter:image.enlargeNamed", { alt })}>
        <img src={url} alt={alt} className={style.imageCardImg} />
      </button>
      {open && typeof document !== "undefined"
        ? createPortal(
            <div className={style.searchFsRoot}>
              <button type="button" className={style.searchFsBackdrop} onClick={() => setOpen(false)} aria-label={i18n.t("alter:ui.close")} />
              <div className={style.imageFsPanel} role="dialog" aria-modal="true" aria-label={i18n.t("alter:image.enlargeNamed", { alt })}>
                <img src={url} alt={alt} className={style.imageFsImg} />
                <div className={`${style.imageFsActions} ${tone.toned} ${toneClass("web")}`}>
                  <button type="button" className={tone.soft} onClick={download}>
                    {i18n.t("alter:ui.download")}
                  </button>
                  <button type="button" className={tone.soft} onClick={() => setOpen(false)}>
                    {i18n.t("alter:ui.close")}
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}
    </ToneCard>
  );
};

export default GeneratedImageCard;
