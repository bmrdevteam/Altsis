import { readdirSync, readFileSync, statSync } from "fs";
import { join } from "path";
import { count, factLine, mustSayChecks, mustSayLines, partChecks, stated, withMustSay } from "../counts.js";
import { factsLeftOut, missingFacts, wrongParts } from "../answerFacts.js";

describe("수는 한 곳에서 센다(계획 4단계)", () => {
  test("부분만 주면 전체는 부분의 합이다", () => {
    const fact = count({ what: "맡은 학생", parts: [{ label: "담임 반", n: 3 }, { label: "수업에서만", n: 2 }] });
    expect(fact.n).toBe(5);
    expect(factLine(fact)).toBe("맡은 학생: 5명, 담임 반 3명, 수업에서만 2명");
  });

  test("부분의 합이 전체와 다르면 까닭이 있어야 한다", () => {
    expect(() => count({ what: "수강생", n: 4, parts: [{ label: "과학", n: 3 }, { label: "국어", n: 3 }] })).toThrow("까닭");
    const fact = count({ what: "수강생", n: 4, parts: [{ label: "과학", n: 3 }, { label: "국어", n: 3 }], overlap: "두 수업을 함께 듣는 학생 2명" });
    expect(fact.partsSum).toBe(6);
    expect(factLine(fact)).toBe("수강생: 4명, 과학 3명, 국어 3명, 부분의 합 6명(두 수업을 함께 듣는 학생 2명)");
  });

  test("범위(of)·기준·이름·더 있음을 한 줄에 적는다", () => {
    const fact = count({ what: "내 수업", n: 0, unit: "개", of: { what: "학교 전체 수업", n: 7 }, basis: "2026학년도 2학기", more: true });
    expect(factLine(fact)).toBe("내 수업: 학교 전체 수업 7개 중 0개 이상(2026학년도 2학기)");
    expect(factLine(count({ what: "옮길 수 있는 보드", n: 2, unit: "곳", names: ["「A」", "「B」"] }))).toBe("옮길 수 있는 보드: 2곳: 「A」, 「B」");
  });

  test("합을 말하지 않아도 되는 수는 부분만 적는다", () => {
    const fact = count({ what: "남은 입력", unit: "개", parts: [{ label: "교사 입력", n: 7 }, { label: "학생 입력", n: 2 }], partsOnly: true });
    expect(fact.n).toBe(9);
    expect(factLine(fact)).toBe("남은 입력: 교사 입력 7개, 학생 입력 2개");
  });

  test("값과 문장 사실", () => {
    expect(factLine(stated("기준", "2026학년도 2학기"))).toBe("기준: 2026학년도 2학기");
    expect(factLine(stated("평가 항목이 없습니다."))).toBe("평가 항목이 없습니다.");
  });

  test("모양이 아닌 것은 답 확인에 들어가지 않는다", () => {
    expect(mustSayLines(["옛 문자열", null, { kind: "other" }, stated("기준", "1학기")])).toEqual(["기준: 1학기"]);
    expect(withMustSay([])).toEqual({});
    expect(withMustSay(["옛 문자열"])).toEqual({});
    expect(withMustSay([stated("기준", "1학기")]).mustSay).toHaveLength(1);
  });

  test("답이 꼭 말할 것은 머리 수, 부분은 말했을 때 맞는지만 본다(6회차 ct-teachers-no-zero)", () => {
    const facts = [count({ what: "제출 현황", unit: "명", parts: [{ label: "제출", n: 12 }, { label: "미제출", n: 3 }] })];
    const lines = mustSayLines(facts);
    expect(lines).toEqual(["제출 현황: 15명"]);
    expect(missingFacts("제출 12명, 미제출 3명으로 모두 15명입니다.", lines)).toEqual([]);
    expect(missingFacts("모두 15명입니다.", lines)).toEqual([]);
    expect(missingFacts("12명이 냈습니다.", lines)).not.toEqual([]);
    expect(wrongParts("모두 15명, 제출 12명, 미제출 4명입니다.", partChecks(facts))).toEqual(["미제출 3명"]);
    // 부분 자체가 머리 수면(partsOnly) 부분을 꼭 말한다.
    const left = mustSayLines([count({ what: "남은 입력", unit: "개", parts: [{ label: "교사 입력", n: 7 }, { label: "학생 입력", n: 2 }], partsOnly: true })]);
    expect(missingFacts("교사 입력 7개가 남았습니다.", left)).toEqual(["남은 입력: 학생 입력 2개"]);
  });

  test("수는 센 수와 범위 수만 꼭 말한다: 줄의 학년도·학기·학년 숫자는 문맥이다(7회차 ct-grade2-classes)", () => {
    const fact = count({ what: "2026 2학기 2학년 학생", n: 26, basis: "2026 2학기 기준" });
    const checks = mustSayChecks([fact]);
    expect(checks).toEqual([{ line: "2026 2학기 2학년 학생: 26명(2026 2학기 기준)", tokens: [{ number: "26", unit: "명" }] }]);
    expect(factsLeftOut("2학년 학생은 26명이고, 1반 16명·2반 10명입니다.", [checks])).toEqual([]);
    expect(factsLeftOut("2학년 학생은 20명입니다.", [checks])).toEqual(["2026 2학기 2학년 학생: 26명(2026 2학기 기준)"]);
    // 범위 수도 꼭 말한다(#1460: 학교 전체를 교사 수로 읽지 않게).
    const named = mustSayChecks([count({ what: "이름에 0이 없는 사람", of: { what: "교사", n: 10 }, n: 6, basis: "2026 2학기 기준" })]);
    expect(factsLeftOut("0이 없는 사람은 6명입니다.", [named])).toHaveLength(1);
    expect(factsLeftOut("교사 10명 중 6명입니다.", [named])).toEqual([]);
    // 지금 학기가 아닌 학기를 읽었으면 기준 숫자도 말한다.
    const past = mustSayChecks([count({ what: "학생", n: 30, basis: "2026 1학기 기준", basisRequired: true })]);
    expect(factsLeftOut("학생은 30명입니다.", [past])).toHaveLength(1);
    expect(factsLeftOut("2026 1학기 학생은 30명입니다.", [past])).toEqual([]);
    // 말해도 되고 안 해도 되는 수(optional)는 줄이 없고, 라벨로 말하면 맞아야 한다.
    const rest = count({ what: "나머지 교사", n: 4, optional: "나머지" });
    expect(mustSayChecks([rest])).toEqual([]);
    expect(wrongParts("나머지 3명입니다.", partChecks([rest]))).toEqual(["나머지 4명"]);
  });

  test("같은 전체를 여러 갈래로 나눈 수: 갈래마다 합이 전체, 한 칸뿐인 갈래는 뺀다", () => {
    const fact = count({ what: "학생", n: 4, breakdowns: [[{ label: "구성원", n: 4 }], [{ label: "1학년", n: 1 }, { label: "2학년", n: 3 }]] });
    expect(fact.breakdowns).toEqual([[{ label: "1학년", n: 1 }, { label: "2학년", n: 3 }]]);
    expect(factLine(fact)).toBe("학생: 4명, 1학년 1명, 2학년 3명");
    expect(partChecks([fact])).toEqual([{ label: "1학년", n: 1, unit: "명" }, { label: "2학년", n: 3, unit: "명" }]);
    expect(() => count({ what: "학생", n: 5, breakdowns: [[{ label: "1학년", n: 1 }, { label: "2학년", n: 3 }]] })).toThrow("나눈 수의 합");
    expect(count({ what: "학생", n: 40, parts: [{ label: "구성원", n: 40 }] }).parts).toBeUndefined();
  });

  test("부분 수 읽기는 라벨 바로 뒤의 수만, 범위 수(N명 중)는 보지 않는다", () => {
    expect(wrongParts("교사 10명 중 6명입니다.", [{ label: "교사", n: 6, unit: "명" }])).toEqual([]);
    expect(wrongParts("1학년은 **14명**, 2학년 26명", [{ label: "1학년", n: 14, unit: "명" }, { label: "2학년", n: 26, unit: "명" }])).toEqual([]);
    expect(wrongParts("2학년 학생은 20명, 2학년 1반: 16명", [{ label: "2학년", n: 26, unit: "명" }])).toEqual([]);
    expect(wrongParts("12학년 3명", [{ label: "2학년", n: 1, unit: "명" }])).toEqual([]);
  });
});

describe("답이 지킬 사실은 mustSay 하나로만 낸다", () => {
  const sourceFiles = (dir, found = []) => {
    for (const name of readdirSync(dir)) {
      if (name === "__tests__") continue;
      const path = join(dir, name);
      if (statSync(path).isDirectory()) sourceFiles(path, found);
      else if (name.endsWith(".js")) found.push(path);
    }
    return found;
  };

  test("도구·턴 준비·검색은 answerFacts 칸을 따로 짓지 않는다", () => {
    const roots = ["src/alter/tools", "src/alter/agent", "src/alter/skills"].map((dir) => join(process.cwd(), dir));
    const offenders = roots
      .flatMap((root) => sourceFiles(root))
      .concat(["src/services/alterSearchRun.js", "src/services/alterSearchLiteral.js"].map((file) => join(process.cwd(), file)))
      .filter((file) => /\banswerFacts\s*:/.test(readFileSync(file, "utf8")));
    expect(offenders).toEqual([]);
  });
});
