import { Editor } from "@tiptap/core";
import { createMarkdownExtensions } from "./createMarkdownExtensions";
import { getFindState } from "./extensions/findReplace";
import { serializeEditorMarkdown } from "./serializeEditorMarkdown";
import {
  findMatches,
  matchIndexFrom,
  MAX_FIND_MATCHES,
  stepMatchIndex,
} from "./findMatches";

jest.mock("./canvas/CanvasCodeEditor", () => ({
  __esModule: true,
  default: () => null,
}));

const open = (content: string) =>
  new Editor({
    extensions: createMarkdownExtensions({ editable: true }),
    content,
  });

const found = (editor: Editor, query: string): string[] =>
  findMatches(editor.state.doc, query).map(({ from, to }) =>
    editor.state.doc.textBetween(from, to)
  );

describe("findMatches", () => {
  let editor: Editor;
  afterEach(() => editor?.destroy());

  test("빈 말은 아무것도 찾지 않는다", () => {
    editor = open("점심 점심");
    expect(findMatches(editor.state.doc, "")).toEqual([]);
  });

  test("문단·제목·목록·표 칸에서 모두 찾는다", () => {
    editor = open(
      "# 점심 안내\n\n점심은 도시락\n\n- 점심 뒤 산책\n\n| 때 | 일 |\n| --- | --- |\n| 12시 | 점심 |\n"
    );
    expect(found(editor, "점심")).toEqual(["점심", "점심", "점심", "점심"]);
  });

  test("대소문자를 가리지 않는다", () => {
    editor = open("Altsis ALTSIS altsis");
    expect(found(editor, "altsis")).toEqual(["Altsis", "ALTSIS", "altsis"]);
  });

  test("서식 경계를 넘어 찾는다", () => {
    editor = open("현장**체험**학습");
    expect(found(editor, "장체험학")).toEqual(["장체험학"]);
  });

  test("문단 경계와 강제 줄바꿈은 넘지 않는다", () => {
    editor = open("가나\n\n다라");
    expect(found(editor, "나다")).toEqual([]);
    editor.destroy();
    editor = open("가나\\\n다라");
    expect(found(editor, "나다")).toEqual([]);
    expect(found(editor, "다라")).toEqual(["다라"]);
  });

  test("수식 뒤의 글 자리가 밀리지 않는다", () => {
    editor = open("넓이 $x^2$ 계산 계산");
    expect(found(editor, "계산")).toEqual(["계산", "계산"]);
  });

  test("겹치는 결과는 앞의 것만 센다", () => {
    editor = open("아아아아");
    expect(found(editor, "아아")).toEqual(["아아", "아아"]);
  });

  test("결과 수에 상한이 있다", () => {
    editor = open("가".repeat(MAX_FIND_MATCHES + 50));
    expect(findMatches(editor.state.doc, "가")).toHaveLength(MAX_FIND_MATCHES);
  });
});

describe("결과 사이 이동", () => {
  const matches = [
    { from: 5, to: 7 },
    { from: 20, to: 22 },
    { from: 40, to: 42 },
  ];

  test("커서 뒤의 첫 결과에서 시작하고, 없으면 처음으로 간다", () => {
    expect(matchIndexFrom(matches, 0)).toBe(0);
    expect(matchIndexFrom(matches, 6)).toBe(1);
    expect(matchIndexFrom(matches, 41)).toBe(0);
    expect(matchIndexFrom([], 3)).toBe(-1);
  });

  test("앞뒤로 돌고 돈다", () => {
    expect(stepMatchIndex(0, 3, 1)).toBe(1);
    expect(stepMatchIndex(2, 3, 1)).toBe(0);
    expect(stepMatchIndex(0, 3, -1)).toBe(2);
    expect(stepMatchIndex(-1, 3, 1)).toBe(0);
    expect(stepMatchIndex(-1, 3, -1)).toBe(2);
    expect(stepMatchIndex(0, 0, 1)).toBe(-1);
  });
});

