import i18n from "i18n";
import { useState } from "react";
import Popup from "components/popup/Popup";
import { extractYouTubeId } from "./extensions/youtube";
import style from "./markdown.module.scss";

type Props = {
  onSubmit: (src: string) => void;
  onClose: () => void;
};

const YouTubeInsertDialog = ({ onSubmit, onClose }: Props) => {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = () => {
    const trimmed = url.trim();
    if (!trimmed) return;
    const videoId = extractYouTubeId(trimmed);
    if (!videoId) {
      setError(i18n.t("editor:yt.invalid"));
      return;
    }
    onSubmit(`https://www.youtube.com/watch?v=${videoId}`);
    onClose();
  };

  return (
    <Popup
      title={i18n.t("editor:yt.title")}
      setState={onClose}
      closeBtn
      style={{ maxWidth: "480px", width: "100%" }}
      footer={
        <div className={style.embedDialogFooter}>
          <button
            type="button"
            className={style.embedDialogBtn}
            onClick={handleSubmit}
            disabled={!url.trim()}
          >
            {i18n.t("editor:c.insert")}
          </button>
        </div>
      }
    >
      <div className={style.embedDialog}>
        <input
          className={style.embedUrlInput}
          type="url"
          placeholder="https://www.youtube.com/watch?v=..."
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            if (error) setError("");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleSubmit();
            }
          }}
          autoFocus
        />
        {error ? (
          <p className={style.embedErrorMsg}>{error}</p>
        ) : (
          <p className={style.embedHint}>
            {i18n.t("editor:yt.hint")}
          </p>
        )}
      </div>
    </Popup>
  );
};

export default YouTubeInsertDialog;
