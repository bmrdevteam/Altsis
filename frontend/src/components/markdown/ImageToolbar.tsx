import i18n from "i18n";
import { useState } from "react";
import { Editor } from "@tiptap/react";
import { NodeSelection } from "@tiptap/pm/state";
import { useEditorChromeTick } from "./hooks/useEditorChromeTick";
import UndoRedoButtons from "./UndoRedoButtons";
import style from "./markdown.module.scss";

type Props = {
  editor: Editor;
};

const ImageToolbar = ({ editor }: Props) => {
  useEditorChromeTick(editor);
  const [editingField, setEditingField] = useState<"alt" | "caption" | null>(
    null
  );
  const [fieldDraft, setFieldDraft] = useState("");

  const updateAttrs = (attrs: Record<string, any>) => {
    editor.chain().focus().updateAttributes("image", attrs).run();
  };

  const attrs =
    editor.state.selection instanceof NodeSelection &&
    editor.state.selection.node?.type?.name === "image"
      ? editor.state.selection.node.attrs
      : {};

  const commitField = () => {
    if (editingField === "alt") updateAttrs({ alt: fieldDraft });
    if (editingField === "caption") updateAttrs({ caption: fieldDraft });
    setEditingField(null);
  };

  return (
    <div
      className={style.toolbarButtons}
      role="toolbar"
      aria-label={i18n.t("editor:img.tools")}
      onMouseDown={(e) => e.preventDefault()}
    >
      <UndoRedoButtons editor={editor} />
      <span className={style.tableBubbleDivider} />
      <button
        type="button"
        className={`${style.linkBubbleBtn} ${
          (attrs.align || "left") === "left" ? style.linkBubbleBtnActive : ""
        }`}
        title={i18n.t("editor:c.left")}
        onClick={() => updateAttrs({ align: "left" })}
      >
        {i18n.t("editor:c.left")}
      </button>
      <button
        type="button"
        className={`${style.linkBubbleBtn} ${
          attrs.align === "center" ? style.linkBubbleBtnActive : ""
        }`}
        title={i18n.t("editor:c.center")}
        onClick={() => updateAttrs({ align: "center" })}
      >
        {i18n.t("editor:c.center")}
      </button>
      <button
        type="button"
        className={`${style.linkBubbleBtn} ${
          attrs.align === "right" ? style.linkBubbleBtnActive : ""
        }`}
        title={i18n.t("editor:c.right")}
        onClick={() => updateAttrs({ align: "right" })}
      >
        {i18n.t("editor:c.right")}
      </button>
      <span className={style.tableBubbleDivider} />
      {editingField ? (
        <input
          className={style.imageBubbleInput}
          value={fieldDraft}
          autoFocus
          placeholder={i18n.t(editingField === "alt" ? "editor:img.alt" : "editor:img.caption")}
          onChange={(e) => setFieldDraft(e.target.value)}
          onMouseDown={(e) => e.stopPropagation()}
          onBlur={commitField}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commitField();
            }
            if (e.key === "Escape") {
              e.preventDefault();
              setEditingField(null);
            }
          }}
        />
      ) : (
        <>
          <button
            type="button"
            className={style.linkBubbleBtn}
            onClick={() => {
              setFieldDraft(attrs.alt || "");
              setEditingField("alt");
            }}
          >
            Alt
          </button>
          <button
            type="button"
            className={style.linkBubbleBtn}
            onClick={() => {
              setFieldDraft(attrs.caption || "");
              setEditingField("caption");
            }}
          >
            {i18n.t("editor:img.caption")}
          </button>
        </>
      )}
      <button
        type="button"
        className={style.linkBubbleBtn}
        onClick={() => {
          editor.chain().focus().deleteSelection().run();
        }}
      >
        {i18n.t("editor:c.delete")}
      </button>
    </div>
  );
};

export default ImageToolbar;
