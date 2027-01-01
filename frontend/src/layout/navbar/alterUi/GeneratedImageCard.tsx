import i18n from "i18n";
import { useState } from "react";
import { createPortal } from "react-dom";
import useEscapeLayer from "components/popup/useEscapeLayer";
import { itemPath } from "components/drive/driveView";
import useDriveEnabled from "components/drive/useDriveEnabled";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { useAppNavigate } from "hooks/useAppNavigate";
import { accountSession } from "utils/accountStorage";
import AnswerIcon from "./answerIcons";
import { imageFile, saveImageToDrive, type TGeneratedImage } from "./generatedImageFile";
import ToneCard, { toneClass } from "./ToneCard";
import tone from "./ToneCard.module.scss";
import style from "../Alter.module.scss";

type Props = TGeneratedImage & {
  /** 열린 발표에 넣는다. 발표를 고치는 화면이 아니면 없다. */
  onInsert?: (file: File) => Promise<boolean>;
  /** 같은 설명으로 다시 그린다. 마지막 그림에만 있다. */
  onAgain?: () => void;
};

/** 이 탭에서 이 그림을 어디에 저장했는지. 창을 닫았다 열어도 「드라이브에 저장」으로 돌아가 같은 파일을 또 만들지 않게 한다. */
const savedKey = (fileKey = "") => `alter.image.saved:${fileKey}`;

const SaveImage = (image: TGeneratedImage) => {
  const navigate = useAppNavigate();
  const [savedId, setSavedId] = useState(() => accountSession.getItem(savedKey(image.fileKey)) || "");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const { id } = await saveImageToDrive(image);
      accountSession.setItem(savedKey(image.fileKey), id);
      setSavedId(id);
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };
  return savedId ? (
    <button type="button" className={tone.soft} onClick={() => navigate(itemPath(savedId))}>
      {i18n.t("boards:drive.save.open")}
    </button>
  ) : (
    <button type="button" className={tone.soft} disabled={busy} onClick={() => void save()}>
      {i18n.t(busy ? "boards:drive.save.saving" : "boards:drive.save.go")}
    </button>
  );
};

/** 에이전트가 만든 그림. 누르면 크게 보고, 내려받거나 발표와 드라이브에 옮긴다. */
const GeneratedImageCard = ({ url, alt, fileKey, onInsert, onAgain }: Props) => {
  const [open, setOpen] = useState(false);
  useEscapeLayer(() => setOpen(false), open);
  const [placing, setPlacing] = useState<"" | "busy" | "done">("");
  const canSave = useDriveEnabled() && !!fileKey;

  const download = async () => {
    try {
      const file = await imageFile({ url, alt, fileKey });
      const href = URL.createObjectURL(file);
      const a = document.createElement("a");
      a.href = href;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
    } catch {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  };
  const insert = async () => {
    setPlacing("busy");
    const placed = await imageFile({ url, alt, fileKey }).then((file) => onInsert?.(file), () => false);
    setPlacing(placed ? "done" : "");
    if (!placed) alert(i18n.t("alter:image.notInserted"));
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
      {onInsert || canSave || onAgain ? (
        <div className={`${style.imageCardActions} ${tone.toned} ${toneClass("web")}`}>
          {onInsert ? (
            <button type="button" className={tone.soft} disabled={placing === "busy"} onClick={() => void insert()}>
              {i18n.t(placing === "done" ? "alter:apply.again" : "alter:image.insert")}
            </button>
          ) : null}
          {canSave ? <SaveImage url={url} alt={alt} fileKey={fileKey} /> : null}
          {onAgain ? (
            <button type="button" className={tone.soft} onClick={onAgain}>
              {i18n.t("alter:image.again")}
            </button>
          ) : null}
        </div>
      ) : null}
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
