import { Editor } from "@tiptap/core";
import { createMarkdownExtensions } from "./createMarkdownExtensions";
import { documentToBlocks, type ExportBlock } from "./exportBlocks";

jest.mock("./canvas/CanvasCodeEditor", () => ({
  __esModule: true,
  default: () => null,
}));

describe("documentToBlocks", () => {
  let editor: Editor;
  afterEach(() => editor?.destroy());

  const blocksOf = (markdown: string): ExportBlock[] => {
    editor = new Editor({
      extensions: createMarkdownExtensions({ editable: true }),
      content: markdown,
    });
    return documentToBlocks(editor.state.doc);
  };

  test("제목과 문단, 글자 서식", () => {
    expect(
      blocksOf(
        "## 안내\n\n앞 **굵게** *기울임* ~~취소~~ `코드` [링크](https://a.b)"
      )
    ).toEqual([
      { type: "heading", level: 2, runs: [{ text: "안내" }] },
      {
        type: "paragraph",
        runs: [
          { text: "앞 " },
          { text: "굵게", bold: true },
          { text: " " },
          { text: "기울임", italic: true },
          { text: " " },
          { text: "취소", strike: true },
          { text: " " },
          { text: "코드", code: true },
          { text: " " },
          { text: "링크", link: "https://a.b" },
        ],
      },
    ]);
  });

  test("정렬은 저장 문자열을 거치지 않고 문서에서 읽는다", () => {
    const blocks = blocksOf(
      '<p style="text-align: center">가운데</p>\n\n<h2 style="text-align: right">오른쪽</h2>'
    );
    expect(blocks).toEqual([
      { type: "paragraph", runs: [{ text: "가운데" }], align: "center" },
      { type: "heading", level: 2, runs: [{ text: "오른쪽" }], align: "right" },
    ]);
  });

  test("글자색과 형광펜", () => {
    const [block] = blocksOf(
      '<span style="color: rgb(224, 49, 49)">빨강</span> <mark data-color="#fff3bf" style="background-color: #fff3bf">형광</mark>'
    );
    const runs = (block as { runs: { text: string }[] }).runs;
    expect(runs.find((r) => r.text === "빨강")).toMatchObject({
      color: "#e03131",
    });
    expect(runs.find((r) => r.text === "형광")).toHaveProperty("highlight");
  });

  test("저장할 때 쓰는 기호(엔티티·NBSP)가 아니라 실제 글자를 낸다", () => {
    expect(blocksOf("1&#41; 일시:\u00a0\u00a0 3월")).toEqual([
      { type: "paragraph", runs: [{ text: "1) 일시:\u00a0\u00a0 3월" }] },
    ]);
  });

  test("빈 문단은 빈 줄로 남는다", () => {
    expect(blocksOf("위\n\n<p></p>\n\n아래")).toEqual([
      { type: "paragraph", runs: [{ text: "위" }] },
      { type: "paragraph", runs: [] },
      { type: "paragraph", runs: [{ text: "아래" }] },
    ]);
  });

  test("목록은 단계를 지킨다", () => {
    expect(blocksOf("1. 하나\n2. 둘\n   - 안쪽\n3. 셋")).toEqual([
      {
        type: "list",
        ordered: true,
        start: 1,
        items: [
          { level: 0, runs: [{ text: "하나" }] },
          { level: 0, runs: [{ text: "둘" }] },
          { level: 1, runs: [{ text: "안쪽" }] },
          { level: 0, runs: [{ text: "셋" }] },
        ],
      },
    ]);
  });

  test("할 일 목록은 표시 여부를 싣는다", () => {
    expect(blocksOf("- [ ] 할 일\n- [x] 한 일")).toEqual([
      {
        type: "list",
        ordered: false,
        start: 1,
        items: [
          { level: 0, runs: [{ text: "할 일" }], checked: false },
          { level: 0, runs: [{ text: "한 일" }], checked: true },
        ],
      },
    ]);
  });

  test("표: 머리 줄, 병합, 칸 색, 칸 안 여러 문단", () => {
    const [grid] = blocksOf(
      '<table><tbody><tr><th colspan="2"><p>합친 머리</p></th></tr><tr><td rowspan="2" style="background-color: #fff3bf"><p>세로</p></td><td><p>첫 줄</p><p style="text-align: right">둘째 줄</p></td></tr><tr><td><p>아래</p></td></tr></tbody></table>'
    );
    expect(grid).toEqual({
      type: "grid",
      cols: 2,
      rows: [
        [
          {
            paragraphs: [{ runs: [{ text: "합친 머리" }] }],
            colspan: 2,
            rowspan: 1,
            header: true,
          },
        ],
        [
          {
            paragraphs: [{ runs: [{ text: "세로" }] }],
            colspan: 1,
            rowspan: 2,
            fill: "#fff3bf",
          },
          {
            paragraphs: [
              { runs: [{ text: "첫 줄" }] },
              { runs: [{ text: "둘째 줄" }], align: "right" },
            ],
            colspan: 1,
            rowspan: 1,
          },
        ],
        [
          {
            paragraphs: [{ runs: [{ text: "아래" }] }],
            colspan: 1,
            rowspan: 1,
          },
        ],
      ],
    });
  });

  test("마크다운 표도 같은 모양으로 낸다", () => {
    const [grid] = blocksOf("| 때 | 일 |\n| --- | --- |\n| 12시 | **점심** |");
    expect(grid).toMatchObject({ type: "grid", cols: 2 });
    const rows = (grid as Extract<ExportBlock, { type: "grid" }>).rows;
    expect(rows[0][0]).toMatchObject({ header: true });
    expect(rows[1][1].paragraphs[0].runs).toEqual([
      { text: "점심", bold: true },
    ]);
  });

  test("인용, 코드, 가로줄, 수식", () => {
    expect(
      blocksOf("> 인용문\n\n```\nconst a = 1;\n```\n\n---\n\n넓이 $x^2$")
    ).toEqual([
      { type: "quote", runs: [{ text: "인용문" }] },
      { type: "code", text: "const a = 1;" },
      { type: "rule" },
      {
        type: "paragraph",
        runs: [{ text: "넓이 " }, { text: "x^2", code: true }],
      },
    ]);
  });

  test("그림은 설명을 남긴다", () => {
    expect(blocksOf("![운동장](https://example.com/a.png)")).toEqual([
      { type: "image", alt: "운동장" },
    ]);
  });

  test("병합 표식(토큰)은 글자 그대로 나간다", () => {
    expect(blocksOf("{{이름}} 학생 귀하")).toEqual([
      { type: "paragraph", runs: [{ text: "{{이름}} 학생 귀하" }] },
    ]);
  });
});
