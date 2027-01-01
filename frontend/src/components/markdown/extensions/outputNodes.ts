/**
 * 「출력」의 자리(utils/activityOutput/marks.ts). 활동의 「출력」을 만들고 보는 화면에서만 넣는다.
 * 다른 글(보드 글, 응답 문서)에서는 이 노드가 없어 결재란을 흉내 낼 수 없다.
 */
import { InputRule, Node } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import type { Editor } from "@tiptap/react";
import { attributeText } from "./attributeText";

export type TOutputStep = { label: string; name: string; status: string; date: string };
export type TOutputNodeOptions = {
  /** 편집할 때 자리에 보일 이름. 문항 이름이 바뀌어도 지금 이름이 보인다. 없어진 문항이면 null */
  labelOf?: (key: string) => string | null;
  /** `{{이름}}`을 쓰면 그 자리의 열쇠. 모르는 이름이면 null(쓴 글 그대로 둔다) */
  keyOf?: (text: string) => string | null;
  stepsOf?: (fieldId: string) => TOutputStep[] | null;
  onReady?: (editor: Editor) => void;
  missing?: string;
  approvalName?: string;
};
type MdState = { write: (text: string) => void; closeBlock: (node: PMNode) => void };

/** 길게 쓴 답(data-output="long")은 줄을 나눈 자리를 지킨다 */
const labelIn = (el: HTMLElement): string => {
  const lines = el.cloneNode(true) as HTMLElement;
  lines.querySelectorAll("br").forEach((br) => br.replaceWith("\n"));
  return lines.textContent || "";
};

const readSteps = (raw: string): TOutputStep[] => {
  try {
    const steps = JSON.parse(decodeURIComponent(raw));
    return Array.isArray(steps) ? steps : [];
  } catch {
    return [];
  }
};

const element = (tag: string, attributes: Record<string, string> = {}, text = "") => {
  const made = document.createElement(tag);
  Object.entries(attributes).forEach(([name, value]) => made.setAttribute(name, value));
  if (text) made.textContent = text;
  return made;
};

const drawApproval = (steps: TOutputStep[], name: string) => {
  const table = element("table", { "aria-label": name });
  const head = element("tr");
  const body = element("tr");
  head.append(element("th", { rowspan: "2", "data-side": /[a-z]/i.test(name) ? "latin" : "" }, name));
  steps.forEach((step) => {
    head.append(element("th", {}, step.label));
    const cell = element("td", { "data-status": step.status });
    const stamp = element("span", { "data-stamp": step.name.length > 4 ? "long" : "" }, step.name);
    cell.append(stamp, element("small", {}, step.date));
    body.append(cell);
  });
  table.append(head, body);
  return table;
};

export const OutputField = Node.create<TOutputNodeOptions>({
  name: "outputField",
  group: "inline",
  inline: true,
  atom: true,
  addOptions: () => ({}),

  addAttributes: () => ({
    key: { default: "", parseHTML: (el: HTMLElement) => el.getAttribute("data-output") || "", renderHTML: ({ key }: { key?: string }) => ({ "data-output": key }) },
    label: { default: "", parseHTML: (el: HTMLElement) => labelIn(el), renderHTML: () => ({}) },
    src: { default: null, parseHTML: (el: HTMLElement) => el.getAttribute("data-src"), renderHTML: ({ src }: { src?: string }) => (src ? { "data-src": src } : {}) },
  }),

  parseHTML: () => [{ tag: "span[data-output]", priority: 100 }],
  renderHTML: ({ HTMLAttributes, node }) => ["span", HTMLAttributes, node.attrs.label],
  renderText: ({ node }) => node.attrs.label,

  addStorage: () => ({
    markdown: {
      serialize(state: MdState, node: PMNode) {
        state.write(`<span data-output="${attributeText(node.attrs.key)}">${attributeText(node.attrs.label)}</span>`);
      },
      parse: {},
    },
  }),

  addInputRules() {
    const { keyOf, labelOf } = this.options;
    if (!keyOf) return [];
    return [
      new InputRule({
        find: /\{\{([^{}]+)\}\}$/,
        handler: ({ state, range, match }) => {
          const key = keyOf(match[1]);
          if (key) state.tr.replaceWith(range.from, range.to, this.type.create({ key, label: labelOf?.(key) ?? match[1] }));
        },
      }),
    ];
  },

  onCreate() {
    this.options.onReady?.(this.editor as Editor);
  },

  addNodeView() {
    const { labelOf, missing = "" } = this.options;
    return ({ node }) => {
      const { key, label, src } = node.attrs;
      if (src) {
        const image = element("img", { src: decodeURIComponent(src), alt: "", "data-output-image": String(key).split(":")[1] || "" });
        return { dom: image };
      }
      const now = labelOf ? labelOf(key) : label;
      const dom = element("span", { "data-output": key, ...(now === null ? { "data-missing": "", title: missing } : {}) }, now ?? (label || missing));
      return { dom };
    };
  },
});

export const OutputApproval = Node.create<TOutputNodeOptions>({
  name: "outputApproval",
  group: "block",
  atom: true,
  addOptions: () => ({}),

  addAttributes: () => ({
    fieldId: {
      default: "",
      parseHTML: (el: HTMLElement) => el.getAttribute("data-output-approval") || "",
      renderHTML: ({ fieldId }: { fieldId?: string }) => ({ "data-output-approval": fieldId }),
    },
    line: { default: null, parseHTML: (el: HTMLElement) => el.getAttribute("data-line"), renderHTML: () => ({}) },
  }),

  parseHTML: () => [{ tag: "div[data-output-approval]", priority: 100 }],
  renderHTML: ({ HTMLAttributes }) => ["div", HTMLAttributes],

  addStorage: () => ({
    markdown: {
      serialize(state: MdState, node: PMNode) {
        state.write(`<div data-output-approval="${attributeText(node.attrs.fieldId)}"></div>`);
        state.closeBlock(node);
      },
      parse: {},
    },
  }),

  addNodeView() {
    const { stepsOf, missing = "", approvalName = "" } = this.options;
    return ({ node }) => {
      const steps = node.attrs.line ? readSteps(node.attrs.line) : stepsOf?.(node.attrs.fieldId);
      const dom = element("div", { "data-output-approval": node.attrs.fieldId, ...(steps ? {} : { "data-missing": "" }) });
      dom.contentEditable = "false";
      dom.append(steps ? drawApproval(steps, approvalName) : document.createTextNode(missing));
      return { dom };
    };
  },
});
