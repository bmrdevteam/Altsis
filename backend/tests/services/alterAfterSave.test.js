import { asksToSeeSaved } from "../../src/alter/routing/rules/afterSave.js";
import { leadingTagNote } from "../../src/services/aiSkills.js";

describe("저장 뒤 보여 달라는 요청(#787)", () => {
  it("다시 찾아 보여 달라는 말은 잡고, 저장 전 확인 부탁은 잡지 않는다", () => {
    expect(asksToSeeSaved("만든 글을 다시 찾아 제목과 본문을 보여줘")).toBe(true);
    expect(asksToSeeSaved("저장되면 어떻게 됐는지 알려 주세요")).toBe(true);
    expect(asksToSeeSaved("저장하기 전에는 확인을 받아줘")).toBe(false);
    expect(asksToSeeSaved("")).toBe(false);
  });
});

describe("요청 앞 꼬리표(#786)", () => {
  it("맨 앞 대괄호는 꼬리표로 알리고, 없으면 아무것도 붙이지 않는다", () => {
    expect(leadingTagNote("[뮤즈 시험] 기말고사 안내문 써 줘")).toMatch(/뮤즈 시험/);
    expect(leadingTagNote("기말고사 안내문 써 줘")).toBe("");
  });
});
