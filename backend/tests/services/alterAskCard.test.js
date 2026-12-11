import { normalizeAskCard } from "../../src/services/alterConversations.js";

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
      options: [{ label: "행사", description: undefined }, { label: "방학", description: "여름" }],
      multiple: true,
      allowText: true,
    });
  });

  test("선택지가 모자라거나 모양이 틀리면 저장하지 않는다", () => {
    expect(normalizeAskCard(null)).toBeNull();
    expect(normalizeAskCard({ question: "q", options: [{ label: "하나" }] })).toBeNull();
    expect(normalizeAskCard({ question: "", options: [{ label: "a" }, { label: "b" }] })).toBeNull();
  });
});
