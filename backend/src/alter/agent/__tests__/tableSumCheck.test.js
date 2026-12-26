import { jest } from "@jest/globals";
import { asksToGrade } from "../../routing/rules/grading.js";
import { postsToBoard } from "../../routing/rules/intent.js";
import { fixTableSums } from "../tableSumCheck.js";

const table = (total) => `네 편을 채점했습니다. 아래 표를 확인하세요.\n\n| 번호 | 주장 | 근거 | 합계 |\n|---|---|---|---|\n| 1 | 18 | 42 | 60 |\n| 2 | 12 | 10 | 22 |\n| 3 | 2 | 8 | ${total} |`;

describe("fixTableSums", () => {
  it("틀린 합계만 모델에 맡기고 셈이 맞는 답만 받는다", async () => {
    expect(await fixTableSums({ text: table(14), generate: async () => ({ text: table(10) }) })).toBe(table(10));
    expect(await fixTableSums({ text: table(14), generate: async () => ({ text: table(12) }) })).toBe(table(14));
    const generate = jest.fn();
    expect(await fixTableSums({ text: table(10), generate })).toBe(table(10));
    expect(generate).not.toHaveBeenCalled();
  });
});

describe("말 읽기", () => {
  it("채점 기준·주의사항 정리는 학생 답 채점이 아니다", () => {
    expect(asksToGrade("A형과 B형 정답표와 서술형 채점 주의사항 정리해 줘")).toBe(false);
    expect(asksToGrade("채점 기준대로 채점해 줘")).toBe(true);
    expect(asksToGrade("채점 좀 도와줘")).toBe(true);
  });
  it("게시판에 붙일 글로 줄여 달라는 말은 보드 글쓰기가 아니다", () => {
    expect(postsToBoard("이걸 게시판에 붙일 반 쪽짜리로 줄여 줘")).toBe(false);
    expect(postsToBoard("게시판에 올려 줘")).toBe(true);
  });
});
