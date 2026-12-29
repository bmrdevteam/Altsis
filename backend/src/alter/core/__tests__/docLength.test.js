import { statedLength } from "../docLength.js";

const content = "가".repeat(291);

describe("답이 말한 문서 글자 수", () => {
  test("카드의 글자 수와 다르면 카드의 수로 맞춘다(#2921)", () => {
    expect(statedLength({ text: "카드의 글자 수는 309자로 집계되었습니다.", content, request: "통신문(300자 이내)" })).toBe("카드의 글자 수는 291자로 집계되었습니다.");
    expect(statedLength({ text: "본문 약 1,300자입니다.", content: "가".repeat(1284) })).toBe("본문 약 1,284자입니다.");
  });
  test("줄인 턴에 부호를 뺀 수로 말하면 앞뒤 모두 카드와 같은 잣대로 바꾼다", () => {
    const prior = `${"가".repeat(827)}${"| ".repeat(284)}`;
    const short = `${"가".repeat(401)}${"| ".repeat(165)}`;
    expect(statedLength({ text: "약 827자에서 약 401자로 줄였습니다.", content: short, prior })).toBe("약 1,395자에서 약 731자로 줄였습니다.");
    expect(statedLength({ text: "약 830자에서 약 732자로 줄였습니다.", content: short, prior })).toBe("약 1,395자에서 약 731자로 줄였습니다.");
  });
  test("읽는 시간으로 셈한 분량은 글의 글자 수로 바꾸지 않는다(2026-12-29 ch-04d)", () => {
    const text = "이번 글은 1,300자입니다. 5분 분량(1,500자)에는 조금 모자랍니다.";
    expect(statedLength({ text, content: "가".repeat(1387), request: "교사 회의에서 5분 동안 읽을 전달 글 써 줘" })).toBe("이번 글은 1,387자입니다. 5분 분량(1,500자)에는 조금 모자랍니다.");
  });
  test("요청한 분량, 앞 문서의 글자 수, 멀리 떨어진 수는 그대로 둔다", () => {
    const text = "300자 이내로 줄였습니다. 앞 글은 350자였고, 소개 문단은 120자입니다.";
    expect(statedLength({ text, content, request: "300자 이내로", prior: "가".repeat(350) })).toBe(text);
  });
});
