/**
 * 쪽에 관한 노드 둘.
 * - pageBreak: 여기서 쪽을 넘긴다.
 * - pageSetup: 용지 모양(방향·여백·머리글·바닥글·쪽 번호). 본문에는 보이지 않고 늘 문서 맨 앞에 하나만 있다.
 */
import { Node, mergeAttributes } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { isPlainPage, PAGE_SETUP_ATTR, pageSetupOf, PLAIN_PAGE, TPageSetup } from "utils/pageSetup";
import { attributeText } from "./attributeText";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    pageNodes: {
      setPageBreak: () => ReturnType;
      /** 바꾼 것만 준다. 모두 기본이면 노드를 없앤다 */
      setPageSetup: (setup: Partial<TPageSetup>) => ReturnType;
    };
  }
}

type MdState = { write: (text: string) => void; closeBlock: (node: PMNode) => void };

export const PageBreak = Node.create({
  name: "pageBreak",
  group: "block",
  atom: true,

  parseHTML: () => [{ tag: "div[data-page-break]" }],
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes(HTMLAttributes, { "data-page-break": "" })],

  addStorage: () => ({
    markdown: {
      serialize(state: MdState, node: PMNode) {
        state.write('<div data-page-break=""></div>');
        state.closeBlock(node);
      },
      parse: {},
    },
  }),

  addCommands() {
    return {
      setPageBreak:
        () =>
        ({ state, commands }) => {
          const { $from } = state.selection;
          const at = (pos: number) => commands.insertContentAt(pos, { type: this.name }, { updateSelection: false });
          if (!$from.depth) return at(state.selection.to);
          // 표·목록 안에서는 그 덩어리 뒤에서 나눈다
          if ($from.depth > 1) return at($from.after(1));
          // 글 가운데면 커서에서 문단을 가르고, 커서는 다음 쪽에 남는다
          if ($from.parentOffset > 0) commands.splitBlock();
          return at(state.tr.selection.$from.before(1));
        },
    };
  },
});

/** 문서의 용지 모양 노드와 자리 */
const findSetup = (doc: PMNode) => {
  const found: { node: PMNode; pos: number }[] = [];
  doc.forEach((node, pos) => {
    if (node.type.name === "pageSetup") found.push({ node, pos });
  });
  return found;
};
export const documentPageSetup = (doc: PMNode): TPageSetup => pageSetupOf(findSetup(doc)[0]?.node.attrs);

const CHANGE = "pageSetup";
const NAMES = Object.keys(PLAIN_PAGE) as (keyof TPageSetup)[];

export const PageSetup = Node.create({
  name: "pageSetup",
  group: "block",
  atom: true,
  selectable: false,
  draggable: false,

  addAttributes: () =>
    Object.fromEntries(
      NAMES.map((name) => [
        name,
        {
          default: PLAIN_PAGE[name],
          parseHTML: (element: HTMLElement) => pageSetupOf(element.dataset)[name],
          renderHTML: (attributes: Record<string, unknown>) => (attributes[name] === PLAIN_PAGE[name] ? {} : { [`data-${name}`]: String(attributes[name]) }),
        },
      ]),
    ),

  parseHTML: () => [{ tag: `div[${PAGE_SETUP_ATTR}]` }],
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes(HTMLAttributes, { [PAGE_SETUP_ATTR]: "" })],

  addStorage: () => ({
    markdown: {
      serialize(state: MdState, node: PMNode) {
        const changed = NAMES.filter((name) => node.attrs[name] !== PLAIN_PAGE[name]).map((name) => ` data-${name}="${attributeText(String(node.attrs[name]))}"`);
        state.write(`<div ${PAGE_SETUP_ATTR}=""${changed.join("")}></div>`);
        state.closeBlock(node);
      },
      parse: {},
    },
  }),

  addCommands() {
    return {
      setPageSetup:
        (changes) =>
        ({ tr, dispatch }) => {
          const [now] = findSetup(tr.doc);
          const next = pageSetupOf({ ...documentPageSetup(tr.doc), ...changes });
          tr.setMeta(CHANGE, true);
          if (now && isPlainPage(next)) tr.delete(now.pos, now.pos + now.node.nodeSize);
          else if (now) tr.setNodeMarkup(now.pos, undefined, next);
          else if (!isPlainPage(next)) tr.insert(0, this.type.create(next));
          dispatch?.(tr);
          return true;
        },
    };
  },

  addProseMirrorPlugins() {
    const { type } = this;
    return [
      new Plugin({
        key: new PluginKey("pageSetupPlace"),
        // 보이지 않는 노드라 모두 고르고 지우거나 앞에 글을 붙이면 사라지거나 밀린다. 용지에서 바꾼 것이 아니면 제자리에 되돌린다.
        appendTransaction(transactions, before, after) {
          if (!transactions.some(({ docChanged }) => docChanged)) return null;
          // 되돌리기와 문서를 통째로 넣는 일(setContent)은 그 문서를 그대로 따른다
          const isGiven = transactions.some((tr) => tr.getMeta(CHANGE) || tr.getMeta("history$") || tr.getMeta("preventUpdate") !== undefined);
          const found = findSetup(after.doc);
          const lost = !found.length && !isGiven ? findSetup(before.doc)[0]?.node : undefined;
          if (lost) return after.tr.insert(0, type.create(lost.attrs)).setMeta(CHANGE, true);
          if (!found.length || (found.length === 1 && found[0].pos === 0)) return null;
          const tr = after.tr.setMeta(CHANGE, true);
          for (const { node, pos } of found.slice().reverse()) tr.delete(pos, pos + node.nodeSize);
          return tr.insert(0, type.create(found[0].node.attrs));
        },
      }),
    ];
  },
});
