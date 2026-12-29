import { InputRule, Node } from "@tiptap/core";
import katex from "katex";
import i18n from "i18n";
import { applyMathNodeUpdate } from "./mathNodeUpdate";
import { setupMathMarkdownIt } from "./mathMarkdownIt";
import { resolveDollarsInDom } from "../mathDom";

export type MathEditRequest = {
  latex: string;
  mode: "inline" | "block";
  pos: number;
};

type MathInlineStorage = {
  markdown: {
    serialize: (state: any, node: any) => void;
    parse: Record<string, unknown>;
  };
  openEdit: ((req: MathEditRequest) => void) | null;
};

const openMathEdit = (
  editor: any,
  latex: string,
  mode: "inline" | "block",
  getPos: () => number | undefined
) => {
  const openEdit = (editor.storage as { mathInline?: MathInlineStorage })
    ?.mathInline?.openEdit;
  if (!openEdit || typeof getPos !== "function") return;
  const pos = getPos();
  if (pos == null) return;
  openEdit({ latex, mode, pos });
};

/**
 * 입력 중 `$x^2$`를 닫는 달러를 치는 순간 수식으로 바꾼다.
 * 여는 달러 바로 뒤와 닫는 달러 바로 앞이 공백이면 수식으로 보지 않는다(`$5, 점심 $6`은 글자다).
 * 바뀐 직후 Backspace(입력 규칙 되돌리기)나 실행 취소로 글자로 되돌릴 수 있다.
 */
export const TYPED_INLINE_MATH =
  /(?:^|[^$\\])(\$([^\s$](?:[^$\n]*[^\s$])?)\$)$/;

// 인라인 수식: $...$
export const MathInline = Node.create({
  name: "mathInline",
  group: "inline",
  inline: true,
  atom: true,

  addAttributes() {
    return {
      latex: { default: "" },
    };
  },

  parseHTML() {
    return [
      {
        tag: "span[data-math-inline]",
        getAttrs: (dom) => ({
          latex: (dom as HTMLElement).getAttribute("data-latex") || "",
        }),
      },
    ];
  },

  renderHTML({ node }) {
    return [
      "span",
      { "data-math-inline": "", "data-latex": node.attrs.latex },
      `$${node.attrs.latex}$`,
    ];
  },

  addInputRules() {
    return [
      new InputRule({
        find: TYPED_INLINE_MATH,
        handler: ({ state, range, match }) => {
          const typed = match[1];
          const latex = match[2];
          // 찾은 글 앞에 달러가 아닌 글자 하나가 붙어 있을 수 있다. 그 뒤부터가 여는 달러다.
          const start = range.from + (match[0].length - typed.length);
          const inCode = state.doc
            .resolve(start)
            .marks()
            .some((mark) => mark.type.name === "code");
          // 여는 백틱만 치고 닫지 않은 동안은 코드로 쓰는 중이다.
          const $start = state.doc.resolve(start);
          const before = $start.parent.textBetween(0, $start.parentOffset);
          const openBacktick = (before.match(/`/g) || []).length % 2 === 1;
          if (inCode || openBacktick || !latex) return null;
          state.tr.replaceWith(start, range.to, this.type.create({ latex }));
        },
      }),
    ];
  },

  addStorage() {
    return {
      markdown: {
        serialize(state: any, node: any) {
          state.write(`$${node.attrs.latex}$`);
        },
        parse: {},
      },
      openEdit: null as ((req: MathEditRequest) => void) | null,
    };
  },

  addNodeView() {
    return ({ node, editor, getPos }) => {
      const span = document.createElement("span");
      span.className = "math-inline-node";
      // 읽기 전용 보기(게시글 등)에서는 편집 안내를 띄우지 않는다
      if (editor.isEditable) {
        span.style.cursor = "pointer";
        span.title = i18n.t("editor:math.dblclickEdit");
      }

      const renderMath = (latex: string) => {
        try {
          katex.render(latex, span, {
            throwOnError: false,
            displayMode: false,
          });
        } catch {
          span.textContent = `$${latex}$`;
        }
      };

      let currentLatex = node.attrs.latex ?? "";
      renderMath(currentLatex);

      span.addEventListener("dblclick", (e) => {
        e.preventDefault();
        e.stopPropagation();
        openMathEdit(editor, currentLatex, "inline", getPos as any);
      });

      return {
        dom: span,
        stopEvent: () => false,
        update: (updatedNode: any) =>
          applyMathNodeUpdate(
            "mathInline",
            updatedNode,
            currentLatex,
            (latex) => {
              currentLatex = latex;
              renderMath(latex);
            }
          ),
      };
    };
  },
});

// 블록 수식: $$...$$
export const MathBlock = Node.create({
  name: "mathBlock",
  group: "block",
  atom: true,

  addAttributes() {
    return {
      latex: { default: "" },
    };
  },

  parseHTML() {
    return [
      {
        tag: "div[data-math-block]",
        getAttrs: (dom) => ({
          latex: (dom as HTMLElement).getAttribute("data-latex") || "",
        }),
      },
    ];
  },

  renderHTML({ node }) {
    return [
      "div",
      { "data-math-block": "", "data-latex": node.attrs.latex },
      `$$${node.attrs.latex}$$`,
    ];
  },

  addStorage() {
    return {
      markdown: {
        serialize(state: any, node: any) {
          state.write(`$$\n${node.attrs.latex}\n$$`);
          state.closeBlock(node);
        },
        parse: {
          // 수식 안 역슬래시가 이스케이프로 사라지지 않게 먼저 떼어 낸다.
          setup(markdownit: any) {
            setupMathMarkdownIt(markdownit);
          },
          // HTML 블록 안의 예전 수식 글자를 수식으로 바꾸고, 글자 달러의 표시를 뗀다.
          updateDOM(element: HTMLElement) {
            resolveDollarsInDom(element);
          },
        },
      },
    };
  },

  addNodeView() {
    return ({ node, editor, getPos }) => {
      const div = document.createElement("div");
      div.className = "math-block-node";
      div.style.textAlign = "center";
      div.style.padding = "12px 0";
      if (editor.isEditable) {
        div.style.cursor = "pointer";
        div.title = i18n.t("editor:math.dblclickEdit");
      }

      const renderMath = (latex: string) => {
        try {
          katex.render(latex, div, {
            throwOnError: false,
            displayMode: true,
          });
        } catch {
          div.textContent = `$$${latex}$$`;
        }
      };

      let currentLatex = node.attrs.latex ?? "";
      renderMath(currentLatex);

      div.addEventListener("dblclick", (e) => {
        e.preventDefault();
        e.stopPropagation();
        openMathEdit(editor, currentLatex, "block", getPos as any);
      });

      return {
        dom: div,
        stopEvent: () => false,
        update: (updatedNode: any) =>
          applyMathNodeUpdate(
            "mathBlock",
            updatedNode,
            currentLatex,
            (latex) => {
              currentLatex = latex;
              renderMath(latex);
            }
          ),
      };
    };
  },
});
