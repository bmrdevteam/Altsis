import i18n from "i18n";
import { useRef } from "react";
import { Editor } from "@tiptap/react";
import { useDropdownClose } from "./hooks/useDropdownClose";
import { useKeepInView } from "./hooks/useKeepInView";
import style from "./markdown.module.scss";

type Props = {
  editor: Editor;
  onClose: () => void;
};

const CodeDropdown = ({ editor, onClose }: Props) => {
  const ref = useRef<HTMLDivElement>(null);
  useKeepInView(ref);
  useDropdownClose(ref, onClose);

  return (
    <div
      className={style.headingDropdown}
      ref={ref}
      data-editor-popup
      onMouseDown={(e) => e.preventDefault()}
    >
      <button
        type="button"
        className={`${style.headingDropdownItem} ${
          editor.isActive("code") ? style.headingDropdownItemActive : ""
        }`}
        onClick={() => {
          editor.chain().focus().toggleCode().run();
          onClose();
        }}
      >
        {i18n.t("editor:c.inlineCode")}
      </button>
      <button
        type="button"
        className={`${style.headingDropdownItem} ${
          editor.isActive("codeBlock") ? style.headingDropdownItemActive : ""
        }`}
        onClick={() => {
          editor.chain().focus().toggleCodeBlock().run();
          onClose();
        }}
      >
        {i18n.t("editor:c.codeBlock")}
      </button>
    </div>
  );
};

export default CodeDropdown;
