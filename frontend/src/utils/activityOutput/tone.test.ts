import { isAnswerSheet } from "./marks";
import { paperTone } from "./tone";

const name = (css: string, color: string) => `<table><tr><th style="${css}"><p><span style="color: ${color}">이름</span></p></th><td></td></tr></table>`;

describe("문서의 색", () => {
  test("이름 칸의 선, 바탕, 글자 색이 문서의 색이 된다", () => {
    expect(paperTone(name("background-color: #e8f2fb; border-color: #a9cbe6", "#1d5f9b"))).toEqual({ "--tone": "#1d5f9b", "--tone-line": "#a9cbe6", "--tone-soft": "#e8f2fb" });
  });
  test("테두리 색이 없거나 색이 아닌 값이면 꾸미지 않는다", () => {
    for (const content of ["", "<p>글</p>", name("background-color: #e8f2fb", "#1d5f9b"), name("background-color: #e8f2fb; border-color: url(x)", "#1d5f9b")]) expect(paperTone(content)).toBeNull();
  });
});

test("「응답 문서」 하나만 그대로 보이는 출력이 활동지다", () => {
  const fields = [{ _id: "a", type: "docResponse" }, { _id: "b", type: "text" }];
  const mark = (id: string) => `<p><span data-output="field:${id}">활동지</span></p>`;
  expect(isAnswerSheet(mark("a"), fields)).toBe(true);
  for (const content of [mark("b"), mark("c"), `<h1>제목</h1>${mark("a")}`, ""]) expect(isAnswerSheet(content, fields)).toBe(false);
});
