import i18n from "i18n";
import { useState } from "react";
import Popup from "components/popup/Popup";
import style from "./markdown.module.scss";

const MAX_INLINE_SIZE = 100 * 1024; // 100KB

type Props = {
  onSubmit: (embedType: "code" | "url", content: string) => void;
  onClose: () => void;
};

const EmbedDialog = ({ onSubmit, onClose }: Props) => {
  const [tab, setTab] = useState<"code" | "url">("code");
  const [htmlCode, setHtmlCode] = useState("");
  const [embedUrl, setEmbedUrl] = useState("");
  const [error, setError] = useState("");

  const codeSize = new Blob([htmlCode]).size;
  const isTooLarge = codeSize > MAX_INLINE_SIZE;

  const handleSubmit = () => {
    if (tab === "code") {
      if (!htmlCode.trim()) return;
      if (isTooLarge) {
        setError(
          i18n.t("editor:embed.tooLargeKb", { kb: (codeSize / 1024).toFixed(1) })
        );
        return;
      }
      setError("");
      onSubmit("code", htmlCode);
    } else {
      if (!embedUrl.trim()) return;
      setError("");
      onSubmit("url", embedUrl.trim());
    }
  };

  return (
    <Popup
      title={i18n.t("editor:embed.title")}
      setState={onClose}
      closeBtn
      style={{ maxWidth: "640px", width: "100%" }}
      footer={
        <div className={style.embedDialogFooter}>
          <button
            type="button"
            className={style.embedDialogBtn}
            onClick={handleSubmit}
          >
            {i18n.t("editor:c.insert")}
          </button>
        </div>
      }
    >
      <div className={style.embedDialog}>
        <div className={style.embedTabs}>
          <button
            type="button"
            className={tab === "code" ? style.active : ""}
            onClick={() => {
              setTab("code");
              setError("");
            }}
          >
            {i18n.t("editor:embed.code")}
          </button>
          <button
            type="button"
            className={tab === "url" ? style.active : ""}
            onClick={() => {
              setTab("url");
              setError("");
            }}
          >
            URL
          </button>
        </div>

        {tab === "code" ? (
          <div className={style.embedContent}>
            <textarea
              className={style.embedTextarea}
              value={htmlCode}
              onChange={(e) => {
                setHtmlCode(e.target.value);
                if (error) setError("");
              }}
              placeholder={i18n.t("editor:embed.placeholder")}
              rows={12}
            />
            <div className={style.embedInfo}>
              <span className={isTooLarge ? style.embedError : ""}>
                {(codeSize / 1024).toFixed(1)}KB / 100KB
              </span>
              {(error || isTooLarge) && (
                <span className={style.embedError}>
                  {error ||
                    i18n.t("editor:embed.tooLarge")}
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className={style.embedContent}>
            <input
              type="url"
              className={style.embedUrlInput}
              value={embedUrl}
              onChange={(e) => {
                setEmbedUrl(e.target.value);
                if (error) setError("");
              }}
              placeholder="https://example.com/app.html"
              onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
            />
            {error ? (
              <p className={style.embedErrorMsg}>{error}</p>
            ) : (
              <p className={style.embedHint}>
                {i18n.t("editor:embed.urlHint")}
              </p>
            )}
          </div>
        )}
      </div>
    </Popup>
  );
};

export default EmbedDialog;
