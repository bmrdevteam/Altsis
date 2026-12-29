import i18n from "i18n";
import { useState } from "react";
import Popup from "components/popup/Popup";
import style from "./markdown.module.scss";

type Props = {
  initialUrl?: string;
  hasExistingLink?: boolean;
  onSubmit: (url: string) => void;
  onRemove: () => void;
  onClose: () => void;
};

const LinkInsertDialog = ({
  initialUrl = "",
  hasExistingLink = false,
  onSubmit,
  onRemove,
  onClose,
}: Props) => {
  const [url, setUrl] = useState(initialUrl || "https://");

  const handleSubmit = () => {
    const trimmed = url.trim();
    if (!trimmed) return;
    onSubmit(trimmed);
    onClose();
  };

  return (
    <Popup
      title={i18n.t("editor:c.link")}
      setState={onClose}
      closeBtn
      style={{ maxWidth: "480px", width: "100%" }}
      footer={
        <div className={style.embedDialogFooter}>
          {hasExistingLink && (
            <button
              type="button"
              className={style.embedDialogBtnSecondary}
              onClick={() => {
                onRemove();
                onClose();
              }}
            >
              {i18n.t("editor:link.remove")}
            </button>
          )}
          <button
            type="button"
            className={style.embedDialogBtn}
            onClick={handleSubmit}
            disabled={!url.trim()}
          >
            {i18n.t("editor:c.apply")}
          </button>
        </div>
      }
    >
      <div className={style.embedDialog}>
        <input
          className={style.embedUrlInput}
          type="url"
          placeholder="https://"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleSubmit();
            }
          }}
          autoFocus
        />
        <p className={style.embedHint}>
          {i18n.t("editor:link.hint")}
        </p>
      </div>
    </Popup>
  );
};

export default LinkInsertDialog;
