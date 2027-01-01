import { Schema } from "@tiptap/pm/model";
import { calloutDecorations } from "./calloutInEditor";

const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: { group: "block", content: "text*" },
    blockquote: { group: "block", content: "block+" },
    text: {},
  },
});
const p = (text: string) => schema.node("paragraph", null, text ? [schema.text(text)] : []);
const quote = (...texts: string[]) => schema.node("blockquote", null, texts.map(p));

describe("일반 에디터의 팁 상자(#2634)", () => {
  test("[!TIP]으로 시작하는 인용문에만 상자 모양과 흐린 표시를 입힌다", () => {
    const doc = schema.node("doc", null, [p("머리"), quote("[!TIP] 굵은 글", "둘째 줄"), quote("그냥 인용"), quote("글 [!TIP]")]);
    const found = calloutDecorations(doc).find();
    expect(found).toHaveLength(2);
    const marker = found.find((one) => doc.textBetween(one.from, one.to) === "[!TIP]");
    const box = found.find((one) => one !== marker);
    expect(marker).toBeTruthy();
    expect(doc.nodeAt(box!.from)?.type.name).toBe("blockquote");
    expect(box!.to - box!.from).toBe(doc.nodeAt(box!.from)!.nodeSize);
  });
});
