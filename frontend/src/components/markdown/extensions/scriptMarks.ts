/** 위첨자와 아래첨자. 마크다운에 없는 서식이라 HTML(<sup>·<sub>)로 저장한다. 둘을 함께 걸 수는 없다. */
import { Mark, mergeAttributes } from "@tiptap/core";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    scriptMarks: { toggleScript: (kind: "superscript" | "subscript") => ReturnType };
  }
}

export const Superscript = Mark.create({
  name: "superscript",
  excludes: "superscript subscript",
  parseHTML: () => [{ tag: "sup" }, { style: "vertical-align=super" }],
  renderHTML: ({ HTMLAttributes }) => ["sup", mergeAttributes(HTMLAttributes), 0],
  addCommands: () => ({
    toggleScript:
      (kind) =>
      ({ commands }) =>
        commands.toggleMark(kind),
  }),
});

export const Subscript = Mark.create({
  name: "subscript",
  excludes: "superscript subscript",
  parseHTML: () => [{ tag: "sub" }, { style: "vertical-align=sub" }],
  renderHTML: ({ HTMLAttributes }) => ["sub", mergeAttributes(HTMLAttributes), 0],
});
