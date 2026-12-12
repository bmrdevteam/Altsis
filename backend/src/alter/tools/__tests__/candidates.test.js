import { ambiguousCandidates, candidatePool } from "../lib/candidates.js";

describe("이름이 여럿 맞을 때 후보 문장(#796)", () => {
  it("6명 이하면 다 적고 고르게 한다", () => {
    expect(ambiguousCandidates("하늘", ["김하늘(1)", "이하늘(2)"])).toBe(
      "「하늘」에 맞는 학생이 2명입니다: 김하늘(1), 이하늘(2). 누구인지 사용자에게 물으세요."
    );
  });

  it("6명이 넘으면 모두 적고, 버튼 대신 정확한 이름을 적어 달라고 묻게 한다", () => {
    const names = Array.from({ length: 17 }, (_, i) => `홍길동${String(i + 1).padStart(2, "0")}(2)`);
    const text = ambiguousCandidates("홍길동", names);
    expect(text).toMatch(/학생이 17명입니다/);
    expect(text).toContain("홍길동17(2)");
    expect(text).toMatch(/일부만 버튼으로 내지 말고/);
  });

  it("찾다가 끊었으면 더 있다고 적는다", () => {
    const text = ambiguousCandidates("김", ["김가", "김나"], { who: "사람", more: true });
    expect(text).toMatch(/사람이 2명이 넘습니다: 김가, 김나 외 더 있음/);
    expect(text).toMatch(/정확한 이름/);
  });
});

describe("되묻기 카드가 쓸 후보 수(#796 재검증)", () => {
  it("버튼으로 다 고를 수 있으면 없고, 많거나 끊겼으면 수를 준다", () => {
    expect(candidatePool("하늘", ["김하늘", "이하늘"])).toBeUndefined();
    const many = Array.from({ length: 17 }, (_, i) => `홍길동${String(i + 1).padStart(2, "0")}(2)`);
    expect(candidatePool("홍길동", many)).toEqual({ query: "홍길동", total: 17, more: false });
    expect(candidatePool("김", ["김가", "김나"], { more: true })).toEqual({ query: "김", total: 2, more: true });
  });
});
