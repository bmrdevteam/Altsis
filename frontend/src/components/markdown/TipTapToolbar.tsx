import i18n from "i18n";
import { useState } from "react";
import { Editor } from "@tiptap/react";
import { useEditorChromeTick } from "./hooks/useEditorChromeTick";
import Svg from "assets/svg/Svg";
import ColorDropdown from "./ColorDropdown";
import HeadingDropdown, { getHeadingBadge } from "./HeadingDropdown";
import FontSizeDropdown from "./FontSizeDropdown";
import FontFamilyDropdown from "./FontFamilyDropdown";
import LineHeightDropdown from "./LineHeightDropdown";
import CheckDropdown from "./CheckDropdown";
import { FONT_OPTIONS, canonicalFontFamily } from "./editorFonts";
import { formatToolbarFontSize, resolveSelectionFontSize } from "./selectionFontSize";
import { clampIndent } from "./blockIndent";
import { clampLineHeight } from "./blockLineHeight";
import { useFormatPainter } from "./useFormatPainter";
import style from "./markdown.module.scss";

type Props = { editor: Editor };

/** 도구 줄의 「홈」: 글자와 문단의 모양 */
const TipTapToolbar = ({ editor }: Props) => {
  useEditorChromeTick(editor);
  const [activeDropdown, setActiveDropdown] = useState<
    | "textColor"
    | "highlight"
    | "heading"
    | "fontSize"
    | "lineHeight"
    | "fontFamily"
    | "check"
    | null
  >(null);

  const painter = useFormatPainter(editor);
  const headingBadge = getHeadingBadge(editor);
  const textStyle = editor.getAttributes("textStyle") as {
    fontFamily?: string | null;
  };
  const selectionFontSize = resolveSelectionFontSize(editor.state);
  const fontSizeLabel =
    selectionFontSize.status === "uniform"
      ? formatToolbarFontSize(selectionFontSize.px)
      : null;
  const fontSizeTitle =
    selectionFontSize.status === "uniform"
      ? i18n.t("editor:tb.fontSizePx", { size: fontSizeLabel })
      : selectionFontSize.status === "mixed"
        ? i18n.t("editor:tb.fontSizeMixed")
        : i18n.t("editor:tb.fontSize");
  const currentFontFamily = canonicalFontFamily(textStyle.fontFamily);
  const blockAttrs = editor.isActive("heading")
    ? editor.getAttributes("heading")
    : editor.getAttributes("paragraph");
  const currentLineHeight = clampLineHeight(blockAttrs.lineHeight);
  const fontLabel = i18n.t(
    FONT_OPTIONS.find((opt) =>
      opt.family == null ? !currentFontFamily : opt.family === currentFontFamily
    )?.label ?? "editor:font.default");

  const close = () => setActiveDropdown(null);
  const renderBtn = (btn: {
    icon: string;
    title: string;
    action: () => void;
    isActive?: () => boolean;
    isDisabled?: () => boolean;
  }) => (
    <button
      type="button"
      title={btn.title}
      aria-label={btn.title}
      onClick={btn.action}
      className={`${style.toolbarBtn} ${
        btn.isActive?.() ? style.toolbarBtnActive : ""
      } ${btn.isDisabled?.() ? style.toolbarBtnDisabled : ""}`}
    >
      <Svg type={btn.icon} width="18px" height="18px" />
    </button>
  );

  const headingCtl = (
    <div className={style.colorBtnWrapper}>
      <button
        type="button"
        title={i18n.t("editor:tb.heading")}
        onClick={() =>
          setActiveDropdown(activeDropdown === "heading" ? null : "heading")
        }
        className={`${style.toolbarBtn} ${
          editor.isActive("heading") ? style.toolbarBtnActive : ""
        }`}
      >
        <Svg type="heading" width="18px" height="18px" />
        {headingBadge && (
          <span className={style.headingBadge}>{headingBadge}</span>
        )}
      </button>
      {activeDropdown === "heading" && (
        <HeadingDropdown editor={editor} onClose={close} />
      )}
    </div>
  );

  const fontSizeCtl = (
    <div className={style.colorBtnWrapper}>
      <button
        type="button"
        title={fontSizeTitle}
        aria-label={fontSizeTitle}
        onClick={() =>
          setActiveDropdown(activeDropdown === "fontSize" ? null : "fontSize")
        }
        className={`${style.toolbarBtn} ${style.toolbarFontSizeBtn} ${
          selectionFontSize.status === "uniform" && selectionFontSize.explicit
            ? style.toolbarBtnActive
            : ""
        }`}
      >
        <Svg type="fontSize" width="16px" height="16px" />
        <span className={style.toolbarFontSizeValue}>
          {fontSizeLabel ?? "–"}
        </span>
      </button>
      {activeDropdown === "fontSize" && (
        <FontSizeDropdown
          currentPx={
            selectionFontSize.status === "uniform" ? selectionFontSize.px : null
          }
          onSelect={(size) => {
            if (size) editor.chain().focus().setFontSize(size).run();
            else editor.chain().focus().unsetFontSize().run();
          }}
          onClose={close}
        />
      )}
    </div>
  );

  const lineHeightCtl = (
    <div className={style.colorBtnWrapper}>
      <button
        type="button"
        title={i18n.t("editor:tb.lineHeight")}
        aria-label={i18n.t("editor:tb.lineHeight")}
        onClick={() =>
          setActiveDropdown(
            activeDropdown === "lineHeight" ? null : "lineHeight"
          )
        }
        className={`${style.toolbarBtn} ${
          currentLineHeight != null ? style.toolbarBtnActive : ""
        }`}
      >
        <Svg type="lineHeight" width="18px" height="18px" />
      </button>
      {activeDropdown === "lineHeight" && (
        <LineHeightDropdown
          current={currentLineHeight}
          onSelect={(lineHeight) => {
            if (lineHeight != null) {
              editor.chain().focus().setBlockLineHeight(lineHeight).run();
            } else {
              editor.chain().focus().unsetBlockLineHeight().run();
            }
          }}
          onClose={close}
        />
      )}
    </div>
  );

  const fontFamilyCtl = (
    <div className={style.colorBtnWrapper}>
      <button
        type="button"
        title={i18n.t("editor:tb.font")}
        aria-label={i18n.t("editor:tb.font")}
        onClick={() =>
          setActiveDropdown(
            activeDropdown === "fontFamily" ? null : "fontFamily"
          )
        }
        className={`${style.toolbarBtn} ${style.toolbarLabelBtn} ${
          currentFontFamily ? style.toolbarBtnActive : ""
        }`}
        style={
          currentFontFamily ? { fontFamily: currentFontFamily } : undefined
        }
      >
        {fontLabel}
      </button>
      {activeDropdown === "fontFamily" && (
        <FontFamilyDropdown
          currentFamily={currentFontFamily}
          onSelect={(family) => {
            if (family) editor.chain().focus().setFontFamily(family).run();
            else editor.chain().focus().unsetFontFamily().run();
          }}
          onClose={close}
        />
      )}
    </div>
  );

  const boldItalicStrike = (
    <>
      {renderBtn({
        icon: "bold",
        title: i18n.t("editor:c.bold"),
        action: () => editor.chain().focus().toggleBold().run(),
        isActive: () => editor.isActive("bold"),
      })}
      {renderBtn({
        icon: "italic",
        title: i18n.t("editor:c.italic"),
        action: () => editor.chain().focus().toggleItalic().run(),
        isActive: () => editor.isActive("italic"),
      })}
      {renderBtn({
        icon: "strikethrough",
        title: i18n.t("editor:c.strike"),
        action: () => editor.chain().focus().toggleStrike().run(),
        isActive: () => editor.isActive("strike"),
      })}
      {renderBtn({
        icon: "superscript",
        title: i18n.t("editor:tb.superscript"),
        action: () => editor.chain().focus().toggleScript("superscript").run(),
        isActive: () => editor.isActive("superscript"),
      })}
      {renderBtn({
        icon: "subscript",
        title: i18n.t("editor:tb.subscript"),
        action: () => editor.chain().focus().toggleScript("subscript").run(),
        isActive: () => editor.isActive("subscript"),
      })}
    </>
  );

  const textColorCtl = (
    <div className={style.colorBtnWrapper}>
      <button
        type="button"
        title={i18n.t("editor:tb.textColor")}
        onClick={() =>
          setActiveDropdown(activeDropdown === "textColor" ? null : "textColor")
        }
        className={`${style.toolbarBtn} ${
          activeDropdown === "textColor" ? style.toolbarBtnActive : ""
        }`}
      >
        <Svg type="textColor" width="18px" height="18px" />
        <span
          className={style.colorIndicator}
          style={{
            backgroundColor:
              editor.getAttributes("textStyle").color || "var(--accent-1)",
          }}
        />
      </button>
      {activeDropdown === "textColor" && (
        <ColorDropdown
          currentColor={editor.getAttributes("textStyle").color}
          onSelect={(color) => {
            if (color) editor.chain().focus().setColor(color).run();
            else editor.chain().focus().unsetColor().run();
          }}
          onClose={close}
        />
      )}
    </div>
  );

  const highlightCtl = (
    <div className={style.colorBtnWrapper}>
      <button
        type="button"
        title={i18n.t("editor:tb.highlight")}
        onClick={() =>
          setActiveDropdown(activeDropdown === "highlight" ? null : "highlight")
        }
        className={`${style.toolbarBtn} ${
          editor.isActive("highlight") || activeDropdown === "highlight"
            ? style.toolbarBtnActive
            : ""
        }`}
      >
        <Svg type="highlightColor" width="18px" height="18px" />
        <span
          className={style.colorIndicator}
          style={{
            backgroundColor:
              editor.getAttributes("highlight").color || "#EAB308",
          }}
        />
      </button>
      {activeDropdown === "highlight" && (
        <ColorDropdown
          currentColor={editor.getAttributes("highlight").color}
          onSelect={(color) => {
            if (color) editor.chain().focus().toggleHighlight({ color }).run();
            else editor.chain().focus().unsetHighlight().run();
          }}
          onClose={close}
        />
      )}
    </div>
  );

  const alignCtls = (
    <>
      {renderBtn({
        icon: "alignLeft",
        title: i18n.t("editor:tb.alignLeft"),
        action: () => editor.chain().focus().setTextAlign("left").run(),
        isActive: () => editor.isActive({ textAlign: "left" }),
      })}
      {renderBtn({
        icon: "alignCenter",
        title: i18n.t("editor:tb.alignCenter"),
        action: () => editor.chain().focus().setTextAlign("center").run(),
        isActive: () => editor.isActive({ textAlign: "center" }),
      })}
      {renderBtn({
        icon: "alignRight",
        title: i18n.t("editor:tb.alignRight"),
        action: () => editor.chain().focus().setTextAlign("right").run(),
        isActive: () => editor.isActive({ textAlign: "right" }),
      })}
      {renderBtn({
        icon: "alignJustify",
        title: i18n.t("editor:tb.alignJustify"),
        action: () => editor.chain().focus().setTextAlign("justify").run(),
        isActive: () => editor.isActive({ textAlign: "justify" }),
      })}
      {renderBtn({
        icon: "indent",
        title: i18n.t("editor:tb.indent"),
        action: () => editor.chain().focus().indentBlock().run(),
      })}
      {renderBtn({
        icon: "outdent",
        title: i18n.t("editor:tb.outdent"),
        action: () => editor.chain().focus().outdentBlock().run(),
        isDisabled: () => {
          const attrs = editor.isActive("heading")
            ? editor.getAttributes("heading")
            : editor.getAttributes("paragraph");
          return clampIndent(attrs.indent) <= 0;
        },
      })}
    </>
  );

  const listCtls = (
    <>
      {renderBtn({
        icon: "listBullet",
        title: i18n.t("editor:c.bullet"),
        action: () => editor.chain().focus().toggleBulletList().run(),
        isActive: () => editor.isActive("bulletList"),
      })}
      {renderBtn({
        icon: "listNumber",
        title: i18n.t("editor:c.ordered"),
        action: () => editor.chain().focus().toggleOrderedList().run(),
        isActive: () => editor.isActive("orderedList"),
      })}
    </>
  );

  const checkCtl = (
    <div className={style.colorBtnWrapper}>
      <button
        type="button"
        title={i18n.t("editor:tb.check")}
        onClick={() =>
          setActiveDropdown(activeDropdown === "check" ? null : "check")
        }
        className={`${style.toolbarBtn} ${
          editor.isActive("taskList") || editor.isActive("inlineCheckbox")
            ? style.toolbarBtnActive
            : ""
        }`}
      >
        <Svg type="checkbox" width="18px" height="18px" />
      </button>
      {activeDropdown === "check" && (
        <CheckDropdown editor={editor} onClose={close} />
      )}
    </div>
  );

  return (
    <div className={style.toolbarButtons}>
      {renderBtn({ icon: "formatPaint", title: i18n.t("editor:sheet.painter"), action: painter.toggle, isActive: () => painter.painting })}
      {headingCtl}
      {fontFamilyCtl}
      {fontSizeCtl}
      {boldItalicStrike}
      {textColorCtl}
      {highlightCtl}

      <span className={style.divider} />

      {alignCtls}
      {lineHeightCtl}

      <span className={style.divider} />

      {listCtls}
      {checkCtl}

      <span className={style.divider} />

      {renderBtn({ icon: "search", title: i18n.t("editor:find.find"), action: () => editor.commands.openFind() })}
    </div>
  );
};

export default TipTapToolbar;
