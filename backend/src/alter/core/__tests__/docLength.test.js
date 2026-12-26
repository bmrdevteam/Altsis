import { statedLength } from "../docLength.js";

const content = "가".repeat(291);

describe("답이 말한 문서 글자 수", () => {
  test("카드의 글자 수와 다르면 카드의 수로 맞춘다(#2921)", () => {
    expect(statedLength({ text: "카드의 글자 수는 309자로 집계되었습니다.", content, request: "통신문(300자 이내)" })).toBe("카드의 글자 수는 291자로 집계되었습니다.");
    expect(statedLength({ text: "본문 약 1,300자입니다.", content: "가".repeat(1284) })).toBe("본문 약 1,284자입니다.");
  });
  test("요청한 분량, 앞 문서의 글자 수, 멀리 떨어진 수는 그대로 둔다", () => {
    const text = "300자 이내로 줄였습니다. 앞 글은 350자였고, 소개 문단은 120자입니다.";
    expect(statedLength({ text, content, request: "300자 이내로", prior: "가".repeat(350) })).toBe(text);
  });
});
