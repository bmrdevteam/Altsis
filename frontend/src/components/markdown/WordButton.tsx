import i18n from "i18n";
import { useState } from "react";
import type { Editor } from "@tiptap/react";
import DocBarIcon from "./docBarIcons";
import { downloadDocumentAsWord } from "./downloadDocument";
import style from "./editorTools.module.scss";

type Props = { editor: Editor; title?: string };

/** 문서 줄의 「Word」: 지금 문서를 .docx로 내려받는다. */
const WordButton = ({ editor, title }: Props) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await downloadDocumentAsWord(editor, title);
    } catch (err) {
      setError(err instanceof Error ? err.message : i18n.t("editor:word.failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {error && (
        <span className={style.footerError} role="alert">
          {error}
        </span>
      )}
      <button
        type="button"
        className={style.docBtn}
        disabled={busy}
        onClick={() => void save()}
        title={i18n.t("editor:word.title")}
      >
        <DocBarIcon name="download" />
        {busy ? i18n.t("editor:word.busy") : "Word"}
      </button>
    </>
  );
};

export default WordButton;
