import i18n from "i18n";
import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import RibbonButton from "components/editorRibbon/RibbonButton";
import DocBarIcon from "./docBarIcons";
import type { OutlineItem } from "./documentOutline";
import { useKeepInView } from "./hooks/useKeepInView";
import style from "./editorTools.module.scss";
import ribbon from "components/editorRibbon/ribbon.module.scss";

type Props = { editor: Editor; headings: OutlineItem[] };

/** 제목 목록을 펼쳐 그 자리로 간다 */
const OutlineButton = ({ editor, headings }: Props) => {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const nav = useRef<HTMLElement>(null);
  useKeepInView(nav, open);

  // 바깥을 누르거나 Esc를 누르면 닫는다.
  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // 전체 화면이 같은 Esc로 닫히지 않게 먼저 썼다고 표시한다.
      event.preventDefault();
      setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const goTo = ({ pos }: OutlineItem) => {
    setOpen(false);
    // 제목 노드 안 첫 자리로 커서를 옮긴다.
    editor
      .chain()
      .setTextSelection(pos + 1)
      .scrollIntoView()
      .focus()
      .run();
  };

  return (
    <span className={ribbon.popup} ref={box}>
      <RibbonButton icon={<DocBarIcon name="outline" />} label={i18n.t("editor:doc.outline")} off={headings.length === 0} expanded={open} onClick={() => setOpen(!open)} />
      {open && headings.length > 0 && (
        <nav ref={nav} className={style.outline} aria-label={i18n.t("editor:doc.outline")} data-editor-popup>
          {headings.map((item) => (
            <button
              key={`${item.pos}-${item.text}`}
              type="button"
              className={style.outlineItem}
              style={{ paddingLeft: 8 + (Math.min(item.level, 4) - 1) * 12 }}
              title={item.text}
              onClick={() => goTo(item)}
            >
              {item.text}
            </button>
          ))}
        </nav>
      )}
    </span>
  );
};

export default OutlineButton;
