/** 목차. 문서에는 자리만 있고, 보일 때마다 제목에서 만든다. */
import i18n from "i18n";
import { type Editor, Node, mergeAttributes } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { collectHeadings, type OutlineItem } from "../documentOutline";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    tableOfContents: { insertToc: () => ReturnType };
  }
}

/** 이 단계까지의 제목이 목차에 든다 */
const DEEPEST = 3;
export const tocItems = (doc: PMNode): OutlineItem[] => collectHeadings(doc).filter(({ level }) => level <= DEEPEST);

/** 목차를 그린다. 가장 높은 제목이 맨 왼쪽에 온다 */
const draw = (box: HTMLElement, editor: Editor) => {
  const items = tocItems(editor.state.doc);
  const top = Math.min(...items.map(({ level }) => level));
  box.replaceChildren(
    ...items.map(({ text, level }, index) => {
      const link = document.createElement("a");
      link.textContent = text;
      link.style.paddingLeft = `${(level - top) * 1.4}em`;
      link.addEventListener("click", (event) => {
        event.preventDefault();
        const target = tocItems(editor.state.doc)[index];
        (target && (editor.view.nodeDOM(target.pos) as HTMLElement | null))?.scrollIntoView({ block: "start", behavior: "smooth" });
      });
      return link;
    }),
  );
  if (!items.length && editor.isEditable) box.textContent = i18n.t("editor:toc.name");
};

export const TableOfContents = Node.create({
  name: "tableOfContents",
  group: "block",
  atom: true,

  parseHTML: () => [{ tag: "div[data-toc]" }],
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes(HTMLAttributes, { "data-toc": "" })],

  addStorage: () => ({
    markdown: {
      serialize(state: { write: (text: string) => void; closeBlock: (node: PMNode) => void }, node: PMNode) {
        state.write('<div data-toc=""></div>');
        state.closeBlock(node);
      },
      parse: {},
    },
  }),

  addCommands() {
    return {
      insertToc:
        () =>
        ({ commands }) =>
          commands.insertContent({ type: this.name }),
    };
  },

  addNodeView() {
    // 편집기는 화면에 붙을 때 노드의 그림을 새로 만들므로 여기서도 그린다
    return ({ editor }) => {
      const dom = document.createElement("div");
      dom.setAttribute("data-toc", "");
      dom.contentEditable = "false";
      draw(dom, editor);
      return { dom, ignoreMutation: () => true };
    };
  },

  addProseMirrorPlugins() {
    const { editor } = this;
    return [
      new Plugin({
        key: new PluginKey("tableOfContents"),
        view: () => ({
          update: (view: EditorView, before) => {
            if (before.doc !== view.state.doc) view.dom.querySelectorAll<HTMLElement>("[data-toc]").forEach((box) => draw(box, editor));
          },
        }),
      }),
    ];
  },
});
