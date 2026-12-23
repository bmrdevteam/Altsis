import i18n from "i18n";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { Editor } from "@tiptap/react";
import { getFindState } from "./extensions/findReplace";
import { useEditorChromeTick } from "./hooks/useEditorChromeTick";
import style from "./editorTools.module.scss";

type Props = { editor: Editor };

/**
 * 찾기·바꾸기 창. 상태는 편집기 플러그인(extensions/findReplace.ts)이 갖고 여기서는 읽어 그린다.
 * Ctrl/⌘+F나 문서 줄의 「찾기」로 열고 Esc로 닫는다.
 */
const FindPanel = ({ editor }: Props) => {
  useEditorChromeTick(editor);
  const find = getFindState(editor);
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const queryRef = useRef<HTMLInputElement>(null);

  // 열릴 때 고른 글을 찾는 말로 넣고 입력 칸으로 간다.
  useEffect(() => {
    if (!find.open) return;
    setQuery(getFindState(editor).query);
    queryRef.current?.focus();
    queryRef.current?.select();
  }, [find.open, editor]);

  if (!find.open) return null;

  const total = find.matches.length;
  const hasMatch = total > 0;

  const changeQuery = (next: string) => {
    setQuery(next);
    editor.chain().setFindQuery(next).revealFind().run();
  };

  const close = () => {
    setReplacement("");
    editor.chain().closeFind().focus().run();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // 한글 조합 중의 Enter는 글자를 확정하는 키다.
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== "Enter") return;
    event.preventDefault();
    if (event.shiftKey) editor.commands.findPrevious();
    else editor.commands.findNext();
  };

  return (
    <div className={style.findAnchor}>
      <div className={style.findPanel} role="search" aria-label={i18n.t("editor:find.find")}>
        <div className={style.findRow}>
          <input
            ref={queryRef}
            className={style.findInput}
            value={query}
            onChange={(event) => changeQuery(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={i18n.t("editor:find.find")}
            aria-label={i18n.t("editor:find.find")}
          />
          <span className={style.findCount} aria-live="polite">
            {hasMatch ? `${find.index + 1}/${total}` : "0"}
          </span>
        </div>
        <div className={style.findRow}>
          <input
            className={style.findInput}
            value={replacement}
            onChange={(event) => setReplacement(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={i18n.t("editor:find.replace")}
            aria-label={i18n.t("editor:find.replace")}
          />
        </div>
        <div className={style.findActions}>
          <button
            type="button"
            className={style.toolBtn}
            disabled={!hasMatch}
            onClick={() => editor.commands.findPrevious()}
          >
            {i18n.t("editor:find.prev")}
          </button>
          <button
            type="button"
            className={style.toolBtn}
            disabled={!hasMatch}
            onClick={() => editor.commands.findNext()}
          >
            {i18n.t("editor:find.next")}
          </button>
          <button
            type="button"
            className={style.toolBtn}
            disabled={!hasMatch}
            onClick={() =>
              editor.chain().replaceMatch(replacement).revealFind().run()
            }
          >
            {i18n.t("editor:find.replace")}
          </button>
          <button
            type="button"
            className={`${style.toolBtn} ${style.toolBtnPrimary}`}
            disabled={!hasMatch}
            onClick={() => editor.commands.replaceAllMatches(replacement)}
          >
            {i18n.t("editor:find.all")}
          </button>
          <button
            type="button"
            className={`${style.toolBtn} ${style.toolBtnPlain}`}
            onClick={close}
          >
            {i18n.t("editor:c.close")}
          </button>
        </div>
      </div>
    </div>
  );
};

export default FindPanel;
