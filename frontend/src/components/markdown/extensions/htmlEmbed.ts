import { Node } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import AppSourceView from "../canvas/AppSourceView";
import CanvasEmbedView, { EMBED_STOP_ATTR } from "../canvas/CanvasEmbedView";
import {
  CANVAS_MAX_BYTES,
  flattenCanvasToHtml,
  normalizeEmbedCodeAttrs,
  payloadFromAttrs,
  serializeCodeEmbed,
  type HtmlEmbedAttrs,
} from "../canvas/canvasModel";

export type { HtmlEmbedAttrs };

export interface HtmlEmbedOptions {
  maxInlineSize: number; // bytes
  /** 거짓이면 앱을 실행하지 않고 코드로만 보인다(다른 학원이 만든 글의 미리 보기) */
  runApps: boolean;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    htmlEmbed: {
      setHtmlEmbed: (options: {
        embedType: "code" | "url";
        content?: string;
        height?: number;
        title?: string;
        html?: string;
        css?: string;
        javascript?: string;
        editing?: boolean;
      }) => ReturnType;
      updateHtmlEmbed: (
        pos: number,
        attrs: Partial<HtmlEmbedAttrs>
      ) => ReturnType;
    };
  }
}

export const HtmlEmbed = Node.create<HtmlEmbedOptions>({
  name: "htmlEmbed",
  group: "block",
  atom: true,

  addOptions() {
    return {
      maxInlineSize: CANVAS_MAX_BYTES,
      runApps: true,
    };
  },

  addAttributes() {
    return {
      embedType: { default: "code" },
      content: { default: "" },
      height: { default: 0 }, // 0 = 기본 높이 (effectiveCanvasHeight)
      title: { default: "" },
      html: { default: "" },
      css: { default: "" },
      javascript: { default: "" },
      editing: { default: false, rendered: false },
    };
  },

  parseHTML() {
    return [
      {
        tag: "div[data-html-embed]",
        getAttrs: (dom) => {
          const el = dom as HTMLElement;
          const embedType =
            (el.getAttribute("data-embed-type") as "code" | "url") || "code";
          const raw = el.getAttribute("data-embed-content") || "";
          const content = embedType === "code" ? safeAtob(raw) : raw;
          const height = parseInt(
            el.getAttribute("data-embed-height") || "0",
            10
          );
          if (embedType === "url") {
            return { embedType, content, height: height || 0 };
          }
          return normalizeEmbedCodeAttrs({ content, height: height || 0 });
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    const attrs = HTMLAttributes as HtmlEmbedAttrs;
    const { embedType, height } = attrs;
    const payload = embedType === "code" ? payloadFromAttrs(attrs) : null;
    const encodedContent =
      embedType === "code" && payload
        ? safeBtoa(flattenCanvasToHtml(payload))
        : attrs.content;
    return [
      "div",
      {
        "data-html-embed": "",
        "data-embed-type": embedType,
        "data-embed-content": encodedContent,
        ...(height ? { "data-embed-height": String(height) } : {}),
      },
    ];
  },

  addStorage() {
    return {
      markdown: {
        serialize(state: any, node: any) {
          const h = node.attrs.height;
          const heightSuffix = h ? `:${h}` : "";
          if (node.attrs.embedType === "url") {
            state.write(`![embed${heightSuffix}](${node.attrs.content})`);
          } else {
            state.write(
              serializeCodeEmbed(payloadFromAttrs(node.attrs), h || 0)
            );
          }
          state.closeBlock(node);
        },
        parse: {
          // 파싱은 transformSpecialNodes에서 처리
        },
      },
    };
  },

  addNodeView() {
    const live = ReactNodeViewRenderer(CanvasEmbedView, {
      // 툴바·코드 편집기·높이 손잡이 안의 입력은 ProseMirror가 가로채지 않게 한다.
      stopEvent: ({ event }) => {
        const target = event.target;
        return (
          target instanceof Element &&
          target.closest(`[${EMBED_STOP_ATTR}]`) != null
        );
      },
    });
    const source = ReactNodeViewRenderer(AppSourceView);
    const { runApps } = this.options;
    return (props) => (runApps || props.node.attrs.embedType === "url" ? live : source)(props);
  },

  addCommands() {
    return {
      setHtmlEmbed:
        (options) =>
        ({ commands }) => {
          const attrs =
            options.embedType === "url"
              ? {
                  embedType: "url" as const,
                  content: options.content || "",
                  height: options.height ?? 0,
                  editing: false,
                }
              : {
                  ...normalizeEmbedCodeAttrs(options),
                  editing: options.editing ?? false,
                };
          return commands.insertContent({
            type: this.name,
            attrs,
          });
        },
      updateHtmlEmbed:
        (pos, attrs) =>
        ({ tr, dispatch, state }) => {
          const current = state.doc.nodeAt(pos);
          if (!current || current.type.name !== "htmlEmbed") return false;
          const nextType = attrs.embedType ?? current.attrs.embedType;
          const next =
            nextType === "url"
              ? {
                  ...current.attrs,
                  ...attrs,
                  embedType: "url" as const,
                  editing: false,
                }
              : {
                  ...normalizeEmbedCodeAttrs({
                    content: attrs.content ?? current.attrs.content,
                    height: attrs.height ?? current.attrs.height,
                    title: attrs.title ?? current.attrs.title,
                    html: attrs.html ?? current.attrs.html,
                    css: attrs.css ?? current.attrs.css,
                    javascript: attrs.javascript ?? current.attrs.javascript,
                  }),
                  editing: attrs.editing ?? current.attrs.editing ?? false,
                };
          if (dispatch) {
            dispatch(tr.setNodeMarkup(pos, undefined, next));
          }
          return true;
        },
    };
  },
});

// Base64 인코딩/디코딩 (유니코드 지원)
function safeBtoa(str: string): string {
  try {
    return btoa(
      encodeURIComponent(str).replace(/%([0-9A-F]{2})/g, (_, p1) =>
        String.fromCharCode(parseInt(p1, 16))
      )
    );
  } catch {
    return btoa(unescape(encodeURIComponent(str)));
  }
}

function safeAtob(str: string): string {
  try {
    return decodeURIComponent(
      atob(str)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
  } catch {
    return "";
  }
}

export { safeBtoa, safeAtob };
