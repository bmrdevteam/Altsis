import i18n from "i18n";
import type { AnyExtension } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "tiptap-markdown";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import Youtube from "@tiptap/extension-youtube";
import TextAlign from "@tiptap/extension-text-align";
import Color from "@tiptap/extension-color";
import { normalizeCssColor } from "./cssColor";
import Highlight from "@tiptap/extension-highlight";
import { TableRow, TableCell, TableHeader } from "@tiptap/extension-table";
import Mention from "@tiptap/extension-mention";
import { ResizableImage } from "./extensions/resizableImage";
import { InlineCheckbox } from "./extensions/inlineCheckbox";
import {
  SlashCommand,
  type SlashDialogActions,
} from "./extensions/slashCommand";
import { HtmlEmbed } from "./extensions/htmlEmbed";
import { MathInline, MathBlock } from "./extensions/mathExtension";
import { createMentionSuggestion } from "./extensions/mentionSuggestion";
import { tableCellStyleAttributes } from "./tableCellAttributes";
import { StyledTable } from "./tableMarkdown";
import { AlignedHeading, AlignedParagraph } from "./extensions/alignedBlocks";
import { StyledTextStyle } from "./extensions/styledTextStyle";
import { CalloutInEditor } from "./extensions/calloutInEditor";
import { FindReplace } from "./extensions/findReplace";
import { PasteOptions } from "./extensions/pasteOptions";
import { ExternalEditReviewExtension } from "./extensions/externalEditReview";
import { Footnote } from "./extensions/footnote";
import { PageBreak, PageSetup } from "./extensions/pageNodes";
import { Subscript, Superscript } from "./extensions/scriptMarks";
import { TableOfContents } from "./extensions/tableOfContents";
import { SelectionShare } from "./extensions/selectionShare";
import {
  LosslessBulletList,
  LosslessCodeBlock,
  LosslessText,
  serializeBulletLikeList,
} from "./extensions/losslessNodes";
import {
  ReadonlyCallout,
  ReadonlyHeadingIds,
  ReadonlyMention,
} from "./extensions/readonlyBlocks";

export type CreateMarkdownExtensionsOptions = {
  /** false면 슬래시·플레이스홀더 없이 조회용 스키마만 구성 */
  editable?: boolean;
  /** 거짓이면 HTML 앱 블록을 실행하지 않는다 */
  runApps?: boolean;
  placeholder?: string;
  searchMentionUsers?: (query: string) => Promise<any[]>;
  getSlashActions?: () => SlashDialogActions;
  /** 그 화면에서만 쓰는 노드(출력 양식의 자리 등) */
  extraExtensions?: AnyExtension[];
};

const YoutubeMarkdown = Youtube.extend({
  addStorage() {
    return {
      markdown: {
        serialize(state: any, node: any) {
          state.write(`![youtube](${node.attrs.src})`);
          state.closeBlock(node);
        },
        parse: {},
      },
    };
  },
});

/** style 속성에 적힌 마지막 color 값(겹친 span은 안쪽 색이 뒤에 온다). */
const readInlineColor = (element: HTMLElement): string => {
  const declarations = (element.getAttribute("style") || "")
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean);
  for (let i = declarations.length - 1; i >= 0; i -= 1) {
    const colon = declarations[i].indexOf(":");
    if (colon < 0) continue;
    if (declarations[i].slice(0, colon).trim().toLowerCase() === "color") {
      return declarations[i].slice(colon + 1);
    }
  }
  return element.style.color || "";
};

/**
 * 글자색을 불러올 때 한 가지 표기로 맞춘다. 기본 확장은 색이 없는 span에서 빈 문자열을,
 * 브라우저를 거친 색에서 rgb()를 돌려줘 저장할 때마다 값이 달라진다.
 */
const NormalizedColor = Color.extend({
  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          color: {
            default: null,
            parseHTML: (element: HTMLElement) =>
              normalizeCssColor(readInlineColor(element).replace(/['"]+/g, "")),
            renderHTML: (attributes: { color?: string | null }) =>
              attributes.color ? { style: `color: ${attributes.color}` } : {},
          },
        },
      },
    ];
  },
});

