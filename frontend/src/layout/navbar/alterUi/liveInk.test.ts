import { liveInk } from "./liveInk";

type N = { type: string; tagName?: string; value?: string; properties?: any; children?: N[] };
const text = (value: string): N => ({ type: "text", value });
const el = (tagName: string, ...children: N[]): N => ({ type: "element", tagName, properties: {}, children });
const words = (node: N, out: { word: string; inked: boolean }[] = []) => {
  (node.children || []).forEach((child) => {
    if (child.tagName === "span" && child.children?.[0]?.type === "text") out.push({ word: child.children[0].value!, inked: !!child.properties.className });
    else words(child, out);
  });
  return out;
};
const run = (tree: N, still = 0, tail?: string) => {
  let count = -1;
  liveInk({ still: () => still, onCount: (n) => (count = n), ink: "ink", tail })()(tree as any);
  return { tree, count };
};

describe("이어 나오는 글의 낱말", () => {
  it("이미 보인 낱말은 두고 새 낱말만 번진다", () => {
    const { tree, count } = run({ type: "root", children: [el("p", text("오늘은 "), el("strong", text("회의 두")), text(" 개"))] }, 2);
    expect(count).toBe(4);
    expect(words(tree)).toEqual([
      { word: "오늘은", inked: false },
      { word: "회의", inked: false },
      { word: "두", inked: true },
      { word: "개", inked: true },
    ]);
  });

  it("코드와 멘션은 그대로 둔다", () => {
    const { tree } = run({ type: "root", children: [el("pre", el("code", text("a b"))), el("p", text("@[김교사](u1) 안녕"))] });
    expect(words(tree)).toEqual([]);
  });

  it("별은 마지막 글 끝에, 표로 끝나면 표 다음에 단다", () => {
    const list = run({ type: "root", children: [el("p", text("가")), el("ul", text("\n"), el("li", text("나")), text("\n"))] }, 0, "tail").tree;
    const li = list.children![1].children![1];
    expect(li.children!.pop()!.properties.className).toEqual(["tail"]);
    const table = run({ type: "root", children: [el("table", el("tbody"))] }, 0, "tail").tree;
    expect(table.children!.map((one) => one.tagName)).toEqual(["table", "span"]);
  });
});
