/** 쓴 문서 갈아입히기: A로 쓴 문서를 B로 바꾸면 처음부터 B로 만든 문서와 같다. */
import { Editor } from "@tiptap/core";
import { createMarkdownExtensions } from "components/markdown/createMarkdownExtensions";
import { transformSpecialNodes } from "components/markdown/extensions/youtube";
import { serializeEditorMarkdown } from "components/markdown/serializeEditorMarkdown";
import { drawSample } from "./drawSample";
import { wornDocLook } from "./docWorn";
import { LOOK_IDS, LOOKS, TLookId } from "./looks";
import { drawDoc } from "./render/doc";
import { dressDoc } from "./render/docDress";
import { sampleContext } from "./sampleContext";
import { SAMPLES } from "./samples";

// 캔버스 코드 편집기(CodeMirror ESM)는 시험 환경에서 불러오지 못하므로 비운다.
jest.mock("components/markdown/canvas/CanvasCodeEditor", () => ({ __esModule: true, default: () => null }));

const DOCS = SAMPLES.filter((sample) => sample.mode === "document");
/** 편집기로 열어 저장한 글 */
const saved = (markdown: string) => {
  const editor = new Editor({ extensions: createMarkdownExtensions({ editable: true }), content: markdown });
  transformSpecialNodes(editor);
  const text = serializeEditorMarkdown(editor);
  editor.destroy();
  return text;
};
const written = async (id: string, look: TLookId) =>
  saved((await drawSample(DOCS.find((one) => one.id === id)!, look, sampleContext("한빛 & <학교>", "2026-12-24"))).content as string);
const dressed = (markdown: string, from: TLookId, to: TLookId) => saved(dressDoc(markdown, LOOKS[from], LOOKS[to]));

test.each(DOCS.map(({ id }) => id))("%s: 어느 스타일에서 어느 스타일로 바꿔도 처음부터 그 스타일인 것과 같다", async (id) => {
  const all = Object.fromEntries(await Promise.all(LOOK_IDS.map(async (look) => [look, await written(id, look)])));
  LOOK_IDS.forEach((from) => {
    expect(wornDocLook(all[from])).toBe(from);
    LOOK_IDS.filter((to) => to !== from).forEach((to) => expect([from, to, dressed(all[from], from, to)]).toEqual([from, to, all[to]]));
  });
});

test("머리에 적을 사실이 없으면 빈 칸을 그리지 않고, 스타일을 바꿔도 그렇다", () => {
  const content = { kicker: "가정통신문", title: "상담 주간 안내", meta: [], blocks: [{ kind: "text" as const, text: "안녕하십니까." }, { kind: "facts" as const, rows: [["장소", "강당"]] as [string, string][] }] };
  const all = Object.fromEntries(LOOK_IDS.map((look) => [look, saved(drawDoc(content, LOOKS[look]))]));
  expect(all.ink.split("</table>")[0].match(/<td/g)).toHaveLength(1);
  LOOK_IDS.forEach((from) => LOOK_IDS.filter((to) => to !== from).forEach((to) => expect([from, to, dressed(all[from], from, to)]).toEqual([from, to, all[to]])));
});

test("고쳐 쓴 글과 따로 고른 색, 남의 표와 코드는 그대로다", async () => {
  const extra = [
    '내가 쓴 <span style="color: #7e22ce">보라 글</span>과 **굵은 글**',
    "| 가 | 나 |\n| --- | --- |\n| 1 | 2 |",
    "```\n첫 줄\n\n코드 속 글\n```",
    "> 인용",
  ];
  const mine = saved([(await written("letter-trip", "indigo")).replace("현장체험학습 안내", "봄 나들이"), ...extra].join("\n\n").replace("#cdd8e8", "#7e22ce"));
  const back = dressed(dressed(mine, "indigo", "dancheong"), "dancheong", "indigo");
  expect(back).toBe(mine);
  const other = dressed(mine, "indigo", "ink");
  expect(other).toContain("봄 나들이");
  expect(other.match(/#7e22ce|rgb\(126, 34, 206\)/g)).toHaveLength(2);
  expect(other).toContain("```\n첫 줄\n\n코드 속 글\n```");
  expect(other).not.toMatch(/#14305c|rgb\(20, 48, 92\)/);
});

test("머리에 그림을 넣었으면 머리는 두고 나머지만 바꾼다", async () => {
  const mine = (await written("letter-trip", "grid")).replace("현장체험학습 안내</strong>", '현장체험학습 안내</strong><img src="https://example.com/a.png">');
  const next = dressDoc(mine, LOOKS.grid, LOOKS.indigo);
  expect(next).toContain("https://example.com/a.png");
  expect(next.split("\n\n")[0]).toBe(mine.split("\n\n")[0]);
  expect(next).toContain("rgb(20, 48, 92)");
});

test("스타일 없이 쓴 글은 어느 스타일도 아니다", () => {
  expect(wornDocLook("# 제목\n\n본문 <span style=\"color: #1f4e93\">파랑</span>")).toBeNull();
});
