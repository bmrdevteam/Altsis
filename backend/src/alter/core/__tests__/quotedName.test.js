import { keepQuotedName, quotedNames, withQuotedNames } from "../quotedName.js";

describe("따옴표로 준 이름 그대로 쓰기(#1194)", () => {
  it("따옴표 안의 글을 꺼낸다", () => {
    expect(quotedNames("'[Muse 시험] 밤 점검 신청 양식'이라는 양식, 「희망 시간대」 칸")).toEqual(["[Muse 시험] 밤 점검 신청 양식", "희망 시간대"]);
  });

  it("앞이나 뒤를 잘라 낸 제목은 따옴표 이름으로 되돌린다", () => {
    const message = "'[Muse 시험] 밤 점검 신청 양식'이라는 양식을 새로 만들어줘";
    expect(keepQuotedName("밤 점검 신청 양식", message)).toBe("[Muse 시험] 밤 점검 신청 양식");
    expect(keepQuotedName("[Muse 시험] 밤 점검", message)).toBe("[Muse 시험] 밤 점검 신청 양식");
  });

  it("같거나 겹치지 않는 제목, 가운데만 같은 제목, 후보가 둘인 제목은 그대로 둔다", () => {
    const message = "'[Muse 시험] 밤 점검 신청 양식'으로 만들어줘";
    expect(keepQuotedName("[Muse 시험] 밤 점검 신청 양식", message)).toBe("[Muse 시험] 밤 점검 신청 양식");
    expect(keepQuotedName("야간 점검", message)).toBe("야간 점검");
    expect(keepQuotedName("점검", message)).toBe("점검");
    expect(keepQuotedName("신청 양식", "'가 신청 양식'과 '나 신청 양식' 둘 다")).toBe("신청 양식");
    expect(keepQuotedName("밤 점검", "따옴표 없는 말")).toBe("밤 점검");
  });
});

describe("withQuotedNames (#1242)", () => {
  test("질문이 따옴표 글자를 잃으면 그대로 붙인다", () => {
    const out = withQuotedNames("Muse 시험이 들어간 양식", "'[Muse 시험]'이 들어간 양식 다 찾아 줘");
    expect(out).toContain("'[Muse 시험]'");
  });
  test("질문에 이미 있으면 그대로 둔다", () => {
    expect(withQuotedNames("[Muse 시험] 양식", "'[Muse 시험]' 양식 찾아")).toBe("[Muse 시험] 양식");
  });
  test("따옴표가 없으면 그대로", () => {
    expect(withQuotedNames("양식 목록", "양식 보여 줘")).toBe("양식 목록");
  });
});
