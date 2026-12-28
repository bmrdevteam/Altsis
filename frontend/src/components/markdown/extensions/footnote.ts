/** 각주. 글은 노드가 품고, 번호는 놓인 차례대로 CSS가 매기며(markdown.module.scss), 글의 목록은 문서 끝에 그린다. */
import i18n from "i18n";
import { Node } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { attributeText } from "./attributeText";

export type FootnoteEdit = { pos: number; text: string };
type Storage = { openEdit: ((edit: FootnoteEdit) => void) | null };

const key = new PluginKey<DecorationSet>("footnotes");

export const footnoteTexts = (doc: PMNode): string[] => {
  const texts: string[] = [];
  doc.descendants((node) => {
    if (node.type.name === "footnote") texts.push(String(node.attrs.text));
  });
  return texts;
};

const listOf = (texts: string[]) => {
  const box = document.createElement("section");
  box.setAttribute("data-footnotes", "");
  box.setAttribute("aria-label", i18n.t("editor:footnote.name"));
  box.contentEditable = "false";
  const list = document.createElement("ol");
  list.append(
    ...texts.map((text) => {
      const item = document.createElement("li");
      item.textContent = text;
      return item;
    }),
  );
  box.append(list);
  return box;
};
const decorate = (doc: PMNode) => {
  const texts = footnoteTexts(doc);
  if (!texts.length) return DecorationSet.empty;
  return DecorationSet.create(doc, [Decoration.widget(doc.content.size, () => listOf(texts), { side: 1, key: texts.join("\n"), ignoreSelection: true })]);
};

export const Footnote = Node.create<Record<string, never>, Storage & { markdown: object }>({
  name: "footnote",
  group: "inline",
  inline: true,
  atom: true,

  addAttributes: () => ({
    text: {
      default: "",
      parseHTML: (element: HTMLElement) => element.getAttribute("data-footnote") ?? "",
      renderHTML: ({ text }: { text?: string }) => ({ "data-footnote": text }),
    },
  }),

  // 위첨자(sup)보다 먼저 읽는다
  parseHTML: () => [{ tag: "sup[data-footnote]", priority: 100 }],
  renderHTML: ({ HTMLAttributes }) => ["sup", HTMLAttributes],

  addStorage: () => ({
    openEdit: null,
    markdown: {
      serialize(state: { write: (text: string) => void }, node: PMNode) {
        state.write(`<sup data-footnote="${attributeText(String(node.attrs.text))}"></sup>`);
      },
      parse: {},
    },
  }),

  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement("sup");
      dom.setAttribute("data-footnote", node.attrs.text);
      dom.title = node.attrs.text;
      return { dom };
    };
  },

  addProseMirrorPlugins() {
    const { editor, storage } = this;
    return [
      new Plugin({
        key,
        state: { init: (_, { doc }) => decorate(doc), apply: (tr, old) => (tr.docChanged ? decorate(tr.doc) : old) },
        props: {
          decorations: (state) => key.getState(state),
          handleClickOn: (_view, _pos, node, pos) => {
            if (node.type.name !== "footnote" || !editor.isEditable || !storage.openEdit) return false;
            storage.openEdit({ pos, text: node.attrs.text });
            return true;
          },
        },
      }),
    ];
  },
});
