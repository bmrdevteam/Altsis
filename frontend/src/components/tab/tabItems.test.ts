import {
  decodeTabHash,
  matchTabKey,
  normalizeTabItems,
  pickDefaultTabKey,
} from "./tabItems";

const fresh = [
  { key: "activities", label: "활동", element: null, legacy: ["활동"] },
  { key: "docs", label: "문서", element: null, legacy: ["문서"] },
  { key: "chat", label: "채팅", element: null, legacy: ["채팅"] },
];

describe("탭 목록", () => {
  test("옛 모양은 이름이 곧 키다", () => {
    const items = normalizeTabItems({ 계획서: "a", 평가: "b" });
    expect(items.map((item) => [item.key, item.label])).toEqual([
      ["계획서", "계획서"],
      ["평가", "평가"],
    ]);
  });

  test("새 모양은 그대로 쓴다", () => {
    expect(normalizeTabItems(fresh)).toEqual(fresh);
  });

  test("해시를 풀어 읽고, 깨진 인코딩은 있는 그대로 읽는다", () => {
    expect(decodeTabHash("#chat")).toBe("chat");
    expect(decodeTabHash(`#${encodeURIComponent("할 일")}`)).toBe("할 일");
    expect(decodeTabHash("")).toBe("");
    expect(decodeTabHash("#%E0%A4%A")).toBe("%E0%A4%A");
  });

  test("키와 예전 이름 둘 다로 탭을 찾는다", () => {
    expect(matchTabKey(fresh, "docs")).toBe("docs");
    expect(matchTabKey(fresh, "문서")).toBe("docs");
    expect(matchTabKey(fresh, "없는 탭")).toBeNull();
    expect(matchTabKey(fresh, "")).toBeNull();
    expect(matchTabKey(normalizeTabItems({ 채팅: 1 }), "채팅")).toBe("채팅");
  });

  test("기본 탭: 지정한 탭(옛 이름도 됨), 없으면 첫 탭", () => {
    expect(pickDefaultTabKey(fresh, "docs")).toBe("docs");
    expect(pickDefaultTabKey(fresh, "문서")).toBe("docs");
    expect(pickDefaultTabKey(fresh, "없는 탭")).toBe("activities");
    expect(pickDefaultTabKey(fresh)).toBe("activities");
    expect(pickDefaultTabKey([])).toBeUndefined();
  });
});
