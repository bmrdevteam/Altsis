import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { FILE_LIMIT_BYTES } from "components/drive/driveView";
import { blank, HEIGHT, sendThumb, WIDTH } from "components/drive/file/imageThumb";
import SaveToDrive from "components/drive/SaveToDrive";
import VideoPlayer from "components/videoPlayer/VideoPlayer";
import type { TDriveItem } from "types/drive";
import type { TFilm } from "./film";
import { extensionOf } from "./videoFormat";
import style from "./record.module.scss";

/** 드라이브의 작은 그림. 없으면 종류 그림이 보이므로 못 만들어도 저장은 끝난 것이다 */
const sendCover = async (item: TDriveItem, cover: HTMLCanvasElement) => {
  try {
    const { canvas, context } = blank();
    const height = (WIDTH * cover.height) / cover.width;
    context.drawImage(cover, 0, (HEIGHT - height) / 2, WIDTH, height);
    await sendThumb(item, canvas);
  } catch (error) {
    console.warn("DRIVE_THUMB", error);
  }
};

type Props = {
  film: TFilm;
  /** 발표의 제목. 없으면 빈 글 */
  title: string;
  onClose: () => void;
};

/** 마친 영상을 다시 보고 저장한다 */
const RecordResult = ({ film: { blob, cover }, title, onClose }: Props) => {
  const { t } = useTranslation("editor");
  const first = t("slides.record.fileName", { title: title || t("mode.slides") });
  const [name, setName] = useState(first);
  const [url, setUrl] = useState("");
  /** 드라이브나 기기에 남겼다 */
  const [kept, setKept] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const made = URL.createObjectURL(blob);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [blob]);

  const fileName = () => `${name.trim() || first}.${extensionOf(blob.type)}`;
  const download = () => {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName();
    anchor.click();
    setKept(true);
  };
  return (
    <div className={style.veil}>
      <div className={style.result} role="dialog" aria-modal aria-label={t("slides.record.result")}>
        {url && <VideoPlayer src={url} preload="auto" />}
        <div className={style.form}>
          <input aria-label={t("slides.record.fileLabel")} value={name} readOnly={saved} onChange={(event) => setName(event.target.value)} />
          {blob.size > FILE_LIMIT_BYTES && <p>{t("slides.record.tooBig")}</p>}
          <div className={style.buttons}>
            <button
              type="button"
              className={style.button}
              onClick={({ currentTarget }) => {
                // 발표자 화면에 떠 있으면 그 창이 묻는다
                if (kept || currentTarget.ownerDocument.defaultView?.confirm(t("slides.record.dropConfirm"))) onClose();
              }}
            >
              {t(kept ? "slides.record.close" : "slides.record.drop")}
            </button>
            <span />
            <button type="button" className={style.button} onClick={download}>
              {t("slides.record.download")}
            </button>
            {blob.size <= FILE_LIMIT_BYTES && (
              <SaveToDrive
                className={style.main}
                make={async () => new File([blob], fileName(), { type: blob.type })}
                onSaved={(item) => {
                  setKept(true);
                  setSaved(true);
                  void sendCover(item, cover);
                }}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default RecordResult;
