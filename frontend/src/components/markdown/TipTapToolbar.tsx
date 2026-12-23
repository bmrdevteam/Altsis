import i18n from "i18n";
import { useEffect, useRef, useState } from "react";
import { Editor } from "@tiptap/react";
import { useEditorChromeTick } from "./hooks/useEditorChromeTick";
import Svg from "assets/svg/Svg";
import ColorDropdown from "./ColorDropdown";
import HeadingDropdown, { getHeadingBadge } from "./HeadingDropdown";
import FontSizeDropdown from "./FontSizeDropdown";
import FontFamilyDropdown from "./FontFamilyDropdown";
import LineHeightDropdown from "./LineHeightDropdown";
import CodeDropdown from "./CodeDropdown";
import CheckDropdown from "./CheckDropdown";
import ToolbarMoreMenu, { type MoreMenuItem } from "./ToolbarMoreMenu";
import MarkdownShortcutsHelp from "./MarkdownShortcutsHelp";
import UndoRedoButtons from "./UndoRedoButtons";
import { FONT_OPTIONS, canonicalFontFamily } from "./editorFonts";
import { formatToolbarFontSize, resolveSelectionFontSize } from "./selectionFontSize";
import { clampIndent } from "./blockIndent";
import { clampLineHeight } from "./blockLineHeight";
import ToolbarGroupPanel from "./ToolbarGroupPanel";
import { useTheme } from "contexts/themeContext";
import style from "./markdown.module.scss";

type Props = {
  editor: Editor | null;
  onEmbedClick: () => void;
  onImageClick: () => void;
  onYouTubeClick: () => void;
  onLinkClick: () => void;
  onMathClick: () => void;
  enableMention?: boolean;
  moreExtraItems?: MoreMenuItem[];
};

