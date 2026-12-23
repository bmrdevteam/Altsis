import i18n from "i18n";
import { useState } from "react";
import Popup from "components/popup/Popup";
import style from "./markdown.module.scss";

type Props = {
  onSubmit: (latex: string, mode: "inline" | "block") => void;
  onClose: () => void;
  initialLatex?: string;
  initialMode?: "inline" | "block";
  /** 편집 시 모드 전환 숨김 */
  lockMode?: boolean;
  title?: string;
  submitLabel?: string;
};

const MathInsertDialog = ({
  onSubmit,
  onClose,
  initialLatex = "E = mc^2",
  initialMode = "inline",
  lockMode = false,
  title = i18n.t("editor:math.insertTitle"),
  submitLabel = i18n.t("editor:c.insert"),
}: Props) => {
  const [latex, setLatex] = useState(initialLatex);
  const [mode, setMode] = useState<"inline" | "block">(initialMode);

  const handleSubmit = () => {
    const trimmed = latex.trim();
    if (!trimmed) return;
    onSubmit(trimmed, mode);
    onClose();
  };

  return (
    <Popup
      title={title}
      setState={onClose}
      closeBtn
      style={{ maxWidth: "480px", width: "100%" }}
      footer={
        <div className={style.embedDialogFooter}>
          <button
            type="button"
            className={style.embedDialogBtn}
            onClick={handleSubmit}
            disabled={!latex.trim()}
          >
            {submitLabel}
          </button>
        </div>
      }
    >
      <div className={style.embedDialog}>
        {!lockMode && (
          <div className={style.embedTabs}>
            <button
              type="button"
              className={mode === "inline" ? style.active : ""}
              onClick={() => setMode("inline")}
            >
              {i18n.t("editor:math.inline")}
            </button>
            <button
              type="button"
              className={mode === "block" ? style.active : ""}
              onClick={() => setMode("block")}
            >
              {i18n.t("editor:math.block")}
            </button>
          </div>
        )}
        <input
          className={style.embedUrlInput}
          type="text"
          placeholder="E = mc^2"
          value={latex}
          onChange={(e) => setLatex(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleSubmit();
            }
          }}
          autoFocus
        />
        <p className={style.embedHint}>
          {lockMode
            ? i18n.t("editor:math.editHint")
            : i18n.t("editor:math.hint")}
        </p>
      </div>
    </Popup>
  );
};

export default MathInsertDialog;
