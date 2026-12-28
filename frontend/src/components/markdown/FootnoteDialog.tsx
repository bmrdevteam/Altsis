import i18n from "i18n";
import { FormEvent, useState } from "react";
import type { Editor } from "@tiptap/react";
import Popup from "components/popup/Popup";
import dialog from "components/editorRibbon/dialog.module.scss";
import type { FootnoteEdit } from "./extensions/footnote";

type Props = {
  editor: Editor;
  /** 고치는 각주. 없으면 커서 자리에 새로 넣는다 */
  edit: FootnoteEdit | null;
  onClose: () => void;
};

/** 각주의 글을 적는 창 */
const FootnoteDialog = ({ editor, edit, onClose }: Props) => {
  const [typed, setTyped] = useState(edit?.text ?? "");
  const text = typed.replace(/\s+/g, " ").trim();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!text) return;
    if (edit) editor.chain().focus().command(({ tr }) => !!tr.setNodeMarkup(edit.pos, undefined, { text })).run();
    else editor.chain().focus().insertContent({ type: "footnote", attrs: { text } }).run();
    onClose();
  };
  const remove = () => {
    if (edit) editor.chain().focus().deleteRange({ from: edit.pos, to: edit.pos + 1 }).run();
    onClose();
  };
  return (
    <Popup title={i18n.t("editor:footnote.name")} setState={onClose} closeBtn style={{ maxWidth: "440px", width: "100%" }}>
      <form className={dialog.form} onSubmit={submit}>
        <textarea rows={3} aria-label={i18n.t("editor:footnote.name")} value={typed} autoFocus onChange={(event) => setTyped(event.target.value)} />
        <div className={dialog.actions}>
          {edit && (
            <button type="button" onClick={remove}>
              {i18n.t("editor:c.delete")}
            </button>
          )}
          <button type="submit" data-main disabled={!text}>
            {i18n.t(edit ? "editor:c.apply" : "editor:c.insert")}
          </button>
        </div>
      </form>
    </Popup>
  );
};

export default FootnoteDialog;