const TipTapToolbar = ({
  editor,
  onEmbedClick,
  onImageClick,
  onYouTubeClick,
  onLinkClick,
  onMathClick,
  enableMention = false,
  moreExtraItems,
}: Props) => {
  useEditorChromeTick(editor);
  const { designStyle } = useTheme();
  // 새 디자인 스타일: 자주 쓰는 단추만 밖에 두고 나머지는 묶음 메뉴로 접는다
  const compact = designStyle === "modern";
  const rootRef = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  const [openGroup, setOpenGroup] = useState<"text" | "align" | "list" | null>(
    null
  );

  const [activeDropdown, setActiveDropdown] = useState<
    | "textColor"
    | "highlight"
    | "heading"
    | "fontSize"
    | "lineHeight"
    | "fontFamily"
    | "code"
    | "check"
    | "more"
    | "shortcuts"
    | null
  >(null);

  // 좁은 칸에서는 링크·이미지도 넣기 메뉴로 보낸다
  // (툴바 단추 묶음은 내용만큼만 넓어서, 탭까지 담은 툴바 줄 너비로 잰다)
  useEffect(() => {
    const el = rootRef.current;
    if (!compact || !el) return;
    const row = el.closest<HTMLElement>(`.${style.toolbar}`) ?? el;
    const ro = new ResizeObserver(() => setNarrow(row.clientWidth < 760));
    ro.observe(row);
    return () => ro.disconnect();
  }, [compact, editor]);

  if (!editor) return null;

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
  const closeGroup = () => {
    setOpenGroup(null);
    setActiveDropdown(null);
  };
  const toggleGroup = (g: "text" | "align" | "list") => {
    setActiveDropdown(null);
    setOpenGroup(openGroup === g ? null : g);
  };

  const moreItems: MoreMenuItem[] = [
    ...(compact && narrow
      ? [
          {
            icon: "link",
            label: i18n.t("editor:c.link"),
            onClick: onLinkClick,
            active: editor.isActive("link"),
          },
          { icon: "image", label: i18n.t("editor:c.image"), onClick: onImageClick },
        ]
      : []),
    {
      icon: "quote",
      label: i18n.t("editor:tb.quote"),
      onClick: () => editor.chain().focus().toggleBlockquote().run(),
      active: editor.isActive("blockquote"),
    },
    {
      icon: "horizontalRule",
      label: i18n.t("editor:tb.hr"),
      onClick: () => editor.chain().focus().setHorizontalRule().run(),
    },
    {
      icon: "youtube",
      label: "YouTube",
      onClick: onYouTubeClick,
    },
    {
      icon: "htmlEmbed",
      label: i18n.t("editor:c.canvas"),
      onClick: onEmbedClick,
    },
    {
      icon: "math",
      label: i18n.t("editor:c.math"),
      onClick: onMathClick,
    },
    {
      icon: "keyboard",
      label: i18n.t("editor:tb.shortcuts"),
      onClick: () => setActiveDropdown("shortcuts"),
      skipClose: true,
    },
    ...(enableMention
      ? [
          {
            icon: "mention",
            label: i18n.t("editor:tb.mention"),
            onClick: () => editor.chain().focus().insertContent("@").run(),
          },
        ]
      : []),
    ...(moreExtraItems ?? []),
  ];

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
    </>
  );

  const codeCtl = (
    <div className={style.colorBtnWrapper}>
      <button
        type="button"
        title={i18n.t("editor:c.code")}
        onClick={() =>
          setActiveDropdown(activeDropdown === "code" ? null : "code")
        }
        className={`${style.toolbarBtn} ${
          editor.isActive("code") || editor.isActive("codeBlock")
            ? style.toolbarBtnActive
            : ""
        }`}
      >
        <Svg type="code" width="18px" height="18px" />
      </button>
      {activeDropdown === "code" && (
        <CodeDropdown editor={editor} onClose={close} />
      )}
    </div>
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

  const linkImageCtls = (
    <>
      {renderBtn({
        icon: "link",
        title: i18n.t("editor:tb.linkShortcut"),
        action: onLinkClick,
        isActive: () => editor.isActive("link"),
      })}
      {renderBtn({
        icon: "image",
        title: i18n.t("editor:c.image"),
        action: onImageClick,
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

  const moreCtl = (
    <div className={style.colorBtnWrapper}>
      <button
        type="button"
        title={i18n.t(compact ? "editor:tb.insert" : "editor:tb.more")}
        onClick={() =>
          setActiveDropdown(
            activeDropdown === "more" || activeDropdown === "shortcuts"
              ? null
              : "more"
          )
        }
        className={`${style.toolbarBtn} ${
          compact ? `${style.toolbarGroupBtn} ${style.toolbarInsertBtn}` : ""
        } ${
          activeDropdown === "more" || activeDropdown === "shortcuts"
            ? compact
              ? style.toolbarGroupBtnOpen
              : style.toolbarBtnActive
            : ""
        }`}
      >
        {compact ? (
          <>
            <Svg type="plus" width="16px" height="16px" />
            <span>{i18n.t("editor:tb.insert")}</span>
            <Svg type="caretDown" width="12px" height="12px" />
          </>
        ) : (
          <Svg type="horizontalDots" width="18px" height="18px" />
        )}
      </button>
      {activeDropdown === "more" && (
        <ToolbarMoreMenu items={moreItems} onClose={close} />
      )}
      {activeDropdown === "shortcuts" && (
        <MarkdownShortcutsHelp onClose={close} />
      )}
    </div>
  );

  if (compact) {
    const align = editor.isActive({ textAlign: "center" })
      ? "alignCenter"
      : editor.isActive({ textAlign: "right" })
        ? "alignRight"
        : editor.isActive({ textAlign: "justify" })
          ? "alignJustify"
          : "alignLeft";
    const listIcon = editor.isActive("orderedList")
      ? "listNumber"
      : editor.isActive("taskList") || editor.isActive("inlineCheckbox")
        ? "checkbox"
        : "listBullet";
    const inList =
      editor.isActive("bulletList") ||
      editor.isActive("orderedList") ||
      editor.isActive("taskList") ||
      editor.isActive("inlineCheckbox");
    const groupBtn = (
      g: "text" | "align" | "list",
      title: string,
      content: React.ReactNode,
      on?: boolean
    ) => (
      <button
        type="button"
        title={title}
        aria-label={title}
        aria-expanded={openGroup === g}
        onClick={() => toggleGroup(g)}
        className={`${style.toolbarBtn} ${style.toolbarGroupBtn} ${
          openGroup === g ? style.toolbarGroupBtnOpen : ""
        } ${on ? style.toolbarBtnActive : ""}`}
      >
        {content}
        <Svg type="caretDown" width="12px" height="12px" />
      </button>
    );

    return (
      <div className={style.toolbarButtons} ref={rootRef}>
        <UndoRedoButtons editor={editor} />
        <span className={style.divider} />

        {headingCtl}
        {boldItalicStrike}

        <div className={style.colorBtnWrapper}>
          {groupBtn(
            "text",
            i18n.t("editor:tb.groupText"),
            <span className={style.toolbarGroupAa}>Aa</span>
          )}
          {openGroup === "text" && (
            <ToolbarGroupPanel onClose={closeGroup}>
              {fontSizeCtl}
              {lineHeightCtl}
              {fontFamilyCtl}
              <span className={style.divider} />
              {codeCtl}
              {textColorCtl}
              {highlightCtl}
            </ToolbarGroupPanel>
          )}
        </div>

        <span className={style.divider} />

        <div className={style.colorBtnWrapper}>
          {groupBtn(
            "align",
            i18n.t("editor:tb.groupAlign"),
            <Svg type={align} width="18px" height="18px" />
          )}
          {openGroup === "align" && (
            <ToolbarGroupPanel onClose={closeGroup}>
              {alignCtls}
            </ToolbarGroupPanel>
          )}
        </div>

        <div className={style.colorBtnWrapper}>
          {groupBtn(
            "list",
            i18n.t("editor:tb.groupList"),
            <Svg type={listIcon} width="18px" height="18px" />,
            inList
          )}
          {openGroup === "list" && (
            <ToolbarGroupPanel onClose={closeGroup}>
              {listCtls}
              {checkCtl}
            </ToolbarGroupPanel>
          )}
        </div>

        <span className={style.divider} />

        {!narrow && linkImageCtls}
        {moreCtl}
      </div>
    );
  }

  return (
    <div className={style.toolbarButtons}>
      <UndoRedoButtons editor={editor} />
      <span className={style.divider} />

      {headingCtl}
      {fontSizeCtl}
      {lineHeightCtl}
      {fontFamilyCtl}
      {boldItalicStrike}
      {codeCtl}
      {textColorCtl}
      {highlightCtl}

      <span className={style.divider} />

      {alignCtls}

      <span className={style.divider} />

      {linkImageCtls}
      {listCtls}
      {checkCtl}
      {moreCtl}
    </div>
  );
};

export default TipTapToolbar;
