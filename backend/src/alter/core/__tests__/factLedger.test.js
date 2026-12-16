import { createFactLedger } from "../factLedger.js";
import { count, stated } from "../counts.js";

describe("턴 사실 장부(계획 4단계)", () => {
  test("빠진 사실을 돌려주고, 다 말하면 null", () => {
    const facts = createFactLedger();
    facts.note("get_my_courses", [count({ what: "담당 수업", n: 4, unit: "개" })]);
    expect(facts.check("수업이 있어요.")?.missing.length).toBe(1);
    expect(facts.check("담당 수업은 4개예요.")).toBeNull();
    expect(facts.snapshot().answerFacts.length).toBe(1);
  });

  test("같은 도구를 다시 부르면 마지막 호출의 사실만 남는다", () => {
    const facts = createFactLedger();
    facts.note("search", [stated("기준", "2026 1학기")]);
    facts.note("search", []);
    expect(facts.check("결과입니다.")).toBeNull();
    expect(facts.snapshot()).toEqual({});
  });

  test("skip이면 대조하지 않는다(카드·초안·영어 턴)", () => {
    const facts = createFactLedger({ skip: () => true });
    facts.note("get_my_courses", [count({ what: "담당 수업", n: 4, unit: "개" })]);
    expect(facts.check("수업이 있어요.")).toBeNull();
  });
});