describe("찾기·바꾸기 명령", () => {
  let editor: Editor;
  afterEach(() => editor?.destroy());

  const text = () => editor.state.doc.textContent;

  test("열고 닫는다", () => {
    editor = open("점심 점심");
    expect(getFindState(editor).open).toBe(false);
    editor.commands.openFind();
    expect(getFindState(editor).open).toBe(true);
    editor.commands.setFindQuery("점심");
    editor.commands.closeFind();
    expect(getFindState(editor)).toEqual({
      open: false,
      query: "",
      matches: [],
      index: -1,
    });
  });

  test("고른 글을 찾는 말로 넣고 연다", () => {
    editor = open("점심 도시락");
    editor.commands.setTextSelection({ from: 4, to: 7 });
    editor.commands.openFind();
    expect(getFindState(editor).query).toBe("도시락");
  });

  test("찾는 말을 넣으면 결과와 지금 결과가 정해진다", () => {
    editor = open("점심 점심 점심");
    editor.commands.setTextSelection(1);
    editor.commands.setFindQuery("점심");
    const find = getFindState(editor);
    expect(find.matches).toHaveLength(3);
    expect(find.index).toBe(0);
  });

  test("다음·이전은 돌고 돈다", () => {
    editor = open("점심 점심 점심");
    editor.commands.setTextSelection(1);
    editor.commands.setFindQuery("점심");
    editor.commands.findNext();
    expect(getFindState(editor).index).toBe(1);
    editor.commands.findNext();
    editor.commands.findNext();
    expect(getFindState(editor).index).toBe(0);
    editor.commands.findPrevious();
    expect(getFindState(editor).index).toBe(2);
  });

  test("결과가 없으면 이동과 바꾸기가 실패한다", () => {
    editor = open("점심");
    editor.commands.setFindQuery("저녁");
    expect(editor.commands.findNext()).toBe(false);
    expect(editor.commands.replaceMatch("x")).toBe(false);
    expect(editor.commands.replaceAllMatches("x")).toBe(false);
    expect(text()).toBe("점심");
  });

  test("하나 바꾸면 그 자리만 바뀌고 다음 결과를 가리킨다", () => {
    editor = open("점심 점심 점심");
    editor.commands.setTextSelection(1);
    editor.commands.setFindQuery("점심");
    editor.commands.replaceMatch("중식");
    expect(text()).toBe("중식 점심 점심");
    const find = getFindState(editor);
    expect(find.matches).toHaveLength(2);
    expect(find.index).toBe(0);
  });

  test("바꾼 글 안에 찾는 말이 있어도 다음 결과로 넘어간다", () => {
    editor = open("점심 점심");
    editor.commands.setTextSelection(1);
    editor.commands.setFindQuery("점심");
    editor.commands.replaceMatch("점심시간");
    expect(text()).toBe("점심시간 점심");
    expect(getFindState(editor).index).toBe(1);
    editor.commands.replaceMatch("점심시간");
    expect(text()).toBe("점심시간 점심시간");
  });

  test("모두 바꾸기는 한 번에 바꾸고 실행 취소 한 번에 되돌아간다", () => {
    editor = open("점심 점심\n\n점심");
    editor.commands.setFindQuery("점심");
    editor.commands.replaceAllMatches("중식");
    expect(text()).toBe("중식 중식중식");
    expect(getFindState(editor).matches).toHaveLength(0);
    editor.commands.undo();
    expect(text()).toBe("점심 점심점심");
  });

  test("빈 말로 바꾸면 지운다", () => {
    editor = open("가 점심 나");
    editor.commands.setFindQuery(" 점심");
    editor.commands.replaceAllMatches("");
    expect(text()).toBe("가 나");
  });

  test("바꾼 글은 그 자리의 서식을 따른다", () => {
    editor = open("**점심** 시간");
    editor.commands.setFindQuery("점심");
    editor.commands.replaceMatch("중식");
    expect(editor.getJSON().content?.[0].content?.[0]).toEqual({
      type: "text",
      text: "중식",
      marks: [{ type: "bold" }],
    });
  });

  test("찾는 중에 문서를 고치면 결과가 따라온다", () => {
    editor = open("점심");
    editor.commands.setFindQuery("점심");
    editor.commands.insertContentAt(editor.state.doc.content.size - 1, " 점심");
    expect(getFindState(editor).matches).toHaveLength(2);
  });

  test("찾기 표시는 저장 문자열에 들어가지 않는다", () => {
    editor = open("점심 도시락");
    const before = serializeEditorMarkdown(editor);
    editor.commands.setFindQuery("점심");
    expect(serializeEditorMarkdown(editor)).toBe(before);
  });
});
