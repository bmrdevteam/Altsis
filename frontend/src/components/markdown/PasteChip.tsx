import i18n from "i18n";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { getPasteRange } from "./extensions/pasteOptions";
import { useEditorChromeTick } from "./hooks/useEditorChromeTick";
import style from "./editorTools.module.scss";

type Props = { editor: Editor };

/** 고르지 않고 두면 서식 유지로 보고 닫는 시간 */
export const PASTE_CHIP_TIMEOUT_MS = 20000;

const EDGE = 8;

/**
 * 붙여넣은 글 바로 아래에 뜨는 선택 칩. 편집 면(.tiptapContent) 안에 그려 그 안에서 자리를 잡는다.
 * 상태는 편집기 플러그인(extensions/pasteOptions.ts)이 갖는다.
 */
const PasteChip = ({ editor }: Props) => {
  useEditorChromeTick(editor);
  const range = getPasteRange(editor);
  const chipRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ top: EDGE, left: EDGE });
  const to = range?.to ?? null;

  // 붙여넣은 범위 끝 아래에 둔다. 자리를 잴 수 없으면(화면 밖 등) 왼쪽 위에 둔다.
  useLayoutEffect(() => {
    const chip = chipRef.current;
    const parent = chip?.offsetParent as HTMLElement | null;
    if (to == null || !chip || !parent) return;
    try {
      const end = editor.view.coordsAtPos(to);
      const box = parent.getBoundingClientRect();
      const maxLeft = Math.max(EDGE, parent.clientWidth - chip.offsetWidth - EDGE);
      const below = end.bottom - box.top + parent.scrollTop + 6;
      const above = end.top - box.top + parent.scrollTop - chip.offsetHeight - 6;
      // 편집 면 맨 아래에 붙였으면 칩이 면을 넘겨 스크롤 막대를 만들므로 위쪽에 둔다.
      const fitsBelow = below + chip.offsetHeight <= parent.scrollHeight;
      setPosition({
        top: fitsBelow || above < 0 ? below : above,
        left: Math.min(Math.max(EDGE, end.left - box.left + parent.scrollLeft), maxLeft),
      });
    } catch {
      setPosition({ top: EDGE, left: EDGE });
    }
  }, [to, editor]);

  useEffect(() => {
    if (to == null) return;
    const timer = window.setTimeout(() => {
      if (!editor.isDestroyed) editor.commands.dismissPasteOptions();
    }, PASTE_CHIP_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [to, editor]);

  if (!range) return null;

  return (
    <div
      ref={chipRef}
      className={style.pasteChip}
      style={position}
      role="group"
      aria-label={i18n.t("editor:paste.aria")}
      // 단추를 눌러도 편집기의 커서와 선택이 그대로 있게 한다.
      onMouseDown={(event) => event.preventDefault()}
    >
      <button
        type="button"
        className={`${style.pasteChipBtn} ${style.pasteChipBtnActive}`}
        aria-pressed="true"
        onClick={() => editor.commands.dismissPasteOptions()}
      >
        {i18n.t("editor:paste.keep")}
      </button>
      <button
        type="button"
        className={style.pasteChipBtn}
        aria-pressed="false"
        onClick={() => editor.chain().pasteMatchDocument().focus().run()}
      >
        {i18n.t("editor:paste.match")}
      </button>
      <button
        type="button"
        className={style.pasteChipBtn}
        aria-pressed="false"
        onClick={() => editor.chain().pasteAsPlainText().focus().run()}
      >
        {i18n.t("editor:paste.plain")}
      </button>
    </div>
  );
};

export default PasteChip;
