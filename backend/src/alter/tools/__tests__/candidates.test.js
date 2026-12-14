import { ambiguousCandidates, candidatePool } from "../lib/candidates.js";

describe("이름이 여럿 맞을 때 후보 문장(#796)", () => {
  it("6명 이하면 다 적고 고르게 한다", () => {
    expect(ambiguousCandidates("하늘", ["김하늘(1)", "이하늘(2)"])).toBe(
      "「하늘」에 맞는 학생이 2명입니다: 김하늘(1), 이하늘(2). 누구인지 사용자에게 물으세요."
    );
  });

  it("6명이 넘으면 모두 적고, 가까운 6명을 보기 카드로 묻게 한다", () => {
    const names = Array.from({ length: 17 }, (_, i) => `홍길동${String(i + 1).padStart(2, "0")}(2)`);
    const text = ambiguousCandidates("홍길동", names);
    expect(text).toMatch(/학생이 17명입니다/);
    expect(text).toContain("홍길동17(2)");
    expect(text).toMatch(/ask_user 보기로/);
    expect(text).toMatch(/글로만 되묻고 끝내지 마세요/);
  });

  it("찾다가 끊었으면 더 있다고 적는다", () => {
    const text = ambiguousCandidates("김", ["김가", "김나"], { who: "사람", more: true });
    expect(text).toMatch(/사람이 2명이 넘습니다: 김가, 김나 외 더 있음/);
    expect(text).toMatch(/직접 입력/);
  });
});

describe("되묻기 카드가 쓸 후보 사실(#796)", () => {
  it("둘 이상 맞으면 수와 앞 6명 보기를 준다", () => {
    expect(candidatePool("하늘", ["하늘"])).toBeUndefined();
    expect(candidatePool("하늘", ["김하늘", "이하늘"])).toEqual({
      query: "하늘",
      total: 2,
      more: false,
      options: [{ label: "김하늘" }, { label: "이하늘" }],
    });
    const many = Array.from({ length: 17 }, (_, i) => `홍길동${String(i + 1).padStart(2, "0")}(2)`);
    const pool = candidatePool("홍길동", many);
    expect(pool.total).toBe(17);
    expect(pool.options).toHaveLength(6);
    expect(candidatePool("김", ["김가", "김나"], { more: true })).toMatchObject({ query: "김", total: 2, more: true });
  });

  it("도구가 준 보기(이름·학년)를 그대로 쓴다", () => {
    const options = [{ label: "홍길동01", description: "2학년" }, { label: "홍길동02", description: "2학년" }];
    expect(candidatePool("홍길동", ["홍길동01(2학년)", "홍길동02(2학년)"], { options }).options).toEqual(options);
  });
});
