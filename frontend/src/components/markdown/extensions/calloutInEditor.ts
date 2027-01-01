import { Extension } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { Plugin } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { calloutLabel, normalizeCalloutType } from "./callout";

const MARKER = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]/i;

/** `[!TIP]`으로 시작하는 인용문에 상자 모양을 입힌다. 표시만 하므로 저장되는 글은 그대로다. */
export const calloutDecorations = (doc: ProseMirrorNode): DecorationSet => {
  const found: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.isTextblock) return false;
    if (node.type.name !== "blockquote") return true;
    const marker = MARKER.exec(node.firstChild?.textContent || "");
    if (!marker) return true;
    const type = normalizeCalloutType(marker[1]);
    const start = pos + 2; // 인용문과 첫 문단을 여는 자리
    found.push(
      Decoration.node(pos, pos + node.nodeSize, {
        class: `md-callout-editing md-callout-${type.toLowerCase()}`,
        "aria-label": calloutLabel(type),
      }),
      Decoration.inline(start, start + marker[0].length, { class: "md-callout-marker" })
    );
    return true;
  });
  return DecorationSet.create(doc, found);
};

/** 일반 에디터에서도 팁·참고 상자를 상자로 보인다(#2634). 읽기 화면은 ReadonlyCallout이 그린다. */
export const CalloutInEditor = Extension.create({
  name: "calloutInEditor",
  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        state: {
          init: (_, { doc }) => calloutDecorations(doc),
          apply: (tr, old) => (tr.docChanged ? calloutDecorations(tr.doc) : old),
        },
        props: {
          decorations(state) {
            return this.getState(state);
          },
        },
      }),
    ];
  },
});
