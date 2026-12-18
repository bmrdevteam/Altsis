import { Extension, Node, mergeAttributes } from "@tiptap/core";
import Mention from "@tiptap/extension-mention";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { Node as PMNode } from "@tiptap/pm/model";
import { createGithubSlugger } from "../headingSlug";
import {
  CALLOUT_ICON_PATHS,
  CALLOUT_LABELS,
  normalizeCalloutType,
} from "./callout";

const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * 읽기 전용 화면의 콜아웃 상자. prepareReadonlyMarkdown이 `> [!NOTE]`를
 * `div[data-callout]`로 바꿔 두면 그 안의 본문을 이 노드가 담는다.
 * 예전 게시글 보기(MarkdownViewer)와 같은 class를 써서 모양이 같다.
 */
export const ReadonlyCallout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,

  addAttributes() {
    return {
      type: {
        default: "NOTE",
        parseHTML: (el) => normalizeCalloutType(el.getAttribute("data-callout")),
        renderHTML: () => ({}),
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: "div[data-callout]",
        contentElement: (el) =>
          (el as HTMLElement).querySelector(".md-callout-body") || el,
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    const type = normalizeCalloutType(node.attrs.type);
    const label = CALLOUT_LABELS[type];
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        class: `md-callout md-callout-${type.toLowerCase()}`,
        "data-callout": type,
      }),
      [
        "span",
        { class: "md-callout-icon", "aria-label": label, title: label },
        [
          `${SVG_NS} svg`,
          {
            width: "18",
            height: "18",
            viewBox: "0 0 24 24",
            fill: "currentColor",
            "aria-hidden": "true",
          },
          [`${SVG_NS} path`, { d: CALLOUT_ICON_PATHS[type] }],
        ],
      ],
      ["div", { class: "md-callout-body" }, 0],
    ];
  },

  addStorage() {
    return {
      markdown: {
        serialize(state: any, node: PMNode) {
          state.wrapBlock("> ", null, node, () => {
            state.write(`[!${normalizeCalloutType(node.attrs.type)}]`);
            state.ensureNewLine();
            state.renderContent(node);
          });
        },
        parse: {},
      },
    };
  },
});

/** 읽기 전용 화면의 멘션 칩. 저장 글의 `@[이름](id)`를 칩으로 보여 준다. */
export const ReadonlyMention = Mention.configure({
  HTMLAttributes: { class: "mention-chip" },
});

const headingIdKey = new PluginKey("readonlyHeadingIds");

const headingDecorations = (doc: PMNode): DecorationSet => {
  const slug = createGithubSlugger();
  const decorations: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== "heading") return true;
    decorations.push(
      Decoration.node(pos, pos + node.nodeSize, { id: slug(node.textContent) })
    );
    return false;
  });
  return DecorationSet.create(doc, decorations);
};

/**
 * 제목에 GitHub 방식 id를 붙여 `#제목` 링크(목차)가 예전 보기처럼 이어지게 한다.
 */
export const ReadonlyHeadingIds = Extension.create({
  name: "readonlyHeadingIds",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: headingIdKey,
        state: {
          init: (_, state) => headingDecorations(state.doc),
          apply: (tr, old) =>
            tr.docChanged ? headingDecorations(tr.doc) : old,
        },
        props: {
          decorations: (state) => headingIdKey.getState(state),
        },
      }),
    ];
  },
});
