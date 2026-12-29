import i18n from "i18n";
import type { EditorKey } from "./editorKey";
import { createPortal } from "react-dom";
import style from "./markdown.module.scss";
import { useToolbarFixedPopup } from "./useToolbarFixedPopup";

type Props = {
  onClose: () => void;
};

const ROWS: Array<{ keys: string; keysKey?: EditorKey; desc: EditorKey }> = [
  { keys: "# ~ ######", desc: "editor:sc.heading" },
  { keys: "", keysKey: "editor:sc.exBold", desc: "editor:c.bold" },
  { keys: "", keysKey: "editor:sc.exItalic", desc: "editor:c.italic" },
  { keys: "", keysKey: "editor:sc.exStrike", desc: "editor:c.strike" },
  { keys: "", keysKey: "editor:sc.exBullet", desc: "editor:c.bullet" },
  { keys: "", keysKey: "editor:sc.exOrdered", desc: "editor:c.ordered" },
  { keys: "- [ ]", desc: "editor:c.checklist" },
  { keys: "", keysKey: "editor:sc.exQuote", desc: "editor:sc.quote" },
  { keys: "> [!NOTE]", desc: "editor:c.callout" },
  { keys: "---", desc: "editor:c.divider" },
  { keys: "", keysKey: "editor:sc.exCode", desc: "editor:c.inlineCode" },
  { keys: "```", desc: "editor:c.codeBlock" },
  { keys: "/", desc: "editor:sc.slash" },
];

const MarkdownShortcutsHelp = ({ onClose }: Props) => {
  const { menuRef, anchorRef, coords } = useToolbarFixedPopup({
    onClose,
    fallbackWidth: 280,
  });

  return (
    <>
      <span ref={anchorRef} className={style.toolbarPopupAnchor} aria-hidden />
      {coords &&
        createPortal(
          <div
            className={style.shortcutsHelp}
            ref={menuRef}
            data-editor-popup
            style={{ top: coords.top, left: coords.left }}
            onMouseDown={(e) => e.preventDefault()}
          >
            <div className={style.shortcutsHelpTitle}>{i18n.t("editor:sc.title")}</div>
            <ul className={style.shortcutsHelpList}>
              {ROWS.map((row) => (
                <li key={row.desc} className={style.shortcutsHelpRow}>
                  <code className={style.shortcutsHelpKeys}>{row.keysKey ? i18n.t(row.keysKey) : row.keys}</code>
                  <span className={style.shortcutsHelpDesc}>{i18n.t(row.desc)}</span>
                </li>
              ))}
            </ul>
          </div>,
          document.body
        )}
    </>
  );
};

export default MarkdownShortcutsHelp;
