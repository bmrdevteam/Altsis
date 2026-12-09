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
import {
  formatToolbarFontSize,
  resolveSelectionFontSize,
} from "./selectionFontSize";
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
      ? `글자 크기 ${fontSizeLabel}px`
      : selectionFontSize.status === "mixed"
        ? "글자 크기가 서로 다릅니다"
        : "글자 크기";
  const currentFontFamily = canonicalFontFamily(textStyle.fontFamily);
  const blockAttrs = editor.isActive("heading")
    ? editor.getAttributes("heading")
    : editor.getAttributes("paragraph");
  const currentLineHeight = clampLineHeight(blockAttrs.lineHeight);
  const fontLabel =
    FONT_OPTIONS.find((opt) =>
      opt.family == null ? !currentFontFamily : opt.family === currentFontFamily
    )?.label ?? "기본";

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
            label: "링크",
            onClick: onLinkClick,
            active: editor.isActive("link"),
          },
          { icon: "image", label: "이미지", onClick: onImageClick },
        ]
      : []),
    {
      icon: "quote",
      label: "인용",
      onClick: () => editor.chain().focus().toggleBlockquote().run(),
      active: editor.isActive("blockquote"),
    },
    {
      icon: "horizontalRule",
      label: "가로줄",
      onClick: () => editor.chain().focus().setHorizontalRule().run(),
    },
    {
      icon: "youtube",
      label: "YouTube",
      onClick: onYouTubeClick,
    },
    {
      icon: "htmlEmbed",
      label: "캔버스",
      onClick: onEmbedClick,
    },
    {
      icon: "math",
      label: "수식",
      onClick: onMathClick,
    },
    {
      icon: "keyboard",
      label: "마크다운 단축 문법",
      onClick: () => setActiveDropdown("shortcuts"),
      skipClose: true,
    },
    ...(enableMention
      ? [
          {
            icon: "mention",
            label: "멘션 (@)",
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
        title="제목"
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
        title="줄간격"
        aria-label="줄간격"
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
        title="글꼴"
        aria-label="글꼴"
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
        title: "굵게",
        action: () => editor.chain().focus().toggleBold().run(),
        isActive: () => editor.isActive("bold"),
      })}
      {renderBtn({
        icon: "italic",
        title: "기울임",
        action: () => editor.chain().focus().toggleItalic().run(),
        isActive: () => editor.isActive("italic"),
      })}
      {renderBtn({
        icon: "strikethrough",
        title: "취소선",
        action: () => editor.chain().focus().toggleStrike().run(),
        isActive: () => editor.isActive("strike"),
      })}
    </>
  );

  const codeCtl = (
    <div className={style.colorBtnWrapper}>
      <button
        type="button"
        title="코드"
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
        title="텍스트 색상"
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
        title="하이라이트"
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
        title: "왼쪽 정렬",
        action: () => editor.chain().focus().setTextAlign("left").run(),
        isActive: () => editor.isActive({ textAlign: "left" }),
      })}
      {renderBtn({
        icon: "alignCenter",
        title: "가운데 정렬",
        action: () => editor.chain().focus().setTextAlign("center").run(),
        isActive: () => editor.isActive({ textAlign: "center" }),
      })}
      {renderBtn({
        icon: "alignRight",
        title: "오른쪽 정렬",
        action: () => editor.chain().focus().setTextAlign("right").run(),
        isActive: () => editor.isActive({ textAlign: "right" }),
      })}
      {renderBtn({
        icon: "alignJustify",
        title: "양쪽 정렬",
        action: () => editor.chain().focus().setTextAlign("justify").run(),
        isActive: () => editor.isActive({ textAlign: "justify" }),
      })}
      {renderBtn({
        icon: "indent",
        title: "들여쓰기",
        action: () => editor.chain().focus().indentBlock().run(),
      })}
      {renderBtn({
        icon: "outdent",
        title: "내어쓰기",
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
        title: "링크 (Ctrl/⌘+K)",
        action: onLinkClick,
        isActive: () => editor.isActive("link"),
      })}
      {renderBtn({
        icon: "image",
        title: "이미지",
        action: onImageClick,
      })}
    </>
  );

  const listCtls = (
    <>
      {renderBtn({
        icon: "listBullet",
        title: "목록",
        action: () => editor.chain().focus().toggleBulletList().run(),
        isActive: () => editor.isActive("bulletList"),
      })}
      {renderBtn({
        icon: "listNumber",
        title: "번호 목록",
        action: () => editor.chain().focus().toggleOrderedList().run(),
        isActive: () => editor.isActive("orderedList"),
      })}
    </>
  );

  const checkCtl = (
    <div className={style.colorBtnWrapper}>
      <button
        type="button"
        title="체크"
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
        title={compact ? "넣기" : "더보기"}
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
            <span>넣기</span>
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
        } ${on ? style.toolbarGroupBtnOn : ""}`}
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
            "글자 모양 (크기, 줄간격, 글꼴, 코드, 색)",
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
            "정렬과 들여쓰기",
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
            "목록 (글머리, 번호, 체크)",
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
