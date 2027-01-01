import i18n from "i18n";
import { useEffect, useRef } from "react";
import { Editor } from "@tiptap/react";
import { useKeepInView } from "./hooks/useKeepInView";
import style from "./markdown.module.scss";

type Props = {
  editor: Editor;
  onClose: () => void;
};

const CodeDropdown = ({ editor, onClose }: Props) => {
  const ref = useRef<HTMLDivElement>(null);
  useKeepInView(ref);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [onClose]);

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
