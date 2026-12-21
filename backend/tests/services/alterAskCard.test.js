import { normalizeAskCard } from "../../src/services/alterAskCard.js";

describe("되묻기 카드 저장 모양", () => {
  test("질문과 선택지 두 개 이상이면 저장 모양으로 줄인다", () => {
    const card = normalizeAskCard({
      id: "abc",
      question: "  어떤   내용인가요? ",
      options: [{ label: "행사" }, { label: "방학", description: "여름" }, { label: "" }],
      multiple: true,
    });
    expect(card).toEqual({
      id: "abc",
      question: "어떤 내용인가요?",
      options: [{ label: "행사", description: undefined, ref: undefined }, { label: "방학", description: "여름", ref: undefined }],
      multiple: true,
      allowText: true,
    });
  });

  test("#772 보기가 가리킨 대상(ref)을 함께 저장한다(다시 연 대화에서도 고른 글을 안다)", () => {
    const card = normalizeAskCard({
      question: "어느 글인가요?",
      options: [{ label: "댓글이 달린 글", ref: "6a1f0c2b9e8d7f6a5b4c3d2e" }, { label: "조회 14회 글" }],
    });
    expect(card.options[0].ref).toBe("6a1f0c2b9e8d7f6a5b4c3d2e");
    expect(card.options[1].ref).toBeUndefined();
  });

  test("보기 하나도 카드로 저장한다(계획 카드 「진행」, 챗봇 「에이전트로」: 화면 askCardOf와 같음)", () => {
    expect(normalizeAskCard({ question: "q", options: [{ label: "하나" }] }).options).toHaveLength(1);
  });

  test("선택지가 없거나 모양이 틀리면 저장하지 않는다", () => {
    expect(normalizeAskCard(null)).toBeNull();
    expect(normalizeAskCard({ question: "q", options: [] })).toBeNull();
    expect(normalizeAskCard({ question: "", options: [{ label: "a" }, { label: "b" }] })).toBeNull();
  });
});
