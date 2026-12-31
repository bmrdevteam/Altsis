import i18n from "i18n";
import { useState } from "react";
import type { Editor } from "@tiptap/react";
import RibbonButton from "components/editorRibbon/RibbonButton";
import DocBarIcon from "./docBarIcons";
import { downloadDocumentAsWord } from "./downloadDocument";
import style from "./editorTools.module.scss";

type Props = { editor: Editor; title?: string };

/** 「파일」 탭의 「Word」: 지금 문서를 .docx로 내려받는다. */
const WordButton = ({ editor, title }: Props) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const save = async () => {
    if (editor.isEmpty) return setError(i18n.t("editor:word.empty")); // 빈 파일을 말없이 내려받던 것(#2448)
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
      <RibbonButton
        icon={<DocBarIcon name="download" />}
        label={busy ? i18n.t("editor:word.busy") : "Word"}
        title={i18n.t("editor:word.title")}
        off={busy}
        onClick={() => void save()}
      />
    </>
  );
};

export default WordButton;
