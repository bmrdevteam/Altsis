import { readdirSync, readFileSync, statSync } from "fs";
import { join } from "path";
import { count, factLine, mustSayLines, stated, withMustSay } from "../counts.js";
import { missingFacts } from "../answerFacts.js";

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

  test("답 확인은 그 줄의 수를 본다", () => {
    const lines = mustSayLines([count({ what: "제출", unit: "명", parts: [{ label: "제출", n: 12 }, { label: "미제출", n: 3 }] })]);
    expect(missingFacts("제출 12명, 미제출 3명으로 모두 15명입니다.", lines)).toEqual([]);
    expect(missingFacts("12명이 냈습니다.", lines)).not.toEqual([]);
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