/** 체크리스트도 글머리 목록과 같은 기호 규칙을 쓴다(불러오기는 기본 동작). */
const LosslessTaskList = TaskList.extend({
  addStorage() {
    return { markdown: { serialize: serializeBulletLikeList } };
  },
});

const MentionMarkdown = Mention.extend({
  addStorage() {
    return {
      markdown: {
        serialize(state: any, node: any) {
          state.write(`@[${node.attrs.label || ""}](${node.attrs.id || ""})`);
        },
        parse: {},
      },
    };
  },
});

/**
 * 편집기·조회 화면이 같은 TipTap 스키마를 쓰도록 확장을 한곳에서 만든다.
 */
export const createMarkdownExtensions = (
  options: CreateMarkdownExtensionsOptions = {}
): AnyExtension[] => {
  const {
    editable = true,
    runApps = true,
    placeholder = i18n.t("editor:md.placeholder"),
    searchMentionUsers,
    getSlashActions,
    extraExtensions = [],
  } = options;

  const extensions: AnyExtension[] = [
    StarterKit.configure({
      heading: false,
      paragraph: false,
      link: false,
      // 아래 세 가지는 왕복 계약을 지키는 직렬화로 바꿔 끼운다(extensions/losslessNodes.ts)
      text: false,
      codeBlock: false,
      bulletList: false,
    }),
    LosslessText,
    LosslessCodeBlock,
    LosslessBulletList,
    AlignedParagraph,
    AlignedHeading,
    Markdown.configure({
      html: true,
      tightLists: true,
      bulletListMarker: "-",
      transformPastedText: true,
      transformCopiedText: false,
      // 읽기 전용 보기는 예전 게시글 보기처럼 글 속 주소를 링크로 보여 준다.
      linkify: !editable,
    }),
    LosslessTaskList,
    TaskItem.configure({ nested: true }),
    InlineCheckbox,
    Link.configure({
      openOnClick: !editable,
      HTMLAttributes: { rel: "noopener noreferrer", target: "_blank" },
    }),
    ResizableImage,
    YoutubeMarkdown.configure({
      controls: true,
      nocookie: true,
    }),
    TextAlign.configure({
      types: ["heading", "paragraph"],
      alignments: ["left", "center", "right", "justify"],
    }),
    StyledTextStyle,
    NormalizedColor,
    Highlight.configure({ multicolor: true }),
    StyledTable.configure({ resizable: true }),
    TableRow,
    TableCell.extend({
      addAttributes() {
        return {
          ...this.parent?.(),
          ...tableCellStyleAttributes,
        };
      },
    }),
    TableHeader.extend({
      addAttributes() {
        return {
          ...this.parent?.(),
          ...tableCellStyleAttributes,
        };
      },
    }),
    HtmlEmbed.configure({ runApps }),
    MathInline,
    MathBlock,
    Superscript,
    Subscript,
    PageSetup,
    PageBreak,
    TableOfContents,
    Footnote,
  ];

  if (editable) {
    extensions.push(
      Placeholder.configure({ placeholder }),
      CalloutInEditor,
      FindReplace,
      PasteOptions,
      ExternalEditReviewExtension,
      SelectionShare
    );
    if (getSlashActions) {
      extensions.push(
        SlashCommand.configure({
          getActions: getSlashActions,
        })
      );
    }
  }

  if (searchMentionUsers) {
    extensions.push(
      MentionMarkdown.configure({
        HTMLAttributes: { class: "mention-chip" },
        suggestion: createMentionSuggestion(searchMentionUsers),
      })
    );
  }

  if (!editable) {
    // 읽기 전용 보기: 콜아웃 상자, 멘션 칩, 제목 id (prepareReadonlyMarkdown과 짝)
    extensions.push(ReadonlyCallout, ReadonlyHeadingIds);
    if (!searchMentionUsers) extensions.push(ReadonlyMention);
  }

  return [...extensions, ...extraExtensions];
};
