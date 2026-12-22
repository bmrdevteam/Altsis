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
      setError(err instanceof Error ? err.message : "파일을 만들지 못했어요.");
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
        title="Word 문서(.docx)로 받기"
      >
        <DocBarIcon name="download" />
        {busy ? "만드는 중…" : "Word"}
      </button>
    </>
  );
};

export default WordButton;
