import i18n from "i18n";
import { useEffect, useState } from "react";
import Popup from "components/popup/Popup";
import Svg from "assets/svg/Svg";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import style from "./filePreviewModal.module.scss";
import {
  TFormFileRef,
  getFilePreviewKind,
} from "./formFilePreview";

/** 머리줄의 단추. 좁은 화면에서는 아이콘만 남는다 */
const HeadButton = ({ icon, label, onClick }: { icon: string; label: string; onClick: () => void }) => (
  <button type="button" className={style.button} aria-label={label} title={label} onClick={onClick}>
    <Svg type={icon} width="18px" height="18px" />
    <span>{label}</span>
  </button>
);

type Props = {
  file: TFormFileRef | null;
  onClose: () => void;
  /**
   * 파일 링크를 받아 오는 방법. 없으면 양식 파일 키로 받는다.
   * 다른 곳의 파일(자료 목록의 채팅 파일·글 첨부)은 자기 권한 확인을 거치는 이 함수를 준다.
   * view면 브라우저에서 바로 여는 주소, 아니면 내려받는 주소.
   */
  signUrl?: (view: boolean) => Promise<string>;
  /** 외부 공유 창을 연다. 공유할 수 있는 파일에만 준다 */
  onShare?: () => void;
};

const FilePreviewModal = ({ file, onClose, signUrl, onShare }: Props) => {
  const { FileAPI } = useAPIv2();

  const resolveUrl = async (target: TFormFileRef, view: boolean) => {
    if (signUrl) return signUrl(view);
    const { preSignedUrl } = await FileAPI.RSignedUrlDocument({
      query: {
        key: target.key,
        fileName: target.originalName,
        ...(view ? { view: true } : {}),
      },
    });
    return preSignedUrl as string;
  };
  const [viewUrl, setViewUrl] = useState<string | null>(null);
  const [textBody, setTextBody] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [textError, setTextError] = useState("");
  const [full, setFull] = useState(false);

  const kind = file ? getFilePreviewKind(file) : "download";

  useEffect(() => {
    if (!file) {
      setViewUrl(null);
      setTextBody(null);
      setTextError("");
      setFull(false);
      return;
    }

    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setTextBody(null);
      setTextError("");
      if (kind === "download") {
        setViewUrl(null);
        setLoading(false);
        return;
      }
      try {
        const preSignedUrl = await resolveUrl(file, true);
        if (cancelled) return;
        setViewUrl(preSignedUrl);
        if (kind === "text") {
          try {
            const res = await fetch(preSignedUrl);
            if (!res.ok) throw new Error("preview fetch failed");
            const body = await res.text();
            if (!cancelled) setTextBody(body);
          } catch {
            if (!cancelled) {
              setTextError(i18n.t("forms:misc.preview.failed"));
            }
          }
        }
      } catch (err) {
        if (!cancelled) ALERT_ERROR(err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [file?.key, file?.originalName, kind]);

  const handleDownload = async () => {
    if (!file) return;
    try {
      const preSignedUrl = await resolveUrl(file, false);
      const anchor = document.createElement("a");
      anchor.href = preSignedUrl;
      anchor.download = file.originalName;
      anchor.rel = "noopener noreferrer";
      anchor.click();
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  if (!file) return null;

  return (
    <Popup
      title={
        <>
          <span className={style.name} title={file.originalName}>
            {file.originalName}
          </span>
          <div className={style.actions}>
            {kind !== "download" && (
              <HeadButton
                icon={full ? "fullscreenExit" : "fullscreen"}
                label={i18n.t(full ? "forms:misc.preview.exitFull" : "forms:misc.preview.full")}
                onClick={() => setFull(!full)}
              />
            )}
            {onShare && <HeadButton icon="globe" label={i18n.t("boards:drive.menu.share")} onClick={onShare} />}
            <HeadButton icon="download" label={i18n.t("forms:misc.preview.download")} onClick={handleDownload} />
            <button
              type="button"
              className={style.close}
              aria-label={i18n.t("forms:misc.preview.close")}
              title={i18n.t("forms:misc.preview.close")}
              onClick={onClose}
            >
              <Svg type="x" width="24px" height="24px" />
            </button>
          </div>
        </>
      }
      setState={() => onClose()}
      full={full}
      onEscape={full ? () => setFull(false) : undefined}
      contentScroll
      style={{ maxWidth: kind === "download" ? "560px" : "960px", width: "100%" }}
    >
      <div className={`${style.body} ${full ? style.bodyFull : ""}`}>
        {loading && <p className={style.status}>{i18n.t("forms:misc.preview.loading")}</p>}
        {!loading && kind === "image" && viewUrl && (
          <img
            className={style.image}
            src={viewUrl}
            alt={file.originalName}
          />
        )}
        {!loading && kind === "pdf" && viewUrl && (
          <iframe
            className={style.frame}
            src={viewUrl}
            title={file.originalName}
          />
        )}
        {!loading && kind === "html" && viewUrl && (
          <iframe
            className={style.frame}
            src={viewUrl}
            title={file.originalName}
            sandbox="allow-scripts"
          />
        )}
        {!loading && kind === "text" && textBody != null && (
          <pre className={style.pre}>{textBody}</pre>
        )}
        {!loading && (kind === "download" || textError) && (
          <p className={style.status}>
            {textError ||
              i18n.t("forms:misc.preview.unsupported")}
          </p>
        )}
      </div>
    </Popup>
  );
};

export default FilePreviewModal;
