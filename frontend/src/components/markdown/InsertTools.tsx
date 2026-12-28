import i18n from "i18n";
import { useState } from "react";
import type { Editor } from "@tiptap/react";
import RibbonButton from "components/editorRibbon/RibbonButton";
import CodeDropdown from "./CodeDropdown";
import { useEditorChromeTick } from "./hooks/useEditorChromeTick";
import TableSizeButton from "./TableSizeButton";
import style from "./markdown.module.scss";

/** 편집기를 둔 화면이 「삽입」에 더하는 도구 */
export type ExtraTool = { icon: string; label: string; onClick: () => void };

export type InsertActions = {
  openImage: () => void;
  openLink: () => void;
  openYouTube: () => void;
  openMath: () => void;
  insertCanvas: () => void;
  openFootnote: () => void;
};

type Props = {
  editor: Editor;
  actions: InsertActions;
  tableOpen: boolean;
  onTableOpen: (open: boolean) => void;
  mention: boolean;
  extras?: ExtraTool[];
};

/** 도구 줄의 「삽입」 */
const InsertTools = ({ editor, actions, tableOpen, onTableOpen, mention, extras = [] }: Props) => {
  useEditorChromeTick(editor);
  const [codeOpen, setCodeOpen] = useState(false);
  return (
    <>
      <TableSizeButton editor={editor} open={tableOpen} onOpen={onTableOpen} />
      <RibbonButton icon="image" label={i18n.t("editor:c.image")} onClick={actions.openImage} />
      <RibbonButton icon="link" label={i18n.t("editor:c.link")} title={i18n.t("editor:tb.linkShortcut")} on={editor.isActive("link")} onClick={actions.openLink} />
      <RibbonButton icon="youtube" label="YouTube" onClick={actions.openYouTube} />
      <RibbonButton icon="math" label={i18n.t("editor:c.math")} onClick={actions.openMath} />
      <RibbonButton icon="htmlEmbed" label={i18n.t("editor:c.canvas")} onClick={actions.insertCanvas} />
      <RibbonButton icon="quote" label={i18n.t("editor:tb.quote")} on={editor.isActive("blockquote")} onClick={() => editor.chain().focus().toggleBlockquote().run()} />
      <RibbonButton icon="horizontalRule" label={i18n.t("editor:tb.hr")} onClick={() => editor.chain().focus().setHorizontalRule().run()} />
      <RibbonButton icon="pageBreak" label={i18n.t("editor:paper.break")} onClick={() => editor.chain().focus().setPageBreak().run()} />
      <RibbonButton icon="toc" label={i18n.t("editor:toc.name")} onClick={() => editor.chain().focus().insertToc().run()} />
      <RibbonButton icon="footnote" label={i18n.t("editor:footnote.name")} onClick={actions.openFootnote} />
      <span className={style.colorBtnWrapper}>
        <RibbonButton icon="code" label={i18n.t("editor:c.code")} on={editor.isActive("code") || editor.isActive("codeBlock")} expanded={codeOpen} onClick={() => setCodeOpen(!codeOpen)} />
        {codeOpen && <CodeDropdown editor={editor} onClose={() => setCodeOpen(false)} />}
      </span>
      {mention && <RibbonButton icon="mention" label={i18n.t("editor:tb.mention")} onClick={() => editor.chain().focus().insertContent("@").run()} />}
      {extras.map(({ icon, label, onClick }) => (
        <RibbonButton key={label} icon={icon} label={label} onClick={onClick} />
      ))}
    </>
  );
};

export default InsertTools;
